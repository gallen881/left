import { error, fail, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { ALBUM_MAX, type AlbumPhoto } from '#lib/photos.ts';
import { addressOf, newCode } from '#lib/server/address.ts';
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

function readPhotos(v: FormDataEntryValue | null): AlbumPhoto[] {
	try {
		const list: unknown = JSON.parse(String(v ?? '[]'));
		return Array.isArray(list) ? list.map((p) => ({ file: String(p?.file), caption: String(p?.caption ?? '').replace(/\s+/g, ' ').trim() })) : [];
	} catch {
		return [];
	}
}

const TOO_LONG = { message: '寫得太長了，一次存不下。請分成兩篇。' };

/** What is on the sheet. Null when it is more than the server takes at once: 512 KB, some 170,000 Chinese characters. */
async function read(request: Request) {
	const form = await request.formData().catch(() => null);
	if (!form) return null;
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
		if (!draft) return fail(413, TOO_LONG);
		return { ...draft, html: articleHtml(draft.body) };
	},
	save: async ({ request, params, locals }) => {
		requireAdmin(locals);
		const was = find(params.piece);
		const draft = await read(request);
		if (!draft) return fail(413, TOO_LONG);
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
		// The address is given once and never changes, whatever happens to the title
		const code = was?.code ?? newCode();
		let id = was?.id ?? 0;
		if (type === 'article') {
			if (was) db.update(articles).set({ title, summary, body, isDemo }).where(eq(articles.id, id)).run();
			else ({ id } = db.insert(articles).values({ code, slug: code, title, summary, body, publishedAt }).returning({ id: articles.id }).get());
		} else if (type === 'essay') {
			if (was) db.update(essays).set({ body, isDemo }).where(eq(essays.id, id)).run();
			else ({ id } = db.insert(essays).values({ code, body, publishedAt }).returning({ id: essays.id }).get());
		} else {
			if (!was) ({ id } = db.insert(albums).values({ code, slug: code, title, publishedAt }).returning({ id: albums.id }).get());
			if (!fillAlbum(id, draft.photos)) {
				if (!was) db.delete(albums).where(eq(albums.id, id)).run();
				return fail(400, { ...draft, message: '有一張相片已經不在了，請拿掉再試一次。' });
			}
			db.update(albums).set({ title, description: draft.summary, isDemo }).where(eq(albums.id, id)).run();
		}
		// New pieces can be found in the right drawer at once; being on the desk needs a new photo, and they move there when it is done
		if (!was && draft.place && putOnDesk(type, id)) takePhoto();
		redirect(303, addressOf(type, { code }));
	}
};
