CREATE TABLE `script_places` (
	`description` text NOT NULL,
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`position` integer NOT NULL,
	`script_id` text NOT NULL,
	CONSTRAINT `fk_script_places_script_id_scripts_id_fk` FOREIGN KEY (`script_id`) REFERENCES `scripts`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `script_scenes` (
	`id` text PRIMARY KEY,
	`place_id` text NOT NULL,
	`position` integer NOT NULL,
	`script_id` text NOT NULL,
	`time` text NOT NULL,
	CONSTRAINT `fk_script_scenes_place_id_script_places_id_fk` FOREIGN KEY (`place_id`) REFERENCES `script_places`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_script_scenes_script_id_scripts_id_fk` FOREIGN KEY (`script_id`) REFERENCES `scripts`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `script_shots` (
	`id` text PRIMARY KEY,
	`motion` text NOT NULL,
	`picture` text NOT NULL,
	`position` integer NOT NULL,
	`scene_id` text NOT NULL,
	CONSTRAINT `fk_script_shots_scene_id_script_scenes_id_fk` FOREIGN KEY (`scene_id`) REFERENCES `script_scenes`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `scripts` (
	`approved_at` integer,
	`created_at` integer NOT NULL,
	`hook` text NOT NULL,
	`id` text PRIMARY KEY,
	`options` text NOT NULL,
	`question` text NOT NULL,
	`story_id` text NOT NULL UNIQUE,
	CONSTRAINT `fk_scripts_story_id_stories_id_fk` FOREIGN KEY (`story_id`) REFERENCES `stories`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `shot_characters` (
	`character_id` text NOT NULL,
	`position` integer NOT NULL,
	`shot_id` text NOT NULL,
	CONSTRAINT `shot_characters_pk` PRIMARY KEY(`shot_id`, `character_id`),
	CONSTRAINT `fk_shot_characters_character_id_characters_id_fk` FOREIGN KEY (`character_id`) REFERENCES `characters`(`id`),
	CONSTRAINT `fk_shot_characters_shot_id_script_shots_id_fk` FOREIGN KEY (`shot_id`) REFERENCES `script_shots`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `shot_lines` (
	`position` integer NOT NULL,
	`shot_id` text NOT NULL,
	`speaker_id` text,
	`style` text NOT NULL,
	`text` text NOT NULL,
	CONSTRAINT `shot_lines_pk` PRIMARY KEY(`shot_id`, `position`),
	CONSTRAINT `fk_shot_lines_shot_id_script_shots_id_fk` FOREIGN KEY (`shot_id`) REFERENCES `script_shots`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_shot_lines_speaker_id_characters_id_fk` FOREIGN KEY (`speaker_id`) REFERENCES `characters`(`id`)
);
--> statement-breakpoint
ALTER TABLE `stories` ADD `gemini_chat_path` text;--> statement-breakpoint
ALTER TABLE `stories` ADD `idea` text;--> statement-breakpoint
ALTER TABLE `stories` ADD `language` text;--> statement-breakpoint
CREATE INDEX `script_places_script_id_idx` ON `script_places` (`script_id`);--> statement-breakpoint
CREATE INDEX `script_scenes_script_id_idx` ON `script_scenes` (`script_id`);--> statement-breakpoint
CREATE INDEX `script_scenes_place_id_idx` ON `script_scenes` (`place_id`);--> statement-breakpoint
CREATE INDEX `script_shots_scene_id_idx` ON `script_shots` (`scene_id`);--> statement-breakpoint
CREATE INDEX `shot_characters_character_id_idx` ON `shot_characters` (`character_id`);--> statement-breakpoint
CREATE INDEX `shot_lines_speaker_id_idx` ON `shot_lines` (`speaker_id`);