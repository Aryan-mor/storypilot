CREATE TABLE `episode_posts` (
	`channel_id` text NOT NULL,
	`episode_id` text NOT NULL,
	`link` text,
	`name` text NOT NULL,
	`platform` text NOT NULL,
	`post_id` text,
	`problem` text,
	`read_at` integer,
	`sent_at` integer NOT NULL,
	`state` text NOT NULL,
	`time` integer NOT NULL,
	`upload_id` text NOT NULL,
	`video_key` text NOT NULL,
	CONSTRAINT `episode_posts_pk` PRIMARY KEY(`episode_id`, `channel_id`),
	CONSTRAINT `fk_episode_posts_episode_id_episodes_id_fk` FOREIGN KEY (`episode_id`) REFERENCES `episodes`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `episode_texts` (
	`caption` text NOT NULL,
	`cover_ms` integer NOT NULL,
	`episode_id` text PRIMARY KEY,
	`hashtags` text NOT NULL,
	`title` text NOT NULL,
	CONSTRAINT `fk_episode_texts_episode_id_episodes_id_fk` FOREIGN KEY (`episode_id`) REFERENCES `episodes`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `project_channels` (
	`channel_id` text NOT NULL,
	`name` text NOT NULL,
	`platform` text NOT NULL,
	`project_id` text NOT NULL,
	CONSTRAINT `project_channels_pk` PRIMARY KEY(`project_id`, `channel_id`),
	CONSTRAINT `fk_project_channels_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `episode_posts_state_idx` ON `episode_posts` (`state`);