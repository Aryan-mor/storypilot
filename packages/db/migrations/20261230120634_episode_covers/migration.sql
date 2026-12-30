CREATE TABLE `episode_covers` (
	`approved_at` integer,
	`background_picture` text,
	`background_source` text,
	`cover` text,
	`episode_id` text NOT NULL,
	`hook` text,
	`language` text NOT NULL,
	`episode_label` text,
	`problem` text,
	`prompt` text,
	`status` text DEFAULT 'idle' NOT NULL,
	`title` text,
	CONSTRAINT `episode_covers_pk` PRIMARY KEY(`episode_id`, `language`),
	CONSTRAINT `fk_episode_covers_episode_id_episodes_id_fk` FOREIGN KEY (`episode_id`) REFERENCES `episodes`(`id`) ON DELETE CASCADE
);
