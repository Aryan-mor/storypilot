CREATE TABLE `episodes` (
	`created_at` integer NOT NULL,
	`id` text PRIMARY KEY,
	`idea` text,
	`language` text,
	`number` integer NOT NULL,
	`story_id` text NOT NULL,
	CONSTRAINT `fk_episodes_story_id_stories_id_fk` FOREIGN KEY (`story_id`) REFERENCES `stories`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
-- Each story gets its first episode, which takes over the id of the story.
INSERT INTO `episodes`(`created_at`, `id`, `idea`, `language`, `number`, `story_id`) SELECT `created_at`, `id`, `idea`, `language`, 1, `id` FROM `stories`;--> statement-breakpoint
CREATE TABLE `episode_pictures` (
	`approved_at` integer,
	`episode_id` text NOT NULL,
	`key` text NOT NULL,
	`picture` text NOT NULL,
	CONSTRAINT `episode_pictures_pk` PRIMARY KEY(`episode_id`, `key`),
	CONSTRAINT `fk_episode_pictures_episode_id_episodes_id_fk` FOREIGN KEY (`episode_id`) REFERENCES `episodes`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
INSERT INTO `episode_pictures`(`approved_at`, `episode_id`, `key`, `picture`) SELECT `approved_at`, `story_id`, `key`, `picture` FROM `story_pictures`;--> statement-breakpoint
CREATE TABLE `__new_scripts` (
	`approved_at` integer,
	`created_at` integer NOT NULL,
	`episode_id` text NOT NULL UNIQUE,
	`hook` text NOT NULL,
	`id` text PRIMARY KEY,
	`options` text NOT NULL,
	`question` text NOT NULL,
	CONSTRAINT `fk_scripts_episode_id_episodes_id_fk` FOREIGN KEY (`episode_id`) REFERENCES `episodes`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
INSERT INTO `__new_scripts`(`approved_at`, `created_at`, `episode_id`, `hook`, `id`, `options`, `question`) SELECT `approved_at`, `created_at`, `story_id`, `hook`, `id`, `options`, `question` FROM `scripts`;--> statement-breakpoint
DROP TABLE `scripts`;--> statement-breakpoint
ALTER TABLE `__new_scripts` RENAME TO `scripts`;--> statement-breakpoint
CREATE TABLE `__new_picture_queue` (
	`episode_id` text,
	`id` integer PRIMARY KEY,
	`is_warning` integer NOT NULL,
	`problem` text,
	CONSTRAINT `fk_picture_queue_episode_id_episodes_id_fk` FOREIGN KEY (`episode_id`) REFERENCES `episodes`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
INSERT INTO `__new_picture_queue`(`episode_id`, `id`, `is_warning`, `problem`) SELECT `story_id`, `id`, `is_warning`, `problem` FROM `picture_queue`;--> statement-breakpoint
DROP TABLE `picture_queue`;--> statement-breakpoint
ALTER TABLE `__new_picture_queue` RENAME TO `picture_queue`;--> statement-breakpoint
CREATE UNIQUE INDEX `episodes_story_id_number_idx` ON `episodes` (`story_id`,`number`);--> statement-breakpoint
DROP TABLE `story_pictures`;--> statement-breakpoint
ALTER TABLE `stories` DROP COLUMN `idea`;--> statement-breakpoint
ALTER TABLE `stories` DROP COLUMN `language`;