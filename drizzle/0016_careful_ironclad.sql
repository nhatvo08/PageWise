ALTER TABLE `ai_providers` ADD `provider_key` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `ai_providers` ADD `models_json` text DEFAULT '[]' NOT NULL;