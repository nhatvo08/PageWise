CREATE TABLE `chat_workspace_files` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text,
	`project_id` text,
	`relative_path` text NOT NULL,
	`original_name` text NOT NULL,
	`stored_file_name` text NOT NULL,
	`media_type` text NOT NULL,
	`kind` text NOT NULL,
	`size` integer DEFAULT 0 NOT NULL,
	`metadata_json` text DEFAULT '{}' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `chat_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `chat_projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_chat_workspace_files_session` ON `chat_workspace_files` (`session_id`);--> statement-breakpoint
CREATE INDEX `idx_chat_workspace_files_project` ON `chat_workspace_files` (`project_id`);--> statement-breakpoint
CREATE INDEX `idx_chat_workspace_files_session_path` ON `chat_workspace_files` (`session_id`,`relative_path`);--> statement-breakpoint
CREATE INDEX `idx_chat_workspace_files_project_path` ON `chat_workspace_files` (`project_id`,`relative_path`);