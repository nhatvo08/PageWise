CREATE TABLE `chat_scheduled_workflows` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`kind` text DEFAULT 'daily_briefing' NOT NULL,
	`workflow_slug` text DEFAULT '' NOT NULL,
	`custom_prompt` text DEFAULT '' NOT NULL,
	`schedule_expr` text DEFAULT 'daily@08:00' NOT NULL,
	`timezone` text DEFAULT 'local' NOT NULL,
	`locale` text DEFAULT 'vi' NOT NULL,
	`target_project_id` text,
	`provider_id` text,
	`enabled` integer DEFAULT 1 NOT NULL,
	`last_run_at` integer,
	`next_run_at` integer NOT NULL,
	`last_status` text DEFAULT 'idle' NOT NULL,
	`last_session_id` text,
	`last_error` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`target_project_id`) REFERENCES `chat_projects`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `idx_chat_scheduled_workflows_due` ON `chat_scheduled_workflows` (`enabled`,`next_run_at`);