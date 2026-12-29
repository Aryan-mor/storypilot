CREATE TABLE `built_in_world_kinds` (
	`body` text NOT NULL,
	`clothes` text NOT NULL,
	`created_at` integer NOT NULL,
	`first_description` text NOT NULL,
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`picture` text,
	`subject` text DEFAULT 'adult' NOT NULL,
	`world_id` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `world_kinds` ADD `subject` text DEFAULT 'adult' NOT NULL;--> statement-breakpoint
CREATE INDEX `built_in_world_kinds_world_id_idx` ON `built_in_world_kinds` (`world_id`);
--> statement-breakpoint
-- A kind that a character has stays, also when something else than a command deletes it.
CREATE TRIGGER `world_kinds_in_use` BEFORE DELETE ON `world_kinds`
WHEN EXISTS (SELECT 1 FROM `characters` WHERE `kind` = OLD.`id`)
BEGIN
	SELECT RAISE(ABORT, 'A character is of this kind');
END;
--> statement-breakpoint
-- A kind that a character has stays, also when something else than a command deletes it.
CREATE TRIGGER `built_in_world_kinds_in_use` BEFORE DELETE ON `built_in_world_kinds`
WHEN EXISTS (SELECT 1 FROM `characters` WHERE `kind` = OLD.`id`)
BEGIN
	SELECT RAISE(ABORT, 'A character is of this kind');
END;
