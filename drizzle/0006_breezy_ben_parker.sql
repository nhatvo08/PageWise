ALTER TABLE `flashcards` ADD `sibling_group_id` text;--> statement-breakpoint
ALTER TABLE `flashcards` ADD `buried_until` integer;--> statement-breakpoint
ALTER TABLE `flashcards` ADD `is_suspended` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `flashcards` ADD `is_leech` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `flashcards` ADD `source_quiz_attempt_id` text;--> statement-breakpoint
CREATE INDEX `idx_flashcards_sibling` ON `flashcards` (`sibling_group_id`);