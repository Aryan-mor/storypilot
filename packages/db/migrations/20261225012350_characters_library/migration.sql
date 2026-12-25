CREATE TABLE `looks` (
	`approved_at` integer,
	`character_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`drawn_from` text,
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`outfit` text NOT NULL,
	`picture` text,
	CONSTRAINT `fk_looks_character_id_characters_id_fk` FOREIGN KEY (`character_id`) REFERENCES `characters`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `episode_characters` (
	`character_id` text NOT NULL,
	`episode_id` text NOT NULL,
	CONSTRAINT `episode_characters_pk` PRIMARY KEY(`episode_id`, `character_id`),
	CONSTRAINT `fk_episode_characters_character_id_characters_id_fk` FOREIGN KEY (`character_id`) REFERENCES `characters`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_episode_characters_episode_id_episodes_id_fk` FOREIGN KEY (`episode_id`) REFERENCES `episodes`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `episode_looks` (
	`episode_id` text NOT NULL,
	`look_id` text NOT NULL,
	`picture` text NOT NULL,
	CONSTRAINT `episode_looks_pk` PRIMARY KEY(`episode_id`, `look_id`),
	CONSTRAINT `fk_episode_looks_episode_id_episodes_id_fk` FOREIGN KEY (`episode_id`) REFERENCES `episodes`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_episode_looks_look_id_looks_id_fk` FOREIGN KEY (`look_id`) REFERENCES `looks`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `library` (
	`flow_project_path` text NOT NULL,
	`id` integer PRIMARY KEY
);
--> statement-breakpoint
CREATE TABLE `project_characters` (
	`character_id` text NOT NULL,
	`project_id` text NOT NULL,
	CONSTRAINT `project_characters_pk` PRIMARY KEY(`project_id`, `character_id`),
	CONSTRAINT `fk_project_characters_character_id_characters_id_fk` FOREIGN KEY (`character_id`) REFERENCES `characters`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_project_characters_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
-- The outfit of each character becomes its first look, which takes over the id of the character.
INSERT INTO `looks`(`approved_at`, `character_id`, `created_at`, `drawn_from`, `id`, `name`, `outfit`, `picture`) SELECT `outfit_sheet`.`approved_at`, `characters`.`id`, `characters`.`created_at`, `identity_sheet`.`picture`, `characters`.`id`, 'Main', `characters`.`outfit`, `outfit_sheet`.`picture` FROM `characters` LEFT JOIN `character_sheets` AS `identity_sheet` ON `identity_sheet`.`character_id` = `characters`.`id` AND `identity_sheet`.`kind` = 'identity' LEFT JOIN `character_sheets` AS `outfit_sheet` ON `outfit_sheet`.`character_id` = `characters`.`id` AND `outfit_sheet`.`kind` = 'outfit';--> statement-breakpoint
INSERT INTO `project_characters`(`character_id`, `project_id`) SELECT `characters`.`id`, `stories`.`project_id` FROM `characters` INNER JOIN `stories` ON `stories`.`id` = `characters`.`story_id`;--> statement-breakpoint
INSERT INTO `episode_characters`(`character_id`, `episode_id`) SELECT `characters`.`id`, `episodes`.`id` FROM `characters` INNER JOIN `episodes` ON `episodes`.`story_id` = `characters`.`story_id`;--> statement-breakpoint
-- An episode that has pictures keeps the approved sheets of its people, so its shots stay.
INSERT INTO `episode_looks`(`episode_id`, `look_id`, `picture`) SELECT DISTINCT `scripts`.`episode_id`, `looks`.`id`, `looks`.`picture` FROM `shot_characters` INNER JOIN `script_shots` ON `script_shots`.`id` = `shot_characters`.`shot_id` INNER JOIN `script_scenes` ON `script_scenes`.`id` = `script_shots`.`scene_id` INNER JOIN `scripts` ON `scripts`.`id` = `script_scenes`.`script_id` INNER JOIN `looks` ON `looks`.`character_id` = `shot_characters`.`character_id` WHERE `looks`.`picture` IS NOT NULL AND `looks`.`approved_at` IS NOT NULL AND EXISTS (SELECT 1 FROM `episode_pictures` WHERE `episode_pictures`.`episode_id` = `scripts`.`episode_id`);--> statement-breakpoint
CREATE TABLE `__new_characters` (
	`approved_at` integer,
	`created_at` integer NOT NULL,
	`description` text NOT NULL,
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`picture` text
);
--> statement-breakpoint
INSERT INTO `__new_characters`(`approved_at`, `created_at`, `description`, `id`, `name`, `picture`) SELECT `character_sheets`.`approved_at`, `characters`.`created_at`, `characters`.`description`, `characters`.`id`, `characters`.`name`, `character_sheets`.`picture` FROM `characters` LEFT JOIN `character_sheets` ON `character_sheets`.`character_id` = `characters`.`id` AND `character_sheets`.`kind` = 'identity';--> statement-breakpoint
DROP TABLE `characters`;--> statement-breakpoint
ALTER TABLE `__new_characters` RENAME TO `characters`;--> statement-breakpoint
CREATE INDEX `looks_character_id_idx` ON `looks` (`character_id`);--> statement-breakpoint
CREATE INDEX `episode_characters_character_id_idx` ON `episode_characters` (`character_id`);--> statement-breakpoint
CREATE INDEX `episode_looks_look_id_idx` ON `episode_looks` (`look_id`);--> statement-breakpoint
CREATE INDEX `project_characters_character_id_idx` ON `project_characters` (`character_id`);--> statement-breakpoint
DROP TABLE `character_sheets`;