ALTER TABLE `course_chat_messages` ADD `parts_json` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `course_chat_messages` ADD `meta_json` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE `course_chat_messages` ADD `attachments_json` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `course_chat_messages` ADD `image_data_url` text;--> statement-breakpoint
ALTER TABLE `course_chat_messages` ADD `parent_message_id` text;--> statement-breakpoint
ALTER TABLE `course_chat_messages` ADD `branch_index` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `course_chat_messages` ADD `is_active_branch` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `course_chat_sessions` ADD `provider_id` text;--> statement-breakpoint
ALTER TABLE `course_chat_sessions` ADD `settings_json` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE `course_chat_sessions` ADD `rolling_summary` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `course_chat_sessions` ADD `rolling_summary_upto_id` text;