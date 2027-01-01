CREATE TABLE `flow_scenes` (
	`end_frame` text,
	`episode_id` text NOT NULL,
	`id` text PRIMARY KEY,
	`position` integer NOT NULL,
	`prompt` text NOT NULL,
	`seconds` real NOT NULL,
	`shot_ids` text NOT NULL,
	`start_frame` text NOT NULL,
	`take_id` text,
	`trim_end_ms` integer,
	`trim_start_ms` integer DEFAULT 0 NOT NULL,
	CONSTRAINT `fk_flow_scenes_episode_id_episodes_id_fk` FOREIGN KEY (`episode_id`) REFERENCES `episodes`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `flow_takes` (
	`app_id` text,
	`created_at` integer NOT NULL,
	`end_frame` text,
	`id` text PRIMARY KEY,
	`is_sent` integer DEFAULT false NOT NULL,
	`problem` text,
	`prompt` text NOT NULL,
	`request_id` text NOT NULL,
	`scene_id` text NOT NULL,
	`source` text NOT NULL,
	`start_frame` text NOT NULL,
	`state` text NOT NULL,
	CONSTRAINT `fk_flow_takes_scene_id_flow_scenes_id_fk` FOREIGN KEY (`scene_id`) REFERENCES `flow_scenes`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `flow_scenes_episode_id_idx` ON `flow_scenes` (`episode_id`);--> statement-breakpoint
CREATE INDEX `flow_takes_scene_id_idx` ON `flow_takes` (`scene_id`);