CREATE TABLE `chat_permission_rules` (
	`id` text PRIMARY KEY NOT NULL,
	`scope` text DEFAULT 'global' NOT NULL,
	`project_id` text,
	`session_id` text,
	`tool_pattern` text NOT NULL,
	`arg_pattern` text DEFAULT '' NOT NULL,
	`decision` text DEFAULT 'allow' NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `chat_projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_id`) REFERENCES `chat_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_chat_permission_rules_scope` ON `chat_permission_rules` (`scope`,`project_id`,`session_id`);--> statement-breakpoint
CREATE TABLE `chat_turn_checkpoints` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`user_message_id` text NOT NULL,
	`assistant_message_id` text NOT NULL,
	`sandbox_snapshot_id` text,
	`artifact_baselines_json` text DEFAULT '[]' NOT NULL,
	`note_baselines_json` text DEFAULT '[]' NOT NULL,
	`touched_targets_json` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `chat_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_chat_turn_checkpoints_session` ON `chat_turn_checkpoints` (`session_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_chat_turn_checkpoints_user_msg` ON `chat_turn_checkpoints` (`session_id`,`user_message_id`);--> statement-breakpoint
ALTER TABLE `chat_run_checkpoints` ADD `pause_kind` text DEFAULT 'approval' NOT NULL;--> statement-breakpoint
ALTER TABLE `chat_run_checkpoints` ADD `serialized_loop_state_json` text DEFAULT '{}' NOT NULL;