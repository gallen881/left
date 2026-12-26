-- Pieces written before codes get a random one here, from the same letters as src/lib/server/address.ts
ALTER TABLE `albums` ADD `code` text DEFAULT '' NOT NULL;--> statement-breakpoint
UPDATE `albums` SET `code` =
	substr('bcdfghjkmnpqrstvwxyz23456789', 1 + abs(random() % 28), 1) ||
	substr('bcdfghjkmnpqrstvwxyz23456789', 1 + abs(random() % 28), 1) ||
	substr('bcdfghjkmnpqrstvwxyz23456789', 1 + abs(random() % 28), 1) ||
	substr('bcdfghjkmnpqrstvwxyz23456789', 1 + abs(random() % 28), 1) ||
	substr('bcdfghjkmnpqrstvwxyz23456789', 1 + abs(random() % 28), 1) ||
	substr('bcdfghjkmnpqrstvwxyz23456789', 1 + abs(random() % 28), 1);--> statement-breakpoint
CREATE UNIQUE INDEX `albums_code_unique` ON `albums` (`code`);--> statement-breakpoint
ALTER TABLE `articles` ADD `code` text DEFAULT '' NOT NULL;--> statement-breakpoint
UPDATE `articles` SET `code` =
	substr('bcdfghjkmnpqrstvwxyz23456789', 1 + abs(random() % 28), 1) ||
	substr('bcdfghjkmnpqrstvwxyz23456789', 1 + abs(random() % 28), 1) ||
	substr('bcdfghjkmnpqrstvwxyz23456789', 1 + abs(random() % 28), 1) ||
	substr('bcdfghjkmnpqrstvwxyz23456789', 1 + abs(random() % 28), 1) ||
	substr('bcdfghjkmnpqrstvwxyz23456789', 1 + abs(random() % 28), 1) ||
	substr('bcdfghjkmnpqrstvwxyz23456789', 1 + abs(random() % 28), 1);--> statement-breakpoint
CREATE UNIQUE INDEX `articles_code_unique` ON `articles` (`code`);--> statement-breakpoint
ALTER TABLE `essays` ADD `code` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `essays` ADD `numbered` integer DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE `essays` SET `numbered` = true, `code` =
	substr('bcdfghjkmnpqrstvwxyz23456789', 1 + abs(random() % 28), 1) ||
	substr('bcdfghjkmnpqrstvwxyz23456789', 1 + abs(random() % 28), 1) ||
	substr('bcdfghjkmnpqrstvwxyz23456789', 1 + abs(random() % 28), 1) ||
	substr('bcdfghjkmnpqrstvwxyz23456789', 1 + abs(random() % 28), 1) ||
	substr('bcdfghjkmnpqrstvwxyz23456789', 1 + abs(random() % 28), 1) ||
	substr('bcdfghjkmnpqrstvwxyz23456789', 1 + abs(random() % 28), 1);--> statement-breakpoint
CREATE UNIQUE INDEX `essays_code_unique` ON `essays` (`code`);
