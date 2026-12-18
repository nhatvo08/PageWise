ALTER TABLE `chat_messages` ADD `parts_json` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `chat_messages` ADD `meta_json` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE `chat_messages` ADD `attachments_json` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `chat_messages` ADD `parent_message_id` text;--> statement-breakpoint
ALTER TABLE `chat_messages` ADD `branch_index` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `chat_messages` ADD `is_active_branch` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
CREATE INDEX `idx_chat_messages_parent` ON `chat_messages` (`session_id`,`parent_message_id`);--> statement-breakpoint
ALTER TABLE `chat_sessions` ADD `custom_system_prompt` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `chat_sessions` ADD `settings_json` text DEFAULT '{}' NOT NULL;