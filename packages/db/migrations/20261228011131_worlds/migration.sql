ALTER TABLE `characters` RENAME COLUMN `gender` TO `kind`;--> statement-breakpoint
ALTER TABLE `characters` ADD `world` text DEFAULT 'real' NOT NULL;--> statement-breakpoint
ALTER TABLE `places` ADD `world` text DEFAULT 'real' NOT NULL;--> statement-breakpoint
ALTER TABLE `stories` ADD `world` text DEFAULT 'real' NOT NULL;