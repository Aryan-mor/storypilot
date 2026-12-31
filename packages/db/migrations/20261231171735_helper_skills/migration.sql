CREATE TABLE `episode_covers` (
	`badge` text NOT NULL,
	`episode_id` text NOT NULL,
	`headline` text NOT NULL,
	`image_prompt` text NOT NULL,
	`language` text NOT NULL,
	CONSTRAINT `episode_covers_pk` PRIMARY KEY(`episode_id`, `language`),
	CONSTRAINT `fk_episode_covers_episode_id_episodes_id_fk` FOREIGN KEY (`episode_id`) REFERENCES `episodes`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `helper_skill_story_switches` (
	`enabled` integer NOT NULL,
	`slug` text NOT NULL,
	`story_id` text NOT NULL,
	CONSTRAINT `helper_skill_story_switches_pk` PRIMARY KEY(`story_id`, `slug`),
	CONSTRAINT `fk_helper_skill_story_switches_story_id_stories_id_fk` FOREIGN KEY (`story_id`) REFERENCES `stories`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `helper_skill_switches` (
	`enabled` integer NOT NULL,
	`slug` text PRIMARY KEY
);
--> statement-breakpoint
CREATE TABLE `helper_skills` (
	`body` text NOT NULL,
	`category` text NOT NULL,
	`created_at` integer NOT NULL,
	`description` text NOT NULL,
	`name` text NOT NULL,
	`slug` text PRIMARY KEY,
	`story_id` text,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_helper_skills_story_id_stories_id_fk` FOREIGN KEY (`story_id`) REFERENCES `stories`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `helper_skills_story_id_idx` ON `helper_skills` (`story_id`);