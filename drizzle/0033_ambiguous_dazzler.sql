CREATE TABLE `chat_sandbox_notebooks` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`cells_json` text DEFAULT '[]' NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_chat_sandbox_notebooks_session` ON `chat_sandbox_notebooks` (`session_id`);--> statement-breakpoint
CREATE TABLE `chat_sandbox_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`runtime` text NOT NULL,
	`trigger` text DEFAULT 'user' NOT NULL,
	`entry_file` text DEFAULT '' NOT NULL,
	`code` text DEFAULT '' NOT NULL,
	`outcome` text DEFAULT 'ok' NOT NULL,
	`stdout` text DEFAULT '' NOT NULL,
	`stderr` text DEFAULT '' NOT NULL,
	`duration_ms` integer DEFAULT 0 NOT NULL,
	`artifacts_json` text DEFAULT '{}' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_chat_sandbox_runs_session` ON `chat_sandbox_runs` (`session_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `chat_sandbox_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`project_id` text,
	`label` text DEFAULT '' NOT NULL,
	`source` text DEFAULT 'auto' NOT NULL,
	`files_json` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_chat_sandbox_snapshots_session` ON `chat_sandbox_snapshots` (`session_id`,`created_at`);--> statement-breakpoint
ALTER TABLE `chat_workspace_files` ADD `course_session_id` text REFERENCES course_chat_sessions(id);--> statement-breakpoint
CREATE INDEX `idx_chat_workspace_files_course_session` ON `chat_workspace_files` (`course_session_id`);--> statement-breakpoint
CREATE INDEX `idx_chat_workspace_files_course_path` ON `chat_workspace_files` (`course_session_id`,`relative_path`);