CREATE TABLE `chat_artifact_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`artifact_key` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`source` text DEFAULT 'user' NOT NULL,
	`kind` text NOT NULL,
	`code_lang` text DEFAULT 'text' NOT NULL,
	`title` text NOT NULL,
	`content` text NOT NULL,
	`metadata_json` text DEFAULT '{}' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `chat_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_chat_artifact_revisions_session` ON `chat_artifact_revisions` (`session_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_chat_artifact_revisions_key` ON `chat_artifact_revisions` (`session_id`,`artifact_key`,`version`);