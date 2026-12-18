CREATE TABLE `chat_assistants` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`icon` text DEFAULT 'sparkles' NOT NULL,
	`system_prompt` text DEFAULT '' NOT NULL,
	`default_provider_id` text,
	`default_runtime_json` text DEFAULT '{}' NOT NULL,
	`starter_prompts_json` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_chat_assistants_updated` ON `chat_assistants` (`updated_at`);--> statement-breakpoint
CREATE TABLE `chat_projects` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`icon` text DEFAULT 'folder' NOT NULL,
	`color` text DEFAULT '' NOT NULL,
	`system_prompt` text DEFAULT '' NOT NULL,
	`pinned_refs_json` text DEFAULT '[]' NOT NULL,
	`default_provider_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_chat_projects_updated` ON `chat_projects` (`updated_at`);--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_chat_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`document_id` text,
	`kind` text DEFAULT 'document' NOT NULL,
	`project_id` text,
	`assistant_id` text,
	`provider_id` text,
	`is_pinned` integer DEFAULT 0 NOT NULL,
	`title` text NOT NULL,
	`mode` text DEFAULT 'standard' NOT NULL,
	`custom_system_prompt` text DEFAULT '' NOT NULL,
	`settings_json` text DEFAULT '{}' NOT NULL,
	`rolling_summary` text DEFAULT '' NOT NULL,
	`summary_through_message_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `chat_projects`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO `__new_chat_sessions`("id", "document_id", "kind", "project_id", "assistant_id", "provider_id", "is_pinned", "title", "mode", "custom_system_prompt", "settings_json", "rolling_summary", "summary_through_message_id", "created_at", "updated_at") SELECT "id", "document_id", 'document', NULL, NULL, NULL, 0, "title", "mode", "custom_system_prompt", "settings_json", "rolling_summary", "summary_through_message_id", "created_at", "updated_at" FROM `chat_sessions`;--> statement-breakpoint
DROP TABLE `chat_sessions`;--> statement-breakpoint
ALTER TABLE `__new_chat_sessions` RENAME TO `chat_sessions`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `idx_chat_sessions_doc` ON `chat_sessions` (`document_id`);--> statement-breakpoint
CREATE INDEX `idx_chat_sessions_kind_updated` ON `chat_sessions` (`kind`,`updated_at`);--> statement-breakpoint
CREATE INDEX `idx_chat_sessions_project` ON `chat_sessions` (`project_id`);