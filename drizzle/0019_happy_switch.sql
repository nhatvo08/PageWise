CREATE TABLE `chat_skills` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`icon` text DEFAULT 'sparkles' NOT NULL,
	`category` text DEFAULT 'general' NOT NULL,
	`instructions_markdown` text DEFAULT '' NOT NULL,
	`references_json` text DEFAULT '[]' NOT NULL,
	`tool_presets_json` text DEFAULT '{}' NOT NULL,
	`is_built_in` integer DEFAULT 0 NOT NULL,
	`is_customized` integer DEFAULT 0 NOT NULL,
	`enabled` integer DEFAULT 1 NOT NULL,
	`scope` text DEFAULT 'global' NOT NULL,
	`project_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `chat_projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_chat_skills_slug` ON `chat_skills` (`slug`);--> statement-breakpoint
CREATE INDEX `idx_chat_skills_scope_project` ON `chat_skills` (`scope`,`project_id`);