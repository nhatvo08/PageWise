PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_chat_run_checkpoints` (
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
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_chat_run_checkpoints`("id", "session_id", "surface", "assistant_message_id", "status", "step_index", "pending_approval_json", "checkpoint_payload_json", "context_budget_json", "created_at", "updated_at") SELECT "id", "session_id", "surface", "assistant_message_id", "status", "step_index", "pending_approval_json", "checkpoint_payload_json", "context_budget_json", "created_at", "updated_at" FROM `chat_run_checkpoints`;--> statement-breakpoint
DROP TABLE `chat_run_checkpoints`;--> statement-breakpoint
ALTER TABLE `__new_chat_run_checkpoints` RENAME TO `chat_run_checkpoints`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `idx_chat_run_checkpoints_session` ON `chat_run_checkpoints` (`session_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `idx_chat_run_checkpoints_status` ON `chat_run_checkpoints` (`status`);