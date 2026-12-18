ALTER TABLE `ai_providers` ADD `is_default_vision` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `ai_providers` ADD `options_json` text DEFAULT '{}' NOT NULL;