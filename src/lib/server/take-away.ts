// Articles as .md files to take away: one file per article, and the photos in them in a folder next to them.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { desc, eq } from 'drizzle-orm';
import { DATA_DIR, db, schema } from './db';
import type { ZipEntry } from './zip';

type Article = typeof schema.articles.$inferSelect;

const MEDIA = path.join(DATA_DIR, 'media');
/** The owner's own photos in the text. Not part of an address on another site. */
const PHOTO = /(?<!\w)\/media\/(photos\/[\w-]+\.webp)/g;

const dateFmt = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeZone: 'Asia/Taipei' });
/** The same day as the site shows, but written as 2026-12-26, which other programs can read. */
export const isoDate = (d: Date) => dateFmt.format(d);

/** The title as a file name every system accepts: Windows is the strictest. Titles that end up the same get a number. */
function fileName(a: Article, taken: Set<string>): string {
	const clean = a.title.normalize('NFC').replace(/[\\/:*?"<>|\p{Cc}]+/gu, '-').replace(/^[\s.-]+|[\s.-]+$/g, '');
	const short = [...clean].slice(0, 60).join('').trim() || `article-${a.id}`;
	const base = /^(con|prn|aux|nul|(com|lpt)\d)$/i.test(short) ? `${short}_` : short; // Windows keeps these names for itself
	for (let n = 1; ; n++) {
		const name = n === 1 ? base : `${base} ${n}`;
		if (taken.has(name.toLowerCase())) continue;
		taken.add(name.toLowerCase());
		return `${name}.md`;
	}
}

/** The title, date, summary and the book it is in go on top as front matter, which most Markdown editors and blog tools understand. A JSON string is also a valid YAML one. */
function toMarkdown(a: Article, book: string, body: string): string {
	const facts = [`title: ${JSON.stringify(a.title)}`, `date: ${isoDate(a.publishedAt)}`, `category: ${JSON.stringify(book)}`, `summary: ${JSON.stringify(a.summary)}`, ...(a.isDemo ? ['demo: true'] : [])];
	return `---\n${facts.join('\n')}\n---\n\n${body}\n`;
}

/** Every article, newest first, followed by the photos they use. */
export function articleFiles(): ZipEntry[] {
	const taken = new Set<string>();
	const photos = new Map<string, ZipEntry>();
	const { articles, books } = schema;
	const rows = db.select({ a: articles, book: books.title }).from(articles).innerJoin(books, eq(articles.bookId, books.id)).orderBy(desc(articles.publishedAt)).all();
	const files = rows.map(({ a, book }): ZipEntry => {
		const body = a.body.replace(PHOTO, (address: string, file: string) => {
			const full = path.join(MEDIA, file);
			if (!existsSync(full)) return address;
			if (!photos.has(file)) photos.set(file, { name: file, date: a.publishedAt, read: () => readFile(full) });
			return file;
		});
		return { name: fileName(a, taken), date: a.publishedAt, read: () => Buffer.from(toMarkdown(a, book, body), 'utf8') };
	});
	return [...files, ...photos.values()];
}
