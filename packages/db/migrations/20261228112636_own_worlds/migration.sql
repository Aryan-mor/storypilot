CREATE TABLE `world_kinds` (
	`body` text NOT NULL,
	`clothes` text NOT NULL,
	`created_at` integer NOT NULL,
	`first_description` text NOT NULL,
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`picture` text,
	`world_id` text NOT NULL,
	CONSTRAINT `fk_world_kinds_world_id_worlds_id_fk` FOREIGN KEY (`world_id`) REFERENCES `worlds`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `worlds` (
	`background` text NOT NULL,
	`created_at` integer NOT NULL,
	`face` text NOT NULL,
	`id` text PRIMARY KEY,
	`medium` text NOT NULL,
	`name` text NOT NULL,
	`style` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `world_kinds_world_id_idx` ON `world_kinds` (`world_id`);