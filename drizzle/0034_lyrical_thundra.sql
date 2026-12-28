ALTER TABLE `quizzes` ADD `source_type` text DEFAULT 'ai' NOT NULL;--> statement-breakpoint
ALTER TABLE `summaries` ADD `source_type` text DEFAULT 'ai' NOT NULL;