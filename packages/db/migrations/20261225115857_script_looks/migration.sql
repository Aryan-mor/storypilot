CREATE TABLE `script_looks` (
	`character_id` text NOT NULL,
	`id` text PRIMARY KEY,
	`library_look_id` text,
	`name` text NOT NULL,
	`outfit` text NOT NULL,
	`position` integer NOT NULL,
	`script_id` text NOT NULL,
	CONSTRAINT `fk_script_looks_character_id_characters_id_fk` FOREIGN KEY (`character_id`) REFERENCES `characters`(`id`),
	CONSTRAINT `fk_script_looks_library_look_id_looks_id_fk` FOREIGN KEY (`library_look_id`) REFERENCES `looks`(`id`),
	CONSTRAINT `fk_script_looks_script_id_scripts_id_fk` FOREIGN KEY (`script_id`) REFERENCES `scripts`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `story_looks` (
	`look_id` text PRIMARY KEY,
	`story_id` text NOT NULL,
	CONSTRAINT `fk_story_looks_look_id_looks_id_fk` FOREIGN KEY (`look_id`) REFERENCES `looks`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_story_looks_story_id_stories_id_fk` FOREIGN KEY (`story_id`) REFERENCES `stories`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE `shot_characters` ADD `script_look_id` text REFERENCES script_looks(id) ON DELETE CASCADE;--> statement-breakpoint
CREATE INDEX `script_looks_script_id_idx` ON `script_looks` (`script_id`);--> statement-breakpoint
CREATE INDEX `script_looks_character_id_idx` ON `script_looks` (`character_id`);--> statement-breakpoint
CREATE INDEX `script_looks_library_look_id_idx` ON `script_looks` (`library_look_id`);--> statement-breakpoint
CREATE INDEX `shot_characters_script_look_id_idx` ON `shot_characters` (`script_look_id`);--> statement-breakpoint
CREATE INDEX `story_looks_story_id_idx` ON `story_looks` (`story_id`);