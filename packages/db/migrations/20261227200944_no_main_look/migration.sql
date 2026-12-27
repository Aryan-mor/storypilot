ALTER TABLE `episode_characters` ADD `picture` text;--> statement-breakpoint
-- The first look of each character becomes the character's own sheet. One that a script names stays.
CREATE TABLE `__first_looks` (`look_id` text NOT NULL, `character_id` text PRIMARY KEY NOT NULL);--> statement-breakpoint
INSERT INTO `__first_looks` SELECT `id`, `character_id` FROM `looks` WHERE `rowid` = (SELECT `other`.`rowid` FROM `looks` AS `other` WHERE `other`.`character_id` = `looks`.`character_id` ORDER BY `other`.`created_at`, `other`.`rowid` LIMIT 1) AND `id` NOT IN (SELECT `library_look_id` FROM `script_looks` WHERE `library_look_id` IS NOT NULL);--> statement-breakpoint
UPDATE `episode_characters` SET `picture` = (SELECT `episode_looks`.`picture` FROM `episode_looks` INNER JOIN `__first_looks` ON `__first_looks`.`look_id` = `episode_looks`.`look_id` WHERE `episode_looks`.`episode_id` = `episode_characters`.`episode_id` AND `__first_looks`.`character_id` = `episode_characters`.`character_id`);--> statement-breakpoint
-- The other sheets were drawn from the old identity sheet. They still fit the person.
UPDATE `looks` SET `drawn_from` = (SELECT `first`.`picture` FROM `__first_looks` INNER JOIN `looks` AS `first` ON `first`.`id` = `__first_looks`.`look_id` WHERE `__first_looks`.`character_id` = `looks`.`character_id`) WHERE `drawn_from` = (SELECT `picture` FROM `characters` WHERE `characters`.`id` = `looks`.`character_id`) AND `id` NOT IN (SELECT `look_id` FROM `__first_looks`) AND EXISTS (SELECT 1 FROM `__first_looks` INNER JOIN `looks` AS `first` ON `first`.`id` = `__first_looks`.`look_id` WHERE `__first_looks`.`character_id` = `looks`.`character_id` AND `first`.`picture` IS NOT NULL);--> statement-breakpoint
-- The old identity sheet shows sports clothes, so it is not kept, also without a first sheet.
UPDATE `characters` SET (`picture`, `approved_at`, `description`) = (SELECT `first`.`picture`, `first`.`approved_at`, `characters`.`description` || char(10) || 'Wears: ' || `first`.`outfit` FROM `__first_looks` INNER JOIN `looks` AS `first` ON `first`.`id` = `__first_looks`.`look_id` WHERE `__first_looks`.`character_id` = `characters`.`id`) WHERE `id` IN (SELECT `character_id` FROM `__first_looks`);--> statement-breakpoint
DELETE FROM `episode_looks` WHERE `look_id` IN (SELECT `look_id` FROM `__first_looks`);--> statement-breakpoint
DELETE FROM `story_looks` WHERE `look_id` IN (SELECT `look_id` FROM `__first_looks`);--> statement-breakpoint
DELETE FROM `looks` WHERE `id` IN (SELECT `look_id` FROM `__first_looks`);--> statement-breakpoint
DROP TABLE `__first_looks`;
