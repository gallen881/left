import { error, fail, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { ALBUM_MAX, type AlbumPhoto } from '#lib/photos.ts';
import { requireAdmin } from '#lib/server/auth.ts';
import { db, schema } from '#lib/server/db/index.ts';
import { articleHtml, plain } from '#lib/server/markdown.ts';
import { photoMinutes, takePhoto } from '#lib/server/photo.ts';
import { discardPhotos, photoSize } from '#lib/server/photos.ts';
import { findPiece } from '#lib/server/pieces.ts';
import { deskIsFullFor, putOnDesk, type ContentType } from '#lib/server/scene.ts';
import type { Actions, PageServerLoad } from './$types';

const { articles, essays, albums, photos } = schema;

/** The last part of the address: article-3 edits article number 3, and nothing means a new piece. */
const find = (piece: string | undefined) => (piece ? (findPiece(piece) ?? error(404, '桌上沒有這一篇')) : null);

export const load: PageServerLoad = ({ params, locals, setHeaders }) => {
	if (!locals.admin) redirect(303, '/login');
	setHeaders({ 'cache-control': 'private, no-store' });
	const was = find(params.piece);
	return { minutes: photoMinutes(), full: was ? [] : deskIsFullFor(), was: was && { type: was.type, title: was.title, summary: was.summary, body: was.body, photos: was.photos } };
};

/** Turns a title into an address: keeps letters of any script and digits, replaces the rest with hyphens, and adds a number when it is taken. */
function slugFor(table: typeof articles | typeof albums, title: string): string {
	const base = title.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || (table === albums ? 'album' : 'article');
	for (let n = 1; ; n++) {
		const slug = n === 1 ? base : `${base}-${n}`;
		if (!db.select({ id: table.id }).from(table).where(eq(table.slug, slug)).get()) return slug;
	}
}

function readPhotos(v: FormDataEntryValue | null): AlbumPhoto[] {
	try {
		const list: unknown = JSON.parse(String(v ?? '[]'));
		return Array.isArray(list) ? list.map((p) => ({ file: String(p?.file), caption: String(p?.caption ?? '').replace(/\s+/g, ' ').trim() })) : [];
	} catch {
		return [];
	}
}

async function read(request: Request) {
	const form = await request.formData();
	const text = (name: string) => String(form.get(name) ?? '').replace(/\r\n/g, '\n').trim();
	const type = (['essay', 'album'] as const).find((t) => t === text('type')) ?? 'article';
	return { type: type as ContentType, title: text('title'), summary: text('summary'), body: text('body'), photos: readPhotos(form.get('photos')), place: text('place') === 'desk' };
}

/** Replaces the whole album with the new order; the files of removed photos are deleted too. */
function fillAlbum(id: number, list: AlbumPhoto[]): boolean {
	const before = db.select().from(photos).where(eq(photos.albumId, id)).all();
	const rows = list.map((p, position) => {
		const size = before.find((b) => b.file === p.file) ?? photoSize(p.file);
		return size && { albumId: id, file: p.file, width: size.width, height: size.height, caption: p.caption, position };
	});
	if (!rows.every((r) => r !== null)) return false;
	db.transaction((tx) => {
		tx.delete(photos).where(eq(photos.albumId, id)).run();
		tx.insert(photos).values(rows).run();
	});
	discardPhotos(before.map((b) => b.file).filter((file) => !list.some((p) => p.file === file)));
	return true;
}

export const actions: Actions = {
	preview: async ({ request, locals }) => {
		requireAdmin(locals);
		const draft = await read(request);
		return { ...draft, html: articleHtml(draft.body) };
	},
	save: async ({ request, params, locals }) => {
		requireAdmin(locals);
		const was = find(params.piece);
		const draft = await read(request);
		const type = was?.type ?? draft.type;
		const { title, body } = draft;
		if (type === 'album') {
			if (!title) return fail(400, { ...draft, message: '相簿還沒有名字。' });
			if (!draft.photos.length) return fail(400, { ...draft, message: '相簿裡還沒有相片。' });
			if (draft.photos.length > ALBUM_MAX) return fail(400, { ...draft, message: `一本相簿最多放 ${ALBUM_MAX} 張。` });
		} else if (!body) return fail(400, { ...draft, message: '還沒有寫內容。' });
		if (type === 'article' && !title) return fail(400, { ...draft, message: '書還沒有書名。' });
		const summary = draft.summary || plain(body, 60);
		const publishedAt = new Date();

		// Demo content the owner has rewritten is their own content
		const isDemo = false;
		let id = was?.id ?? 0, slug = was?.slug ?? '';
		if (type === 'article') {
			if (was) db.update(articles).set({ title, summary, body, isDemo }).where(eq(articles.id, id)).run();
			else ({ id } = db.insert(articles).values({ slug: (slug = slugFor(articles, title)), title, summary, body, publishedAt }).returning({ id: articles.id }).get());
		} else if (type === 'essay') {
			if (was) db.update(essays).set({ body, isDemo }).where(eq(essays.id, id)).run();
			else ({ id } = db.insert(essays).values({ body, publishedAt }).returning({ id: essays.id }).get());
		} else {
			if (!was) ({ id } = db.insert(albums).values({ slug: (slug = slugFor(albums, title)), title, publishedAt }).returning({ id: albums.id }).get());
			if (!fillAlbum(id, draft.photos)) {
				if (!was) db.delete(albums).where(eq(albums.id, id)).run();
				return fail(400, { ...draft, message: '有一張相片已經不在了，請拿掉再試一次。' });
			}
			db.update(albums).set({ title, description: draft.summary, isDemo }).where(eq(albums.id, id)).run();
		}
		// New pieces can be found in the right drawer at once; being on the desk needs a new photo, and they move there when it is done
		if (!was && draft.place && putOnDesk(type, id)) takePhoto();
		redirect(303, type === 'essay' ? `/essays/${id}` : `/${type}s/${encodeURIComponent(slug)}`);
	}
};
