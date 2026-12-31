CREATE TABLE `chat_run_trace_steps` (
	`id` text PRIMARY KEY NOT NULL,
	`run_id` text NOT NULL,
	`step_index` integer DEFAULT 0 NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`status` text DEFAULT 'done' NOT NULL,
	`started_at` integer NOT NULL,
	`duration_ms` integer DEFAULT 0 NOT NULL,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`payload_json` text DEFAULT '{}' NOT NULL,
	FOREIGN KEY (`run_id`) REFERENCES `chat_run_traces`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_chat_run_trace_steps_run` ON `chat_run_trace_steps` (`run_id`,`step_index`,`started_at`);--> statement-breakpoint
CREATE TABLE `chat_run_traces` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`surface` text DEFAULT 'standalone' NOT NULL,
	`assistant_message_id` text NOT NULL,
	`execution_mode` text DEFAULT 'guided' NOT NULL,
	`status` text DEFAULT 'running' NOT NULL,
	`started_at` integer NOT NULL,
	`finished_at` integer,
	`total_steps` integer DEFAULT 0 NOT NULL,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`cache_read_tokens` integer DEFAULT 0 NOT NULL,
	`estimated_cost_micro_usd` integer DEFAULT 0 NOT NULL,
	`compaction_count` integer DEFAULT 0 NOT NULL,
	`doom_loop_trips` integer DEFAULT 0 NOT NULL,
	`goal_config_json` text DEFAULT 'null' NOT NULL,
	`error_message` text
);
--> statement-breakpoint
CREATE INDEX `idx_chat_run_traces_session` ON `chat_run_traces` (`session_id`,`started_at`);--> statement-breakpoint
CREATE INDEX `idx_chat_run_traces_status` ON `chat_run_traces` (`status`);