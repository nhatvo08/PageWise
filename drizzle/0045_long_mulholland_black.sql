CREATE TABLE `settings_audit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`action` text NOT NULL,
	`source` text DEFAULT 'settings' NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`changed_keys_json` text DEFAULT '[]' NOT NULL,
	`before_json` text DEFAULT '{}' NOT NULL,
	`after_json` text DEFAULT '{}' NOT NULL,
	`scope` text DEFAULT 'global' NOT NULL,
	`scope_id` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `settings_audit_logs_created_at_idx` ON `settings_audit_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `settings_audit_logs_action_idx` ON `settings_audit_logs` (`action`);