CREATE TABLE `scene_positions` (
	`character_id` text NOT NULL,
	`position` integer NOT NULL,
	`scene_id` text NOT NULL,
	`side` text NOT NULL,
	`spot` text NOT NULL,
	CONSTRAINT `scene_positions_pk` PRIMARY KEY(`scene_id`, `character_id`),
	CONSTRAINT `fk_scene_positions_character_id_characters_id_fk` FOREIGN KEY (`character_id`) REFERENCES `characters`(`id`),
	CONSTRAINT `fk_scene_positions_scene_id_script_scenes_id_fk` FOREIGN KEY (`scene_id`) REFERENCES `script_scenes`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `scene_positions_character_id_idx` ON `scene_positions` (`character_id`);