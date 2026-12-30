CREATE TABLE `story_speech` (
	`language` text NOT NULL,
	`mode` text NOT NULL,
	`spoken_in` text NOT NULL,
	`story_id` text NOT NULL,
	CONSTRAINT `story_speech_pk` PRIMARY KEY(`story_id`, `language`),
	CONSTRAINT `fk_story_speech_story_id_stories_id_fk` FOREIGN KEY (`story_id`) REFERENCES `stories`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `episode_takes` (
	`approved_at` integer,
	`created_at` integer NOT NULL,
	`episode_id` text NOT NULL,
	`frames` integer NOT NULL,
	`id` text PRIMARY KEY,
	`key` text NOT NULL,
	`prompt` text NOT NULL,
	`seed` integer NOT NULL,
	CONSTRAINT `fk_episode_takes_episode_id_episodes_id_fk` FOREIGN KEY (`episode_id`) REFERENCES `episodes`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE `episodes` ADD `visuals` text DEFAULT 'pictures' NOT NULL;--> statement-breakpoint
ALTER TABLE `script_shots` ADD `movement` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `script_shots` ADD `on_screen_by` text;--> statement-breakpoint
ALTER TABLE `script_shots` ADD `on_screen_speaker_id` text REFERENCES characters(id) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE `script_shots` ADD `uses_picture` integer DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX `episode_takes_episode_id_key_idx` ON `episode_takes` (`episode_id`,`key`);