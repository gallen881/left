CREATE TABLE `books` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`code` text NOT NULL,
	`slug` text NOT NULL,
	`title` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `books_code_unique` ON `books` (`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `books_slug_unique` ON `books` (`slug`);--> statement-breakpoint
-- Until now every book was one article. Each becomes a book of its own with that article in it, under the same number and
-- name, so the books in the photo and in the scene file are still found
INSERT INTO `books` (`id`, `code`, `slug`, `title`) SELECT `id`, `code`, `slug`, `title` FROM `articles`;--> statement-breakpoint
-- New books must not get the number of an article that was torn up: an older photo may still show it
UPDATE `sqlite_sequence` SET `seq` = (SELECT `seq` FROM `sqlite_sequence` WHERE `name` = 'articles') WHERE `name` = 'books';--> statement-breakpoint
-- SQLite cannot add a column that must have a value to a table that has rows, so the table is made again
CREATE TABLE `__new_articles` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`book_id` integer NOT NULL,
	`code` text DEFAULT '' NOT NULL,
	`slug` text NOT NULL,
	`title` text NOT NULL,
	`summary` text NOT NULL,
	`body` text NOT NULL,
	`published_at` integer NOT NULL,
	`archived` integer DEFAULT false NOT NULL,
	`is_demo` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`book_id`) REFERENCES `books`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_articles` (`id`, `book_id`, `code`, `slug`, `title`, `summary`, `body`, `published_at`, `archived`, `is_demo`)
	SELECT `id`, `id`, `code`, `slug`, `title`, `summary`, `body`, `published_at`, `archived`, `is_demo` FROM `articles`;--> statement-breakpoint
DROP TABLE `articles`;--> statement-breakpoint
ALTER TABLE `__new_articles` RENAME TO `articles`;--> statement-breakpoint
CREATE UNIQUE INDEX `articles_code_unique` ON `articles` (`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `articles_slug_unique` ON `articles` (`slug`);--> statement-breakpoint
CREATE INDEX `articles_book` ON `articles` (`book_id`,`published_at`);
