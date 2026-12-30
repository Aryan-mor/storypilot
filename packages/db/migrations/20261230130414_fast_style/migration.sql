ALTER TABLE `script_scenes` ADD `flashback_caption` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `script_scenes` ADD `is_flashback` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `script_shots` ADD `crop_x` real;--> statement-breakpoint
ALTER TABLE `script_shots` ADD `crop_y` real;--> statement-breakpoint
ALTER TABLE `script_shots` ADD `crop_zoom` real;--> statement-breakpoint
ALTER TABLE `script_shots` ADD `flashback_caption` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `script_shots` ADD `framing` text DEFAULT 'wide' NOT NULL;--> statement-breakpoint
ALTER TABLE `script_shots` ADD `is_flashback` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `script_shots` ADD `reuse_shot_id` text;--> statement-breakpoint
ALTER TABLE `script_shots` ADD `sfx` text DEFAULT 'none' NOT NULL;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_stories` (
	`created_at` integer NOT NULL,
	`flow_project_path` text,
	`gemini_chat_path` text,
	`id` text PRIMARY KEY,
	`line_gap_ms` integer DEFAULT 150 NOT NULL,
	`max_seconds` integer DEFAULT 180 NOT NULL,
	`min_seconds` integer DEFAULT 60 NOT NULL,
	`music_track` text DEFAULT 'tense' NOT NULL,
	`pace` text DEFAULT 'fast' NOT NULL,
	`project_id` text NOT NULL,
	`subtitle_style` text DEFAULT 'band' NOT NULL,
	`title` text NOT NULL,
	`world` text DEFAULT 'real' NOT NULL,
	CONSTRAINT `fk_stories_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`)
);
--> statement-breakpoint
INSERT INTO `__new_stories`(`created_at`, `flow_project_path`, `gemini_chat_path`, `id`, `max_seconds`, `min_seconds`, `project_id`, `title`, `world`) SELECT `created_at`, `flow_project_path`, `gemini_chat_path`, `id`, `max_seconds`, `min_seconds`, `project_id`, `title`, `world` FROM `stories`;--> statement-breakpoint
DROP TABLE `stories`;--> statement-breakpoint
ALTER TABLE `__new_stories` RENAME TO `stories`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
DROP INDEX `story_follow_texts_story_id_idx`;--> statement-breakpoint
CREATE INDEX `stories_project_id_idx` ON `stories` (`project_id`);