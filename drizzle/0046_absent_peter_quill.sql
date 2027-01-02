CREATE TABLE `sandbox_workspaces` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`python_executable` text DEFAULT '' NOT NULL,
	`venv_path` text DEFAULT '' NOT NULL,
	`active_file` text DEFAULT '' NOT NULL,
	`open_tabs_json` text DEFAULT '[]' NOT NULL,
	`breakpoints_json` text DEFAULT '{}' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `chat_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_sandbox_workspaces_updated` ON `sandbox_workspaces` (`updated_at`);--> statement-breakpoint
CREATE INDEX `idx_sandbox_workspaces_session` ON `sandbox_workspaces` (`session_id`);