CREATE TABLE `picture_queue` (
	`id` integer PRIMARY KEY,
	`is_warning` integer NOT NULL,
	`problem` text,
	`story_id` text,
	CONSTRAINT `fk_picture_queue_story_id_stories_id_fk` FOREIGN KEY (`story_id`) REFERENCES `stories`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `story_pictures` (
	`approved_at` integer,
	`key` text NOT NULL,
	`picture` text NOT NULL,
	`story_id` text NOT NULL,
	CONSTRAINT `story_pictures_pk` PRIMARY KEY(`story_id`, `key`),
	CONSTRAINT `fk_story_pictures_story_id_stories_id_fk` FOREIGN KEY (`story_id`) REFERENCES `stories`(`id`) ON DELETE CASCADE
);
