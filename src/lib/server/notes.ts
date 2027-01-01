// Notes: visitors put them up, everyone moves them, and the owner reviews photos and tears notes up.
// Who the visitors are is not recorded; rate limits are kept in memory only.
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { count, desc, eq, lt, max } from 'drizzle-orm';
import { LIMIT, openSpot, PAPERS, roughSize, STICKERS, type NoteKind } from '#lib/desk/notes.ts';
import type { WaitingPhoto } from '#lib/desk/types.ts';
import { spaced } from '#lib/site.ts';
import type { Admin } from './auth';
import { DATA_DIR, db, schema } from './db';
import { toWebp } from './images';
import { plain } from './markdown';
import { addressKey, RateLimit, takeAll } from './rate-limit';

const { notes, noteMoves } = schema;
const BOARD: [number, number] = [98, 60];
const MINUTE = 60_000, DAY = 86_400_000;

/** Photos not reviewed yet are kept outside media, so guessing the address does not open them */
const WAITING = path.join(DATA_DIR, 'waiting');
const POSTED = path.join(DATA_DIR, 'media', 'notes');
const MAX_WAITING = 40;
/** Photos from visitors being opened at this moment: they are about to be waiting too */
let opening = 0;

const posting = [new RateLimit(5, 10 * MINUTE), new RateLimit(20, DAY)];
const everyone = new RateLimit(200, DAY);
const moving = new RateLimit(60, 10 * MINUTE);

export interface Refusal {
	status: number;
	message: string;
}
const no = (message: string, status = 400): Refusal => ({ status, message });
export const refused = (r: object): r is Refusal => 'message' in r;

const inMinutes = (ms: number) => (ms > 90 * MINUTE ? `${Math.ceil(ms / (60 * MINUTE))} 小時` : `${Math.ceil(ms / MINUTE)} 分鐘`);

/** Removes all invisible control characters (including those that reverse the text around them); keeps line breaks and the joiners that make up emoji. */
const clean = (v: FormDataEntryValue | null) =>
	(typeof v === 'string' ? v : '')
		.normalize('NFC')
		.replace(/\r\n?/g, '\n')
		.replace(/(?![\n\u200d])[\p{Cc}\p{Cf}]/gu, '')
		.trim();
const oneLine = (v: FormDataEntryValue | null) => clean(v).replace(/\s+/g, ' ');
const length = (s: string) => [...s].length;

const STROKE = /^M[\d. -]+(?:[LQ][\d. -]+)*$/;

function readStrokes(v: FormDataEntryValue | null): string[] | null {
	if (typeof v !== 'string' || v.length > LIMIT.ink * 1.2) return null;
	try {
		const strokes = JSON.parse(v);
		return Array.isArray(strokes) && strokes.every((s) => typeof s === 'string' && STROKE.test(s)) ? strokes : null;
	} catch {
		return null;
	}
}

/** The browser shrinks photos to 1.4 million pixels before sending them; a small file with far more than that is only meant to fill the memory. */
const readPhoto = async (v: File) => toWebp(Buffer.from(await v.arrayBuffer()), { most: 4_000_000, edge: 1000, quality: 82 });

const topOfStack = () => (db.select({ n: max(notes.stack) }).from(notes).get()?.n ?? 0) + 1;

// About thirty notes fit on the cork side by side, and the front page carries them all. So it gets the hundred on top;
// what lies further down is covered anyway, and appears again when the owner tears up what is above it.
const SHEETS = 100;
// A doodle is usually 2 KB, but can be 28. When they are too much together, the largest are left out: nobody can push the drawings of others away with a few huge ones
const INK = 400_000;

const ink = (n: typeof notes.$inferSelect) => (n.kind === 'doodle' ? ((n.payload?.paths ?? []) as string[]).reduce((sum, path) => sum + path.length + 3, 0) : 0);

/** The notes that can be seen, from the bottom of the pile to the top. */
export function notesOnBoard() {
	const rows = db.select().from(notes).where(eq(notes.hidden, false)).orderBy(desc(notes.stack), desc(notes.id)).limit(SHEETS).all().reverse();
	const sizes = new Map(rows.map((n) => [n.id, ink(n)]));
	let left = INK;
	const fits = new Set([...sizes].sort(([, a], [, b]) => a - b).flatMap(([id, size]) => ((left -= size) >= 0 ? [id] : [])));
	return rows.filter((n) => fits.has(n.id));
}

function spotFor(kind: NoteKind, body: string) {
	const taken = notesOnBoard().map((n) => {
		const [w, h] = roughSize(n.kind, length(plain(n.body, LIMIT.text)));
		return { x: n.x, y: n.y, w, h };
	});
	const [x, y] = openSpot(BOARD, roughSize(kind, length(body)), taken);
	return { x, y, stack: topOfStack() };
}

export async function postNote(form: FormData, address: string, owner: Admin | null, ownerName: string): Promise<Refusal | { id: number; waiting: boolean }> {
	const kind = form.get('kind') as NoteKind;
	const body = kind === 'text' ? clean(form.get('body')) : kind === 'sticker' ? '' : oneLine(form.get('body'));
	const name = oneLine(form.get('name'));
	const color = PAPERS.find((p) => p.color === form.get('color'))?.color ?? PAPERS[0].color;
	let payload: Record<string, unknown> | null = null;

	if (kind === 'text') {
		if (!body) return no('還沒有寫字。');
	} else if (kind === 'doodle') {
		const paths = readStrokes(form.get('strokes'));
		if (!paths) return no('這張塗鴉太複雜了，貼不上去。');
		if (!paths.length) return no('還沒有畫。');
		payload = { viewBox: '0 0 100 100', paths };
	} else if (kind === 'sticker') {
		const sticker = String(form.get('sticker'));
		if (!Object.hasOwn(STICKERS, sticker)) return no('還沒有選貼紙。');
		payload = { sticker };
	} else if (kind !== 'image') return no('看不懂這張便條紙。');
	const film = kind === 'image' ? form.get('photo') : null;
	if (kind === 'image' && !(film instanceof File && film.size)) return no('還沒有放相片。');
	if (length(body) > (kind === 'text' ? LIMIT.text : LIMIT.caption)) return no('寫得太長了，紙上放不下。');
	if (kind !== 'sticker' && !name) return no('還沒有簽名。');
	if (length(name) > LIMIT.name) return no('名字太長了。');

	const waiting = kind === 'image' && !owner;
	if (waiting && (db.select({ n: count() }).from(notes).where(eq(notes.hidden, true)).get()?.n ?? 0) + opening >= MAX_WAITING) return no(`等${spaced(ownerName)}看的相片太多了，請過幾天再貼。`, 429);
	if (!owner) {
		const from = addressKey(address);
		// Only what is put up counts: pressing again while waiting must not make the wait longer
		const wait = takeAll(posting.map((limit) => [limit, from]));
		if (wait) return no(`貼得太快了，請過 ${inMinutes(wait)}再貼。`, 429);
		if (everyone.take('all')) return no('今天的便條紙用完了，請明天再來。', 429);
	}

	if (film instanceof File) {
		if (waiting) opening++;
		const photo = await readPhoto(film).finally(() => waiting && opening--);
		if (!photo) {
			if (!owner) everyone.giveBack('all'); // Files that are no photos must not use up the day for everybody else
			return no('這張圖片打不開，請換一張。');
		}
		const file = `${randomUUID()}.webp`;
		const dir = waiting ? WAITING : POSTED;
		mkdirSync(dir, { recursive: true });
		writeFileSync(path.join(dir, file), photo.data);
		payload = { file: `notes/${file}`, width: photo.info.width, height: photo.info.height };
	}

	const { id } = db
		.insert(notes)
		.values({
			authorId: owner?.id ?? null,
			authorName: name || '訪客',
			kind,
			body,
			payload,
			color: kind === 'sticker' ? 'transparent' : kind === 'image' ? '#f7f5f0' : color,
			rotation: Math.round((Math.random() * 11 - 5.5) * 10) / 10,
			hidden: waiting,
			...spotFor(kind, body)
		})
		.returning({ id: notes.id })
		.get();
	return { id, waiting };
}

/** Moves a note and puts it on top. Moves by visitors record the original position, so the owner can put it back. */
export function moveNote(id: number, x: unknown, y: unknown, address: string, owner: Admin | null): Refusal | object {
	const onBoard = (v: unknown, most: number): v is number => typeof v === 'number' && v >= 0 && v <= most;
	if (!onBoard(x, BOARD[0] - 6) || !onBoard(y, BOARD[1] - 6)) return no('便條紙要貼在布告欄裡面。');
	const was = db.select().from(notes).where(eq(notes.id, id)).get();
	if (!was || was.hidden) return no('這張便條紙已經不在了。', 404);
	if (!owner) {
		const wait = moving.take(addressKey(address));
		if (wait) return no(`移動太多次了，請過 ${inMinutes(wait)}再試。`, 429);
	}
	const movedAt = new Date();
	db.transaction((tx) => {
		if (owner) tx.delete(noteMoves).where(eq(noteMoves.noteId, id)).run(); // Where the owner puts it is its original position
		else {
			tx.delete(noteMoves).where(lt(noteMoves.movedAt, new Date(+movedAt - 30 * DAY))).run();
			tx.insert(noteMoves).values({ noteId: id, x: was.x, y: was.y, movedAt }).run();
		}
		tx.update(notes).set({ x, y, stack: topOfStack(), movedAt }).where(eq(notes.id, id)).run();
	});
	return {};
}

/** What visitors moved recently: go back in time until there is a gap of more than ten minutes, or for 2,000 moves. */
function lastShuffle() {
	const rows = db.select().from(noteMoves).orderBy(desc(noteMoves.movedAt), desc(noteMoves.id)).limit(2000).all();
	const end = rows.findIndex((r, i) => i > 0 && +rows[i - 1].movedAt - +r.movedAt > 10 * MINUTE);
	return end < 0 ? rows : rows.slice(0, end);
}

export const shuffledNotes = () => new Set(lastShuffle().map((r) => r.noteId)).size;

/** Puts back the notes visitors moved recently; doing it again goes one more such period back. */
export function putNotesBack() {
	db.transaction((tx) => {
		// From newest to oldest, so the last one written is the earliest position
		for (const r of lastShuffle()) {
			tx.update(notes).set({ x: r.x, y: r.y }).where(eq(notes.id, r.noteId)).run();
			tx.delete(noteMoves).where(eq(noteMoves.id, r.id)).run();
		}
	});
}

const fileOf = (n: { payload: Record<string, unknown> | null }) => path.basename(String(n.payload?.file ?? ''));

/** Photos waiting for the owner, oldest first. */
export const waitingPhotos = (): WaitingPhoto[] =>
	db
		.select()
		.from(notes)
		.where(eq(notes.hidden, true))
		.orderBy(notes.id)
		.all()
		.map((n) => ({
			id: n.id,
			src: `/tools/notes/${n.id}`,
			width: Number(n.payload?.width) || 1,
			height: Number(n.payload?.height) || 1,
			caption: n.body,
			authorName: n.authorName
		}));

export function waitingFile(id: number): string | null {
	const n = db.select().from(notes).where(eq(notes.id, id)).get();
	return n?.hidden ? fileOf(n) : null;
}
export const WAITING_DIR = WAITING;

/** The owner has looked at it: put it up. */
export function putUpPhoto(id: number): boolean {
	const n = db.select().from(notes).where(eq(notes.id, id)).get();
	if (!n?.hidden) return false;
	const from = path.join(WAITING, fileOf(n)), to = path.join(POSTED, fileOf(n));
	mkdirSync(POSTED, { recursive: true });
	if (existsSync(from)) renameSync(from, to);
	if (!existsSync(to)) return false; // The file is gone, for example after going back to an older backup
	db.update(notes).set({ hidden: false, ...spotFor(n.kind, n.body) }).where(eq(notes.id, id)).run();
	return true;
}

/** Tears it up, with the photo on it. This cannot be undone. */
export function tearNote(id: number): boolean {
	const n = db.delete(notes).where(eq(notes.id, id)).returning().get();
	if (!n) return false;
	if (n.kind === 'image' && fileOf(n)) rmSync(path.join(n.hidden ? WAITING : POSTED, fileOf(n)), { force: true });
	return true;
}
