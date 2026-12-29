// A piece by the owner: an article, an essay or an album. Its id looks like article-3, used in the address of the writing page and when tearing it up.
import { asc, eq } from 'drizzle-orm';
import type { AlbumPhoto } from '#lib/photos.ts';
import { countArticles } from './books';
import { db, schema } from './db';
import { takePhoto } from './photo';
import { discardPhotos, photosIn } from './photos';
import { removeLook } from './scene';

const TABLES = { article: schema.articles, essay: schema.essays, album: schema.albums };

export interface Piece {
	type: keyof typeof TABLES;
	id: number;
	code: string;
	slug: string;
	title: string;
	summary: string;
	body: string;
	photos: AlbumPhoto[];
	/** The book an article is in, and whether it is the only one there */
	book: number | null;
	alone: boolean;
}

export function findPiece(name: string): Piece | null {
	const [, type, digits] = name.match(/^(article|essay|album)-(\d+)$/) ?? [];
	if (!type) return null;
	const id = Number(digits);
	const none = { slug: '', title: '', summary: '', body: '', photos: [], book: null, alone: false };
	if (type === 'album') {
		const a = db.select().from(schema.albums).where(eq(schema.albums.id, id)).get();
		return a ? { ...none, type, id, code: a.code, slug: a.slug, title: a.title, summary: a.description, photos: albumFiles(id) } : null;
	}
	if (type === 'essay') {
		const e = db.select().from(schema.essays).where(eq(schema.essays.id, id)).get();
		return e ? { ...none, type, id, code: e.code, body: e.body } : null;
	}
	const a = db.select().from(schema.articles).where(eq(schema.articles.id, id)).get();
	return a ? { ...none, type: 'article', id, code: a.code, slug: a.slug, title: a.title, summary: a.summary, body: a.body, book: a.bookId, alone: countArticles(a.bookId) === 1 } : null;
}

const albumFiles = (id: number) =>
	db.select({ file: schema.photos.file, caption: schema.photos.caption }).from(schema.photos).where(eq(schema.photos.albumId, id)).orderBy(asc(schema.photos.position)).all();

/** A book goes when nothing is written in it any more. Returns whether it was on the desk, which then needs a new photo. */
export function closeBook(id: number): boolean {
	const { books } = schema;
	const book = db.select().from(books).where(eq(books.id, id)).get();
	if (!book || countArticles(id)) return false;
	db.delete(books).where(eq(books.id, id)).run();
	return removeLook('book', book);
}

/** Tears up a piece, with the photos in it. This cannot be undone. If something goes from the desk, a new photo is taken. */
export function tearPiece(name: string): boolean {
	const p = findPiece(name);
	if (!p) return false;
	db.delete(TABLES[p.type]).where(eq(TABLES[p.type].id, p.id)).run();
	discardPhotos([...p.photos.map((x) => x.file), ...photosIn(p.body)]);
	if (p.type === 'article' ? closeBook(p.book!) : removeLook(p.type, p)) takePhoto();
	return true;
}
