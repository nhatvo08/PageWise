CREATE TABLE `chat_run_checkpoints` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`surface` text DEFAULT 'reader' NOT NULL,
	`assistant_message_id` text NOT NULL,
	`status` text DEFAULT 'running' NOT NULL,
	`step_index` integer DEFAULT 0 NOT NULL,
	`pending_approval_json` text DEFAULT 'null' NOT NULL,
	`checkpoint_payload_json` text DEFAULT '{}' NOT NULL,
	`context_budget_json` text DEFAULT '{}' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `chat_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_chat_run_checkpoints_session` ON `chat_run_checkpoints` (`session_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `idx_chat_run_checkpoints_status` ON `chat_run_checkpoints` (`status`);