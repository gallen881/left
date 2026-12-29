// Books: a book on the desk holds the articles of one category. It comes with its first article and goes with its last.
import { count, desc, eq, max, sql } from 'drizzle-orm';
import { newCode } from './address';
import { db, schema } from './db';

const { articles, books } = schema;

/** All books, the one written in last first. */
export const allBooks = () =>
	db
		.select({
			id: books.id,
			code: books.code,
			slug: books.slug,
			title: books.title,
			count: count(),
			latest: max(articles.publishedAt).mapWith(articles.publishedAt),
			/** Until the owner writes in it */
			isDemo: sql`min(${articles.isDemo})`.mapWith(Boolean)
		})
		.from(books)
		.innerJoin(articles, eq(articles.bookId, books.id))
		.groupBy(books.id)
		.orderBy(desc(max(articles.publishedAt)), desc(books.id))
		.all();

export type Book = ReturnType<typeof allBooks>[number];

export const countArticles = (book: number) => db.select({ n: count() }).from(articles).where(eq(articles.bookId, book)).get()?.n ?? 0;

/** The book of this name: the one there is, or a new one. */
export function bookCalled(title: string): { id: number; isNew: boolean } {
	const known = allBooks().find((b) => b.title === title);
	if (known) return { id: known.id, isNew: false };
	const code = newCode();
	return { ...db.insert(books).values({ code, slug: code, title }).returning({ id: books.id }).get(), isNew: true };
}
