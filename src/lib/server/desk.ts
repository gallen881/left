import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { asc, count, desc, eq, type SQL } from 'drizzle-orm';
import type { SQLiteTable } from 'drizzle-orm/sqlite-core';
import { addressOf } from './address';
import { allBooks, type Book } from './books';
import { db, schema, DATA_DIR } from './db';
import { articleHtml, essayTitle, noteHtml, plain, remember } from './markdown';
import { notesOnBoard, shuffledNotes, waitingPhotos } from './notes';
import { photographedScene, photoStatus } from './photo';
import { catalog, readScene, sameRef, toItem, trinkets, type ContentType, type Ref, type Scene } from './scene';
import { smallOf } from '#lib/photos.ts';
import type { Chapter, Content, Desk, DeskObject, Note, Photo, TallPhoto, ToolName, Tools, ViewImage } from '#lib/desk/types.ts';
import type { Proof, Setting } from '#lib/desk/darkroom.ts';
import { DECOR } from '#lib/desk/decor.ts';
import type { Camera } from '#lib/desk/layout.ts';
import { lightAt, timeIn, type Time } from '#lib/desk/light.ts';
import { PIECE_NAMES } from '#lib/desk/names.ts';
import { readLooks } from '#lib/desk/looks.ts';

const RENDERS = path.join(DATA_DIR, 'renders');
const dateFmt = new Intl.DateTimeFormat('zh-TW', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Taipei' });
export const formatDate = (d: Date) => dateFmt.format(d);

interface Manifest {
	version: string;
	size: [number, number];
	frame?: [number, number, number, number];
	light?: string;
	noteTint?: string;
	cork?: string;
	/** The film for previewing colours and light (missing from photos taken before 2026-12-26) */
	proof?: Proof;
	backdrop?: string;
	views: Record<'desk' | 'board', Desk['desk']>;
	hit: Desk['hit'];
	boardSize: [number, number];
	objects: ManifestObject[];
	/** The owner's drawer pulled open (missing from photos taken before 2026-12-24) */
	tools?: { avif: string; webp: string; box: Tools['box']; hit: string; bare: Tools['bare']; unhung?: Tools['unhung']; objects: ManifestObject[] };
	camera?: Camera;
	/** The photo for phones held upright (missing from photos taken before 2026-12-26) */
	tall?: TallPhoto;
	/** What time of day it is in the photo; if the light follows the clock, that of everything above */
	time?: Time;
	/** Only if the light follows the clock: its time zone, and what looks different at each time of day */
	clock?: string;
	day?: Record<Time, Print>;
}

interface Files {
	avif: string;
	webp: string;
}

/** The same photos in the light of one time of day */
interface Print {
	desk: ViewImage;
	board: ViewImage;
	tall: ViewImage;
	tools: Files;
	bare: Files;
	unhung?: Files;
	tallTools: Files;
	light: string;
	noteTint: string;
	backdrop: string;
}

interface ManifestObject {
	id: string;
	index: number;
	kind: string;
	blur: number;
	ref: Ref | null;
	color: string | null;
	bbox: DeskObject['bbox'];
	mask: string;
	maskBox: DeskObject['maskBox'];
	centroid: DeskObject['centroid'];
}

let cached: { mtime: number; manifest: Manifest } | null = null;

/** The photos in the light of this time of day */
function inLight(m: Manifest, time: Time): Manifest {
	const print = m.day?.[time];
	if (!print) return m;
	const { desk, board, tall, tools, bare, unhung, tallTools, ...rest } = print;
	return {
		...m,
		...rest,
		time,
		views: { desk, board },
		tools: m.tools && { ...m.tools, ...tools, bare: { ...m.tools.bare, ...bare }, ...(m.tools.unhung && unhung ? { unhung: { ...m.tools.unhung, ...unhung } } : {}) },
		tall: m.tall && { ...m.tall, view: tall, tools: m.tall.tools && { ...m.tall.tools, ...tallTools } }
	};
}

/** The version that is live now. Publishing a new one replaces current.json as a whole, so its modification time tells whether to read it again. */
export function currentRender(): Manifest | null {
	const pointer = path.join(RENDERS, 'current.json');
	let mtime: number;
	try {
		mtime = statSync(pointer).mtimeMs;
	} catch {
		return null;
	}
	if (cached?.mtime === mtime) return cached.manifest;
	try {
		const { version } = JSON.parse(readFileSync(pointer, 'utf8'));
		const manifest = JSON.parse(readFileSync(path.join(RENDERS, version, 'manifest.json'), 'utf8')) as Manifest;
		cached = { mtime, manifest };
	} catch (e) {
		console.error('The photo of the desk cannot be read:', e); // Pages can do without it
	}
	return cached?.manifest ?? null;
}

/** The version that is live now, in the light of this moment. left: in how many milliseconds that changes, if it does */
function renderNow(): { m: Manifest; left: number | null } | null {
	const m = currentRender();
	if (!m?.clock) return m && { m, left: null };
	const { time, left } = timeIn(m.clock);
	return { m: inLight(m, time), left };
}

/** The blurred desk behind the reading pages; null when nothing was rendered yet, and the page then uses only the wall colour. */
export function deskBackdrop(): string | null {
	const m = renderNow()?.m;
	return m?.backdrop ? `/renders/${m.version}/${m.backdrop}` : null;
}

const countRows = (table: SQLiteTable, where: SQL) => db.select({ n: count() }).from(table).where(where).get()?.n ?? 0;

export const mediaUrl = (file: string) => `/media/${file}`;

export function albumPhotos(albumId: number, limit?: number): Photo[] {
	const q = db.select().from(schema.photos).where(eq(schema.photos.albumId, albumId)).orderBy(asc(schema.photos.position));
	return (limit ? q.limit(limit) : q).all().map((p) => ({
		src: mediaUrl(p.file),
		small: mediaUrl(smallOf(p.file)),
		width: p.width,
		height: p.height,
		caption: p.caption
	}));
}

/** The contents of a book, newest first. */
export function chapters(book: number, limit?: number): (Chapter & { summary: string })[] {
	const { code, title, summary, publishedAt, isDemo, bookId, id } = schema.articles;
	const q = db.select({ code, title, summary, publishedAt, isDemo }).from(schema.articles).where(eq(bookId, book)).orderBy(desc(publishedAt), desc(id));
	return (limit ? q.limit(limit) : q).all().map(({ code, publishedAt, ...a }) => ({ ...a, date: formatDate(publishedAt), href: addressOf('article', { code }) }));
}

function resolve({ id, ref, kind }: ManifestObject, m: Manifest, books: Book[]): Content | null {
	if (id in DECOR) return { type: 'decor' };
	if (kind === 'tools') return { type: 'lock' };
	if (kind === 'tool') return { type: 'tool', tool: id.replace('tool-', '') as ToolName };
	if (kind === 'envelope') return { type: 'envelope', count: countRows(schema.notes, eq(schema.notes.hidden, true)) };
	if (kind === 'drawer') {
		// Content that is not in the photo is in the drawer: newly written pieces not on the desk yet, and those put away
		const away = (type: ContentType) => (row: { id: number; slug?: string }) => !m.objects.some((o) => sameRef(o.ref, type, row));
		const items: Extract<Content, { type: 'drawer' }>['items'] = [];
		for (const b of books.filter(away('book')))
			items.push({ kind: 'book', title: b.title, detail: `${b.count} 篇`, href: addressOf('book', b), isDemo: b.isDemo });
		for (const e of db.select().from(schema.essays).orderBy(desc(schema.essays.publishedAt)).all().filter(away('essay')))
			items.push({ kind: 'essay', title: essayTitle(e.body), detail: formatDate(e.publishedAt), href: addressOf('essay', e), isDemo: e.isDemo });
		for (const a of db.select().from(schema.albums).orderBy(desc(schema.albums.publishedAt)).all().filter(away('album')))
			items.push({ kind: 'album', title: a.title, detail: formatDate(a.publishedAt), href: addressOf('album', a), isDemo: a.isDemo });
		return { type: 'drawer', items };
	}
	if (kind === 'board') {
		const count = countRows(schema.notes, eq(schema.notes.hidden, false));
		return { type: 'board', count };
	}
	if (!ref) return null;
	const b = books.find((b) => sameRef(ref, 'book', b));
	if (b) return { type: 'book', title: b.title, href: addressOf('book', b), articles: chapters(b.id, 5).map(({ summary: _, ...a }) => a), count: b.count, isDemo: b.isDemo };
	if (ref.type === 'essay') {
		const e = db.select().from(schema.essays).where(eq(schema.essays.id, ref.id ?? -1)).get();
		return e
			? { type: 'essay', html: articleHtml(e.body), excerpt: plain(e.body, 18), date: formatDate(e.publishedAt), href: addressOf('essay', e), isDemo: e.isDemo }
			: null;
	}
	if (ref.type === 'album') {
		const where = ref.slug ? eq(schema.albums.slug, ref.slug) : eq(schema.albums.id, ref.id ?? -1);
		const a = db.select().from(schema.albums).where(where).get();
		if (!a) return null;
		return {
			type: 'album',
			title: a.title,
			description: a.description,
			date: formatDate(a.publishedAt),
			href: addressOf('album', a),
			photos: albumPhotos(a.id, 4),
			count: countRows(schema.photos, eq(schema.photos.albumId, a.id)),
			isDemo: a.isDemo
		};
	}
	return null;
}

function label(c: Content): string {
	switch (c.type) {
		case 'book':
			return `${PIECE_NAMES.book}・${c.title}・${c.count} 篇`;
		case 'essay':
			return `${PIECE_NAMES.essay}・${c.excerpt}`;
		case 'album':
			return `${PIECE_NAMES.album}・${c.title}・${c.count} 張`;
		case 'drawer':
			return c.items.length ? `抽屜・${c.items.length} 件收起來的東西` : '抽屜・還是空的';
		case 'board':
			return c.count ? `布告欄・${c.count} 張便條紙` : '布告欄・還沒有便條紙';
		case 'lock':
			return '上鎖的抽屜';
		case 'envelope':
			return c.count ? `信封・${c.count} 張相片等你看` : '信封・沒有新的相片';
		case 'tool':
			return { write: '紙筆・寫東西、做相簿', tape: '膠帶・移動東西', decor: '擺飾盒・拿出來擺、收回去', paint: '油漆・換顏色和材質', light: '燈泡・換光線', usb: '隨身碟・文章存成 .md', stamp: '印章・網站的名字、圖示、連結的樣子', lock: '鎖・把抽屜鎖起來' }[c.tool];
		default:
			return '';
	}
}

const noteWords = remember((md) => ({ html: noteHtml(md), excerpt: plain(md, 40) }));

export function boardNotes(): Note[] {
	return notesOnBoard().map((n) => ({
		id: n.id,
		kind: n.kind,
		...noteWords(n.body),
		payload: n.payload ?? null,
		color: n.color,
		x: n.x,
		y: n.y,
		rotation: n.rotation,
		authorName: n.authorName,
		isOwner: n.authorId !== null,
		date: formatDate(n.createdAt),
		isDemo: n.isDemo
	}));
}

/** What the owner also gets while the drawer is open: the open drawer, the tools, and a desk whose things can be moved. */
function loadTools(m: Manifest, objects: (list: ManifestObject[]) => DeskObject[]): Tools | null {
	if (!m.tools || !m.camera) return null;
	const scene = readScene();
	const photographed = photographedScene();
	const setting = (s: Scene): Setting => ({ looks: readLooks(s), light: s.light });
	const was = photographed && setting(photographed);
	return {
		...m.tools,
		objects: objects(m.tools.objects),
		decor: objects(m.objects.filter((o) => o.id in DECOR)).map((o) => ({ ...o, label: DECOR[o.id].name })),
		photo: photoStatus(),
		camera: m.camera,
		studio: m.proof && was ? { proof: m.proof, was: { ...was, light: lightAt(was.light, m.time ?? was.light.preset) }, now: setting(scene) } : null,
		photographed: (photographed ?? scene).objects.map(toItem),
		items: scene.objects.map(toItem),
		things: [
			...trinkets(scene).map((t) => ({ kind: 'decor' as const, title: t.title, object: toItem(t.object) })),
			...catalog(scene).map((c) => ({ kind: c.type, title: c.title, object: toItem(c.object) }))
		],
		waiting: waitingPhotos(),
		shuffled: shuffledNotes()
	};
}

export function loadDesk(isOwner = false): Desk | null {
	const now = renderNow();
	if (!now) return null;
	const { m, left } = now;
	const books = allBooks();
	const present = (list: ManifestObject[]) =>
		list.flatMap((o): DeskObject[] => {
			const content = resolve(o, m, books);
			if (!content) return []; // content was removed since this render: not clickable until the next one
			return [{ id: o.id, index: o.index, kind: o.kind, blur: o.blur, color: o.color, bbox: o.bbox, mask: o.mask, maskBox: o.maskBox, centroid: o.centroid, label: label(content), content }];
		});
	const tools = isOwner ? loadTools(m, present) : null;
	// Once the drawer is open, the closed one is gone
	const objects = present(m.objects).filter((o) => !(tools && o.kind === 'tools') && o.content.type !== 'decor');
	// reading order for keyboard and screen readers: board first (it sits on top), then left to right on the desk
	objects.sort((a, b) => (a.kind === 'board' ? -1 : b.kind === 'board' ? 1 : a.centroid[0] - b.centroid[0]));
	return {
		base: `/renders/${m.version}/`,
		size: m.size,
		frame: m.frame ?? [0, 0, m.size[0], m.size[1]],
		light: m.light ? `/renders/${m.version}/${m.light}` : null,
		noteTint: m.noteTint ?? '#ffffff',
		cork: m.cork ?? '#c39a6b',
		time: m.time ?? 'morning',
		left,
		desk: m.views.desk,
		board: m.views.board,
		hit: m.hit,
		boardSize: m.boardSize,
		objects,
		notes: boardNotes(),
		tape: readScene().toolDrawer?.tape ?? '#8fb3a6',
		tools,
		tall: m.tall ? { ...m.tall, tools: tools && m.tall.tools } : null
	};
}

/** The colour something has on the desk (such as the paper of an essay's sticky note), borrowed by the reading page. */
export function sceneColor(type: ContentType, row: { id: number; slug?: string }): string | null {
	const m = currentRender();
	const o = m?.objects.find((o) => sameRef(o.ref, type, row));
	return o?.color ?? null;
}

/** The colour of every book as the owner wants it now, also of those that are not in the photo. */
export const coverColors = () => new Map(catalog(readScene()).filter((c) => c.type === 'book').map((c) => [c.id, toItem(c.object).color]));
