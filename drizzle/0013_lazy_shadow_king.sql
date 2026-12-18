CREATE TABLE `course_chat_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`role` text NOT NULL,
	`content` text NOT NULL,
	`citations_json` text DEFAULT '[]' NOT NULL,
	`followups_json` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `course_chat_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_course_chat_messages_session` ON `course_chat_messages` (`session_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `course_chat_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`course_id` text NOT NULL,
	`title` text NOT NULL,
	`mode` text DEFAULT 'standard' NOT NULL,
	`selected_doc_ids_json` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_course_chat_sessions_course` ON `course_chat_sessions` (`course_id`,`updated_at`);--> statement-breakpoint
CREATE TABLE `course_studio_items` (
	`id` text PRIMARY KEY NOT NULL,
	`course_id` text NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`content_markdown` text DEFAULT '' NOT NULL,
	`payload_json` text DEFAULT '{}' NOT NULL,
	`source_doc_ids_json` text DEFAULT '[]' NOT NULL,
	`citations_json` text DEFAULT '[]' NOT NULL,
	`audio_file_path` text,
	`audio_mime_type` text,
	`is_pinned` integer DEFAULT 0 NOT NULL,
	`exported_note_id` text,
	`converted_document_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_course_studio_course` ON `course_studio_items` (`course_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `idx_course_studio_kind` ON `course_studio_items` (`course_id`,`kind`);--> statement-breakpoint
ALTER TABLE `course_documents` ADD `guide_json` text;--> statement-breakpoint
ALTER TABLE `course_documents` ADD `guide_updated_at` integer;--> statement-breakpoint
ALTER TABLE `courses` ADD `overview_json` text;--> statement-breakpoint
ALTER TABLE `courses` ADD `overview_updated_at` integer;