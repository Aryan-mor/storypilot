CREATE TABLE `story_follow_texts` (
	`language` text NOT NULL,
	`story_id` text NOT NULL,
	`text` text NOT NULL,
	CONSTRAINT `story_follow_texts_pk` PRIMARY KEY(`story_id`, `language`),
	CONSTRAINT `fk_story_follow_texts_story_id_stories_id_fk` FOREIGN KEY (`story_id`) REFERENCES `stories`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE `script_versions` ADD `teaser` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `scripts` ADD `teaser` text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE INDEX `story_follow_texts_story_id_idx` ON `story_follow_texts` (`story_id`);