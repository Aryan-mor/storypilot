CREATE TABLE `episode_places` (
	`episode_id` text NOT NULL,
	`picture` text,
	`place_id` text NOT NULL,
	CONSTRAINT `episode_places_pk` PRIMARY KEY(`episode_id`, `place_id`),
	CONSTRAINT `fk_episode_places_episode_id_episodes_id_fk` FOREIGN KEY (`episode_id`) REFERENCES `episodes`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_episode_places_place_id_places_id_fk` FOREIGN KEY (`place_id`) REFERENCES `places`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `places` (
	`approved_at` integer,
	`changed_from_id` text,
	`created_at` integer NOT NULL,
	`description` text NOT NULL,
	`drawn_from` text,
	`id` text PRIMARY KEY,
	`name` text NOT NULL UNIQUE,
	`picture` text,
	CONSTRAINT `fk_places_changed_from_id_places_id_fk` FOREIGN KEY (`changed_from_id`) REFERENCES `places`(`id`)
);
--> statement-breakpoint
CREATE TABLE `project_places` (
	`place_id` text NOT NULL,
	`project_id` text NOT NULL,
	CONSTRAINT `project_places_pk` PRIMARY KEY(`project_id`, `place_id`),
	CONSTRAINT `fk_project_places_place_id_places_id_fk` FOREIGN KEY (`place_id`) REFERENCES `places`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_project_places_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
ALTER TABLE `script_places` ADD `library_place_id` text REFERENCES places(id);--> statement-breakpoint
CREATE INDEX `episode_places_place_id_idx` ON `episode_places` (`place_id`);--> statement-breakpoint
CREATE INDEX `places_changed_from_id_idx` ON `places` (`changed_from_id`);--> statement-breakpoint
CREATE INDEX `project_places_place_id_idx` ON `project_places` (`place_id`);--> statement-breakpoint
CREATE INDEX `script_places_library_place_id_idx` ON `script_places` (`library_place_id`);