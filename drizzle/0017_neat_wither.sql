CREATE TABLE `ai_request_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`task` text NOT NULL,
	`provider_id` text DEFAULT '' NOT NULL,
	`provider_name` text DEFAULT '' NOT NULL,
	`model` text DEFAULT '' NOT NULL,
	`status` text NOT NULL,
	`latency_ms` integer DEFAULT 0 NOT NULL,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`estimated_cost_usd` real,
	`error_message` text DEFAULT '' NOT NULL,
	`prompt_preview` text DEFAULT '' NOT NULL,
	`response_preview` text DEFAULT '' NOT NULL,
	`scope` text DEFAULT '' NOT NULL,
	`scope_id` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `ai_request_logs_created_at_idx` ON `ai_request_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `ai_request_logs_task_idx` ON `ai_request_logs` (`task`);--> statement-breakpoint
CREATE TABLE `settings_overrides` (
	`id` text PRIMARY KEY NOT NULL,
	`scope` text NOT NULL,
	`scope_id` text NOT NULL,
	`key` text NOT NULL,
	`value` text NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `settings_overrides_scope_key_idx` ON `settings_overrides` (`scope`,`scope_id`,`key`);--> statement-breakpoint
CREATE INDEX `settings_overrides_scope_id_idx` ON `settings_overrides` (`scope`,`scope_id`);--> statement-breakpoint
CREATE TABLE `settings_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`icon` text DEFAULT 'sliders' NOT NULL,
	`settings_json` text DEFAULT '{}' NOT NULL,
	`is_builtin` integer DEFAULT 0 NOT NULL,
	`is_active` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
