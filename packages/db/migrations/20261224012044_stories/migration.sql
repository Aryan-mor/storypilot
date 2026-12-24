CREATE TABLE `stories` (
	`created_at` integer NOT NULL,
	`flow_project_path` text,
	`id` text PRIMARY KEY,
	`project_id` text NOT NULL,
	`title` text NOT NULL,
	CONSTRAINT `fk_stories_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE RESTRICT
);
--> statement-breakpoint
CREATE INDEX `stories_project_id_idx` ON `stories` (`project_id`);