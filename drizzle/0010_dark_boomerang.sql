CREATE TABLE `course_exam_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`course_id` text NOT NULL,
	`exam_json` text NOT NULL,
	`answers_json` text,
	`created_at` integer NOT NULL,
	`submitted_at` integer,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_course_exams_created` ON `course_exam_sessions` (`course_id`,`created_at`);