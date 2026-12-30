ALTER TABLE `script_scenes` ADD `flashback_caption` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `script_scenes` ADD `is_flashback` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `script_shots` ADD `crop_x` real;--> statement-breakpoint
ALTER TABLE `script_shots` ADD `crop_y` real;--> statement-breakpoint
ALTER TABLE `script_shots` ADD `crop_zoom` real;--> statement-breakpoint
ALTER TABLE `script_shots` ADD `flashback_caption` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `script_shots` ADD `framing` text DEFAULT 'wide' NOT NULL;--> statement-breakpoint
ALTER TABLE `script_shots` ADD `is_flashback` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `script_shots` ADD `reuse_shot_id` text;--> statement-breakpoint
ALTER TABLE `script_shots` ADD `sfx` text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE `stories` ADD `line_gap_ms` integer DEFAULT 150 NOT NULL;--> statement-breakpoint
ALTER TABLE `stories` ADD `music_track` text DEFAULT 'tense' NOT NULL;--> statement-breakpoint
ALTER TABLE `stories` ADD `pace` text DEFAULT 'fast' NOT NULL;--> statement-breakpoint
ALTER TABLE `stories` ADD `subtitle_style` text DEFAULT 'band' NOT NULL;
