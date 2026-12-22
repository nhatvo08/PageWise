CREATE TABLE `chat_custom_commands` (
	`id` text PRIMARY KEY NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`scope` text DEFAULT 'global' NOT NULL,
	`project_id` text,
	`assistant_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`plugin_id` text,
	`enabled` integer DEFAULT 0 NOT NULL,
	`args_schema_json` text NOT NULL,
	`mode` text NOT NULL,
	`prompt_template` text NOT NULL,
	`steps_json` text NOT NULL,
	`skill_slug` text,
	`runtime_overrides_json` text NOT NULL,
	`surfaces_json` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `chat_projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`assistant_id`) REFERENCES `chat_assistants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`plugin_id`) REFERENCES `chat_plugins`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `chat_custom_tools` (
	`id` text PRIMARY KEY NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`scope` text DEFAULT 'global' NOT NULL,
	`project_id` text,
	`assistant_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`plugin_id` text,
	`enabled` integer DEFAULT 0 NOT NULL,
	`kind` text NOT NULL,
	`input_schema_json` text NOT NULL,
	`config_json` text NOT NULL,
	`security_tier` text NOT NULL,
	`confirm_on_execute` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `chat_projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`assistant_id`) REFERENCES `chat_assistants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`plugin_id`) REFERENCES `chat_plugins`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `chat_extension_secrets` (
	`id` text PRIMARY KEY NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`scope` text DEFAULT 'global' NOT NULL,
	`project_id` text,
	`assistant_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`key` text NOT NULL,
	`value_encrypted` text NOT NULL,
	`allowed_domains_json` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `chat_projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`assistant_id`) REFERENCES `chat_assistants`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `chat_hooks` (
	`id` text PRIMARY KEY NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`scope` text DEFAULT 'global' NOT NULL,
	`project_id` text,
	`assistant_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`plugin_id` text,
	`enabled` integer DEFAULT 0 NOT NULL,
	`event` text NOT NULL,
	`matcher_json` text NOT NULL,
	`action_kind` text NOT NULL,
	`config_json` text NOT NULL,
	`priority` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `chat_projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`assistant_id`) REFERENCES `chat_assistants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`plugin_id`) REFERENCES `chat_plugins`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `chat_plugins` ADD `schema_version` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `chat_plugins` ADD `scope` text DEFAULT 'global' NOT NULL;--> statement-breakpoint
ALTER TABLE `chat_plugins` ADD `project_id` text REFERENCES chat_projects(id);--> statement-breakpoint
ALTER TABLE `chat_plugins` ADD `assistant_id` text REFERENCES chat_assistants(id);--> statement-breakpoint
ALTER TABLE `chat_plugins` ADD `source` text DEFAULT 'db' NOT NULL;--> statement-breakpoint
ALTER TABLE `chat_plugins` ADD `source_path` text;--> statement-breakpoint
ALTER TABLE `chat_skills` ADD `triggers_json` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE `chat_skills` ADD `bound_tool_ids_json` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `chat_skills` ADD `assistant_id` text REFERENCES chat_assistants(id);