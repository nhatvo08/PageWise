CREATE TABLE `chat_instruction_rules` (
	`id` text PRIMARY KEY NOT NULL,
	`scope` text DEFAULT 'global' NOT NULL,
	`project_id` text,
	`session_id` text,
	`title` text NOT NULL,
	`content_markdown` text DEFAULT '' NOT NULL,
	`enabled` integer DEFAULT 1 NOT NULL,
	`priority` integer DEFAULT 100 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `chat_projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_id`) REFERENCES `chat_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_chat_instruction_rules_scope` ON `chat_instruction_rules` (`scope`,`project_id`,`session_id`);--> statement-breakpoint
CREATE TABLE `chat_memory_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`scope` text DEFAULT 'global' NOT NULL,
	`project_id` text,
	`category` text DEFAULT 'fact' NOT NULL,
	`content` text NOT NULL,
	`source_session_id` text,
	`source_message_id` text,
	`provenance` text DEFAULT 'manual' NOT NULL,
	`pinned` integer DEFAULT 0 NOT NULL,
	`confidence` integer DEFAULT 80 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `chat_projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_chat_memory_entries_scope` ON `chat_memory_entries` (`scope`,`project_id`,`updated_at`);