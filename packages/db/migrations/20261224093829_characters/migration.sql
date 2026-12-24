CREATE TABLE `character_sheets` (
	`approved_at` integer,
	`character_id` text NOT NULL,
	`kind` text NOT NULL,
	`picture` text NOT NULL,
	CONSTRAINT `character_sheets_pk` PRIMARY KEY(`character_id`, `kind`),
	CONSTRAINT `fk_character_sheets_character_id_characters_id_fk` FOREIGN KEY (`character_id`) REFERENCES `characters`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `characters` (
	`created_at` integer NOT NULL,
	`description` text NOT NULL,
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`outfit` text NOT NULL,
	`story_id` text NOT NULL,
	CONSTRAINT `fk_characters_story_id_stories_id_fk` FOREIGN KEY (`story_id`) REFERENCES `stories`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `characters_story_id_idx` ON `characters` (`story_id`);