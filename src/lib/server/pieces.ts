// A piece by the owner: an article, an essay or an album. Its id looks like article-3, used in the address of the writing page and when tearing it up.
import { asc, eq } from 'drizzle-orm';
import type { AlbumPhoto } from '#lib/photos.ts';
import { db, schema } from './db';
import { takePhoto } from './photo';
import { discardPhotos, photosIn } from './photos';
import { removeLook, type ContentType } from './scene';

const TABLES = { article: schema.articles, essay: schema.essays, album: schema.albums };

export interface Piece {
	type: ContentType;
	id: number;
	code: string;
	slug: string;
	title: string;
	summary: string;
	body: string;
	photos: AlbumPhoto[];
}

export function findPiece(name: string): Piece | null {
	const [, type, digits] = name.match(/^(article|essay|album)-(\d+)$/) ?? [];
	if (!type) return null;
	const id = Number(digits);
	const none = { slug: '', title: '', summary: '', body: '', photos: [] };
	if (type === 'album') {
		const a = db.select().from(schema.albums).where(eq(schema.albums.id, id)).get();
		return a ? { ...none, type, id, code: a.code, slug: a.slug, title: a.title, summary: a.description, photos: albumFiles(id) } : null;
	}
	if (type === 'essay') {
		const e = db.select().from(schema.essays).where(eq(schema.essays.id, id)).get();
		return e ? { ...none, type, id, code: e.code, body: e.body } : null;
	}
	const a = db.select().from(schema.articles).where(eq(schema.articles.id, id)).get();
	return a ? { ...none, type: 'article', id, code: a.code, slug: a.slug, title: a.title, summary: a.summary, body: a.body } : null;
}

const albumFiles = (id: number) =>
	db.select({ file: schema.photos.file, caption: schema.photos.caption }).from(schema.photos).where(eq(schema.photos.albumId, id)).orderBy(asc(schema.photos.position)).all();

/** Tears up a piece, with the photos in it. This cannot be undone. If it is on the desk, a new photo is taken. */
export function tearPiece(name: string): boolean {
	const p = findPiece(name);
	if (!p) return false;
	db.delete(TABLES[p.type]).where(eq(TABLES[p.type].id, p.id)).run();
	discardPhotos([...p.photos.map((x) => x.file), ...photosIn(p.body)]);
	if (removeLook(p.type, p)) takePhoto();
	return true;
}
