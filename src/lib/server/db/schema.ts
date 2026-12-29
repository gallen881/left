import { sqliteTable, integer, text, real, index } from 'drizzle-orm/sqlite-core';

const createdAt = () =>
	integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date());

/** People with a password, for now only the owner (npm run user:admin sets it). Visitors need no account and never appear here; member is a fallback that is not used yet. */
export const users = sqliteTable('users', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	username: text('username').notNull().unique(),
	displayName: text('display_name').notNull(),
	passwordHash: text('password_hash').notNull(),
	role: text('role', { enum: ['admin', 'member'] }).notNull().default('member'),
	createdAt: createdAt()
});

/**
 * The administrator's logins. Only a hash of the token is stored, so a leaked database cannot be used to log in.
 * They expire after a fixed 30 days and are not extended.
 */
export const sessions = sqliteTable('sessions', {
	tokenHash: text('token_hash').primaryKey(),
	userId: integer('user_id')
		.notNull()
		.references(() => users.id, { onDelete: 'cascade' }),
	expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
	createdAt: createdAt()
});

/** Books: a book on the desk holds the articles of one category. There are no empty ones: a book comes with its first article and goes with its last. */
export const books = sqliteTable('books', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	/** The random code in its address */
	code: text('code').notNull().unique(),
	/** Its name in the starting scene. Books made by the owner repeat the code. */
	slug: text('slug').notNull().unique(),
	title: text('title').notNull()
});

/** Articles: written in a book. archived is no longer used, as below. */
export const articles = sqliteTable(
	'articles',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		bookId: integer('book_id')
			.notNull()
			.references(() => books.id),
		/** The random code in its address */
		code: text('code').notNull().default('').unique(),
		/** The address it had before codes, which still leads to it. Pieces written since then repeat the code. */
		slug: text('slug').notNull().unique(),
		title: text('title').notNull(),
		summary: text('summary').notNull(),
		body: text('body').notNull(),
		publishedAt: integer('published_at', { mode: 'timestamp' }).notNull(),
		archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
		isDemo: integer('is_demo', { mode: 'boolean' }).notNull().default(false)
	},
	(t) => [index('articles_book').on(t.bookId, t.publishedAt)]
);

/** Essays: a sticky note on the desk. Those not in the photo are in the right drawer, so archived is no longer used (drop the column once the old version of the site has stopped). */
export const essays = sqliteTable('essays', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	/** The random code in its address */
	code: text('code').notNull().default('').unique(),
	/** Written before codes, when the id was the address: that address still leads to it. Never set for new essays, whose ids are not public. */
	numbered: integer('numbered', { mode: 'boolean' }).notNull().default(false),
	body: text('body').notNull(),
	publishedAt: integer('published_at', { mode: 'timestamp' }).notNull(),
	archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
	isDemo: integer('is_demo', { mode: 'boolean' }).notNull().default(false)
});

/** Albums: a photo album on the desk. */
export const albums = sqliteTable('albums', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	/** The random code in its address */
	code: text('code').notNull().default('').unique(),
	/** The address it had before codes, which still leads to it, and its name in the starting scene. Pieces written since then repeat the code. */
	slug: text('slug').notNull().unique(),
	title: text('title').notNull(),
	description: text('description').notNull().default(''),
	publishedAt: integer('published_at', { mode: 'timestamp' }).notNull(),
	archived: integer('archived', { mode: 'boolean' }).notNull().default(false),
	isDemo: integer('is_demo', { mode: 'boolean' }).notNull().default(false)
});

export const photos = sqliteTable(
	'photos',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		albumId: integer('album_id')
			.notNull()
			.references(() => albums.id, { onDelete: 'cascade' }),
		/** Path relative to data/media */
		file: text('file').notNull(),
		width: integer('width').notNull(),
		height: integer('height').notNull(),
		caption: text('caption').notNull().default(''),
		position: integer('position').notNull().default(0)
	},
	(t) => [index('photos_album').on(t.albumId, t.position)]
);

/**
 * Notes: a message on the board. The position is in cm on the cork (origin at the top left),
 * and the rotation is in degrees. The content is Markdown text, a doodle (SVG paths), a sticker or an image.
 */
export const notes = sqliteTable(
	'notes',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		/** Only on the owner's notes; visitors' identities are not recorded */
		authorId: integer('author_id').references(() => users.id, { onDelete: 'set null' }),
		authorName: text('author_name').notNull(),
		kind: text('kind', { enum: ['text', 'doodle', 'sticker', 'image'] }).notNull().default('text'),
		body: text('body').notNull().default(''),
		/** The doodle's paths, the sticker's name or the image path, depending on kind */
		payload: text('payload', { mode: 'json' }).$type<Record<string, unknown>>(),
		color: text('color').notNull().default('#f4efe4'),
		x: real('x').notNull(),
		y: real('y').notNull(),
		rotation: real('rotation').notNull().default(0),
		stack: integer('stack').notNull().default(0),
		createdAt: createdAt(),
		movedAt: integer('moved_at', { mode: 'timestamp' }),
		/** Not up yet: a visitor added a photo, and it waits for the owner to look at it */
		hidden: integer('hidden', { mode: 'boolean' }).notNull().default(false),
		isDemo: integer('is_demo', { mode: 'boolean' }).notNull().default(false)
	},
	(t) => [index('notes_visible').on(t.hidden, t.stack)]
);

/** Where a note was before a visitor moved it. Used only by the owner to put it back; who moved it is not recorded. */
export const noteMoves = sqliteTable(
	'note_moves',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		noteId: integer('note_id')
			.notNull()
			.references(() => notes.id, { onDelete: 'cascade' }),
		x: real('x').notNull(),
		y: real('y').notNull(),
		movedAt: integer('moved_at', { mode: 'timestamp' }).notNull()
	},
	(t) => [index('note_moves_time').on(t.movedAt)]
);
