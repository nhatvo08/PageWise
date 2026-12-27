ALTER TABLE `documents` ADD `completed_units_json` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `documents` ADD `learning_mode` text;--> statement-breakpoint
ALTER TABLE `courses` ADD `learning_mode` text DEFAULT 'deep_mastery' NOT NULL;