import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { sql, sum } from 'drizzle-orm';
import { DECOR } from '#lib/desk/decor.ts';
import { addToDesk, takeAway, type Item } from '#lib/desk/layout.ts';
import { isZone, lightOf, TIMES, type Light, type LightChoice } from '#lib/desk/light.ts';
import { isColor, paint } from '#lib/desk/looks.ts';
import { allBooks } from './books';
import { DATA_DIR, db, schema } from './db';
import { essayTitle } from './markdown';

export type ContentType = 'book' | 'essay' | 'album';
export interface Ref {
	/**
	 * article: a book too, in the starting scene and in scenes and photos from before 2026-12-30. Each book was one article then,
	 * and has its number and name now. Rewriting them would change nothing in the photo, but have it taken again
	 */
	type: ContentType | 'article';
	id?: number;
	slug?: string;
}

/** One thing in the scene file. Its looks (colour, material, size) belong to the owner and are kept as they are when saving. */
export interface SceneObject {
	id: string;
	kind: Item['kind'];
	/** Which piece of content it is; decorations have none */
	ref?: Ref;
	pos: [number, number];
	rot: number;
	on?: string;
	size: number[];
	cover?: { color: string; material: string };
	paper?: { color: string };
	[look: string]: unknown;
}

export interface Scene {
	objects: SceneObject[];
	/** Things put away in the drawer: they keep their looks, so the same book comes out again next time */
	stored?: SceneObject[];
	toolDrawer?: { tape?: string };
	light: Light;
	[section: string]: unknown;
}

const FILE = path.join(DATA_DIR, 'scene.json');

/** The desk as the owner wants it now. If never touched, the clean starting desk. */
export function readScene(): Scene {
	return JSON.parse(readFileSync(existsSync(FILE) ? FILE : path.resolve('scene/default.json'), 'utf8'));
}

export function writeScene(scene: Scene) {
	writeFileSync(`${FILE}.tmp`, JSON.stringify(scene, null, '\t'));
	renameSync(`${FILE}.tmp`, FILE);
}

export const toItem = (o: SceneObject): Item => ({
	id: o.id,
	kind: o.kind,
	size: o.size,
	pos: o.pos,
	rot: o.rot ?? 0,
	on: o.on,
	color: o.cover?.color ?? o.paper?.color ?? '#c8b38c'
});

export const sameRef = (ref: Ref | null | undefined, type: ContentType, row: { id: number; slug?: string }) =>
	!!ref && (ref.type === 'article' ? 'book' : ref.type) === type && (ref.id === row.id || (ref.slug !== undefined && ref.slug === row.slug));

// The starting looks of new things; all of them can be changed later
const COVERS = ['#7b8c78', '#b0634a', '#3f5468', '#c8b38c', '#7d6a86', '#4f7672'];
const PAPERS = ['#f1e3a8', '#cfe3d6', '#f2cfc4', '#cfdcec'];

/** The more there is to read in a book, the thicker it is, up to what still fits in a stack. */
const thickness = (characters: number) => Math.round((4.6 - 2.8 * Math.exp(-characters / 15_000)) * 10) / 10;

/** How many characters are written in each book. */
const written = () => {
	const { articles } = schema;
	const rows = db.select({ id: articles.bookId, n: sum(sql`length(${articles.body})`).mapWith(Number) }).from(articles).groupBy(articles.bookId).all();
	return new Map(rows.map((r) => [r.id, r.n]));
};

/** Books on the desk grow with what is written in them; it shows in the next photo. They never get thinner, so those of the starting scene keep their size. */
function grow(scene: Scene) {
	const length = written();
	for (const b of allBooks()) {
		const o = scene.objects.find((o) => sameRef(o.ref, 'book', b));
		if (o) o.size = [o.size[0], o.size[1], Math.max(o.size[2], thickness(length.get(b.id) ?? 0))];
	}
}

/** Gives content that was never on the desk the form of a book, a sticky note or an album. */
function draw(type: ContentType, row: { id: number; code: string; length?: number }): SceneObject {
	const n = row.id;
	// Visitors can see this name in the page, so it is the code and not the number, as in the address
	const base = { id: `${type}-${row.code}`, ref: { type, id: n }, pos: [0, 0] as [number, number], rot: ((n * 37) % 21) - 10 };
	if (type === 'essay') return { ...base, kind: 'sticky', size: [7.6, 7.6], paper: { color: PAPERS[n % PAPERS.length] } };
	if (type === 'album') return { ...base, kind: 'album', size: [28, 22, 4.4], cover: { color: '#5a4a3f', material: 'linen' }, label: '#efe7d6' };
	return {
		...base,
		kind: 'book',
		size: [21 + (n % 4), 15 + (n % 3), thickness(row.length ?? 0)],
		cover: { color: COVERS[n % COVERS.length], material: 'cloth' }
	};
}

/** The looks of all content: on the desk, put away in the drawer, or never on the desk yet. */
export function catalog(scene: Scene) {
	const entry = (type: ContentType, title: string, row: { id: number; code: string; slug?: string; length?: number }) => {
		const placed = scene.objects.find((o) => sameRef(o.ref, type, row));
		return { type, id: row.id, title, placed: !!placed, object: placed ?? scene.stored?.find((o) => sameRef(o.ref, type, row)) ?? draw(type, row) };
	};
	const length = written();
	return [
		...allBooks().map((b) => entry('book', b.title, { ...b, length: length.get(b.id) })),
		...db.select().from(schema.essays).all().map((e) => entry('essay', essayTitle(e.body), e)),
		...db.select().from(schema.albums).all().map((a) => entry('album', a.title, a))
	];
}

/** Everything in the decoration box: placed, put away (keeping any changed colour), or never taken out. */
export const trinkets = (scene: Scene) =>
	Object.entries(DECOR).map(([id, d]) => ({
		title: d.name,
		object: [...scene.objects, ...(scene.stored ?? [])].find((o) => o.id === id) ?? ({ id, kind: d.kind, pos: d.at, rot: d.rot, size: d.size, cover: d.look } as SceneObject)
	}));

/** Writes the owner's arrangement back to the scene file. Only positions and stacking are accepted; looks always come from the server. Returns an error message, or null on success. */
export function arrange(wanted: unknown): string | null {
	if (!Array.isArray(wanted) || wanted.length > 200) return '收到的擺法看不懂。';
	const scene = readScene();
	const known = new Map([...scene.objects, ...[...catalog(scene), ...trinkets(scene)].map((c) => c.object)].map((o) => [o.id, o]));
	const next: SceneObject[] = [];
	const seen = new Set<string>();
	for (const w of wanted) {
		const o = known.get(w?.id);
		if (!o || seen.has(o.id)) return '有一樣東西已經不在了，請重新整理再試。';
		if (!Array.isArray(w.pos) || w.pos.length !== 2 || !w.pos.every((v: unknown) => typeof v === 'number' && Math.abs(v) <= 130)) return '有一樣東西的位置不對。';
		seen.add(o.id);
		const { on: _, ...look } = o;
		next.push({ ...look, pos: [w.pos[0], w.pos[1]], ...(w.on ? { on: String(w.on) } : {}) } as SceneObject);
	}
	const byId = new Map(next.map((o) => [o.id, o]));
	for (const o of next) {
		let hops = 0;
		for (let at: SceneObject | undefined = o; at?.on; at = byId.get(at.on)) if (!byId.has(at.on) || at.on in DECOR || ++hops > next.length) return '東西疊的順序不對。';
	}
	const put = scene.objects.filter((o) => !seen.has(o.id)).map(({ on: _, ...o }) => o as SceneObject);
	scene.stored = [...(scene.stored ?? []).filter((o) => !seen.has(o.id) && !put.some((p) => p.id === o.id)), ...put];
	scene.objects = next;
	grow(scene);
	writeScene(scene);
	return null;
}

/** Changes colours and materials, or the light. Writes only what was sent. Returns an error message, or null on success. */
export function redecorate({ looks, light }: { looks?: unknown; light?: unknown }): string | null {
	if (looks === undefined && light === undefined) return '沒有收到要改的顏色或光。';
	const scene = readScene();
	if (looks !== undefined && !paint(scene, looks)) return '有一樣東西已經不在了，請重新整理再試。';
	if (light !== undefined) {
		const { time, blind, lamp, lampColor, clock = null } = (light ?? {}) as Partial<LightChoice>;
		const part = (v: unknown): v is number => typeof v === 'number' && v >= 0 && v <= 1;
		if (!time || !TIMES.includes(time) || !part(blind) || !part(lamp) || !isColor(lampColor) || !(clock === null || isZone(clock))) return '收到的光看不懂。';
		scene.light = lightOf({ time, blind, lamp, lampColor, clock });
	}
	grow(scene);
	writeScene(scene);
	return null;
}

/** The kinds for which the desk has no room left. */
export function deskIsFullFor(): ContentType[] {
	const items = readScene().objects.map(toItem);
	return (['book', 'essay', 'album'] as const).filter((type) => !addToDesk(items, toItem(draw(type, { id: 0, code: '' }))));
}

/** Puts something new on the desk. If there is really no room it stays in the drawer, and this returns false. */
export function putOnDesk(type: ContentType, id: number): boolean {
	const scene = readScene();
	const found = catalog(scene).find((c) => c.type === type && c.id === id);
	if (!found || found.placed) return false;
	grow(scene);
	const spot = addToDesk(scene.objects.map(toItem), toItem(found.object))?.at(-1);
	if (!spot) return false;
	const { on: _, ...look } = found.object;
	scene.objects.push({ ...look, pos: spot.pos, ...(spot.on ? { on: spot.on } : {}) } as SceneObject);
	scene.stored = scene.stored?.filter((o) => o.id !== found.object.id);
	writeScene(scene);
	return true;
}

/** The looks of torn-up content are not kept; things stacked on it drop down. Returns whether it was on the desk. */
export function removeLook(type: ContentType, row: { id: number; slug?: string }): boolean {
	const scene = readScene();
	const isIt = (o: SceneObject) => sameRef(o.ref, type, row);
	const placed = scene.objects.find(isIt);
	const kept = (scene.stored ?? []).filter((o) => !isIt(o));
	if (!placed && kept.length === (scene.stored ?? []).length) return false;
	scene.stored = kept;
	if (placed) {
		const left = new Map(takeAway(scene.objects.map(toItem), placed.id).map((i) => [i.id, i]));
		scene.objects = scene.objects.flatMap(({ on: _, ...look }) => {
			const spot = left.get(look.id as string);
			return spot ? [{ ...look, pos: spot.pos, ...(spot.on ? { on: spot.on } : {}) } as SceneObject] : [];
		});
	}
	writeScene(scene);
	return !!placed;
}
