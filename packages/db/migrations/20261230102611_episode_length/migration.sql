ALTER TABLE `stories` ADD `max_seconds` integer DEFAULT 180 NOT NULL;--> statement-breakpoint
ALTER TABLE `stories` ADD `min_seconds` integer DEFAULT 60 NOT NULL;