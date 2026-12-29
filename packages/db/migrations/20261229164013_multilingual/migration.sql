CREATE TABLE `character_voices` (
	`character_id` text NOT NULL,
	`language` text NOT NULL,
	`voice` text NOT NULL,
	CONSTRAINT `character_voices_pk` PRIMARY KEY(`character_id`, `language`),
	CONSTRAINT `fk_character_voices_character_id_characters_id_fk` FOREIGN KEY (`character_id`) REFERENCES `characters`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `script_version_lines` (
	`episode_id` text NOT NULL,
	`language` text NOT NULL,
	`position` integer NOT NULL,
	`shot_id` text NOT NULL,
	`style` text NOT NULL,
	`text` text NOT NULL,
	CONSTRAINT `script_version_lines_pk` PRIMARY KEY(`episode_id`, `language`, `shot_id`, `position`),
	CONSTRAINT `fk_script_version_lines_episode_id_episodes_id_fk` FOREIGN KEY (`episode_id`) REFERENCES `episodes`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_script_version_lines_shot_id_script_shots_id_fk` FOREIGN KEY (`shot_id`) REFERENCES `script_shots`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `script_versions` (
	`approved_at` integer,
	`episode_id` text NOT NULL,
	`hook` text NOT NULL,
	`language` text NOT NULL,
	`needs_review` integer NOT NULL,
	`options` text NOT NULL,
	`question` text NOT NULL,
	CONSTRAINT `script_versions_pk` PRIMARY KEY(`episode_id`, `language`),
	CONSTRAINT `fk_script_versions_episode_id_episodes_id_fk` FOREIGN KEY (`episode_id`) REFERENCES `episodes`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `narrator_voices` (
	`language` text PRIMARY KEY,
	`voice` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `pending_episode_texts` (
	`caption` text NOT NULL,
	`cover_ms` integer NOT NULL,
	`episode_id` text PRIMARY KEY,
	`hashtags` text NOT NULL,
	`title` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `pending_episode_posts` (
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
	CONSTRAINT `pending_episode_posts_pk` PRIMARY KEY(`episode_id`, `channel_id`)
);
--> statement-breakpoint
INSERT INTO `pending_episode_texts`(`caption`, `cover_ms`, `episode_id`, `hashtags`, `title`)
SELECT `episode_texts`.`caption`, `episode_texts`.`cover_ms`, `episode_texts`.`episode_id`, `episode_texts`.`hashtags`, `episode_texts`.`title`
FROM `episode_texts`
INNER JOIN `episodes` ON `episodes`.`id` = `episode_texts`.`episode_id`
WHERE `episodes`.`language` IS NULL;--> statement-breakpoint
INSERT INTO `pending_episode_posts`(`channel_id`, `episode_id`, `link`, `name`, `platform`, `post_id`, `problem`, `read_at`, `sent_at`, `state`, `time`, `upload_id`, `video_key`)
SELECT `episode_posts`.`channel_id`, `episode_posts`.`episode_id`, `episode_posts`.`link`, `episode_posts`.`name`, `episode_posts`.`platform`, `episode_posts`.`post_id`, `episode_posts`.`problem`, `episode_posts`.`read_at`, `episode_posts`.`sent_at`, `episode_posts`.`state`, `episode_posts`.`time`, `episode_posts`.`upload_id`, `episode_posts`.`video_key`
FROM `episode_posts`
INNER JOIN `episodes` ON `episodes`.`id` = `episode_posts`.`episode_id`
WHERE `episodes`.`language` IS NULL;--> statement-breakpoint
CREATE TABLE `__new_episode_texts` (
	`caption` text NOT NULL,
	`cover_ms` integer NOT NULL,
	`episode_id` text NOT NULL,
	`hashtags` text NOT NULL,
	`language` text NOT NULL,
	`title` text NOT NULL,
	CONSTRAINT `episode_texts_pk` PRIMARY KEY(`episode_id`, `language`),
	CONSTRAINT `fk_episode_texts_episode_id_episodes_id_fk` FOREIGN KEY (`episode_id`) REFERENCES `episodes`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
INSERT INTO `__new_episode_texts`(`caption`, `cover_ms`, `episode_id`, `hashtags`, `language`, `title`)
SELECT `episode_texts`.`caption`, `episode_texts`.`cover_ms`, `episode_texts`.`episode_id`, `episode_texts`.`hashtags`, `episodes`.`language`, `episode_texts`.`title`
FROM `episode_texts`
INNER JOIN `episodes` ON `episodes`.`id` = `episode_texts`.`episode_id`
WHERE `episodes`.`language` IN ('en', 'fa');--> statement-breakpoint
DROP TABLE `episode_texts`;--> statement-breakpoint
ALTER TABLE `__new_episode_texts` RENAME TO `episode_texts`;--> statement-breakpoint
CREATE TABLE `__new_episode_posts` (
	`channel_id` text NOT NULL,
	`episode_id` text NOT NULL,
	`language` text NOT NULL,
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
	CONSTRAINT `episode_posts_pk` PRIMARY KEY(`episode_id`, `channel_id`, `language`),
	CONSTRAINT `fk_episode_posts_episode_id_episodes_id_fk` FOREIGN KEY (`episode_id`) REFERENCES `episodes`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
INSERT INTO `__new_episode_posts`(`channel_id`, `episode_id`, `language`, `link`, `name`, `platform`, `post_id`, `problem`, `read_at`, `sent_at`, `state`, `time`, `upload_id`, `video_key`)
SELECT `episode_posts`.`channel_id`, `episode_posts`.`episode_id`, `episodes`.`language`, `episode_posts`.`link`, `episode_posts`.`name`, `episode_posts`.`platform`, `episode_posts`.`post_id`, `episode_posts`.`problem`, `episode_posts`.`read_at`, `episode_posts`.`sent_at`, `episode_posts`.`state`, `episode_posts`.`time`, `episode_posts`.`upload_id`, `episode_posts`.`video_key`
FROM `episode_posts`
INNER JOIN `episodes` ON `episodes`.`id` = `episode_posts`.`episode_id`
WHERE `episodes`.`language` IN ('en', 'fa');--> statement-breakpoint
DROP TABLE `episode_posts`;--> statement-breakpoint
ALTER TABLE `__new_episode_posts` RENAME TO `episode_posts`;--> statement-breakpoint
CREATE INDEX `episode_posts_state_idx` ON `episode_posts` (`state`);--> statement-breakpoint
CREATE INDEX `script_version_lines_shot_id_idx` ON `script_version_lines` (`shot_id`);
