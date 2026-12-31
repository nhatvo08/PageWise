CREATE TABLE `chat_custom_subagents` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`system_prompt` text DEFAULT '' NOT NULL,
	`allow_sandbox_write` integer DEFAULT 0 NOT NULL,
	`max_steps` integer DEFAULT 8 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_chat_custom_subagents_slug` ON `chat_custom_subagents` (`slug`);--> statement-breakpoint
CREATE TABLE `chat_subagent_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`parent_session_id` text NOT NULL,
	`parent_run_id` text,
	`agent_type` text DEFAULT 'researcher' NOT NULL,
	`role` text NOT NULL,
	`mode` text DEFAULT 'sync' NOT NULL,
	`status` text DEFAULT 'running' NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`messages_json` text DEFAULT '[]' NOT NULL,
	`tool_calls_json` text DEFAULT '[]' NOT NULL,
	`sandbox_branch_id` text,
	`proposed_diffs_json` text DEFAULT '[]' NOT NULL,
	`diff_status` text DEFAULT 'none' NOT NULL,
	`duration_ms` integer DEFAULT 0 NOT NULL,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`error_message` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`parent_session_id`) REFERENCES `chat_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_chat_subagent_runs_session` ON `chat_subagent_runs` (`parent_session_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `idx_chat_subagent_runs_status` ON `chat_subagent_runs` (`status`);