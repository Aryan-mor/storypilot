CREATE TABLE `episode_recordings` (
	`approved_at` integer,
	`episode_id` text NOT NULL,
	`files` text NOT NULL,
	`id` text NOT NULL,
	`key` text NOT NULL,
	CONSTRAINT `episode_recordings_pk` PRIMARY KEY(`episode_id`, `key`),
	CONSTRAINT `fk_episode_recordings_episode_id_episodes_id_fk` FOREIGN KEY (`episode_id`) REFERENCES `episodes`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE `characters` ADD `voice` text;