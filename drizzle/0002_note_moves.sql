CREATE TABLE `note_moves` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`note_id` integer NOT NULL,
	`x` real NOT NULL,
	`y` real NOT NULL,
	`moved_at` integer NOT NULL,
	FOREIGN KEY (`note_id`) REFERENCES `notes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `note_moves_time` ON `note_moves` (`moved_at`);