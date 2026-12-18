CREATE TABLE `course_documents` (
	`id` text PRIMARY KEY NOT NULL,
	`course_id` text NOT NULL,
	`document_id` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`role` text DEFAULT 'core' NOT NULL,
	`added_at` integer NOT NULL,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_course_docs_course` ON `course_documents` (`course_id`);--> statement-breakpoint
CREATE INDEX `idx_course_docs_doc` ON `course_documents` (`document_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_course_document` ON `course_documents` (`course_id`,`document_id`);--> statement-breakpoint
CREATE TABLE `courses` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`color` text DEFAULT '#2563eb' NOT NULL,
	`exam_date` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_courses_updated` ON `courses` (`updated_at`);