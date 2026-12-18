CREATE TABLE `flashcard_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`flashcard_id` text NOT NULL,
	`document_id` text NOT NULL,
	`rating` text NOT NULL,
	`state_before` integer NOT NULL,
	`state_after` integer NOT NULL,
	`stability_after` real NOT NULL,
	`difficulty_after` real NOT NULL,
	`scheduled_days` integer NOT NULL,
	`hint_used` integer DEFAULT 0 NOT NULL,
	`recall_score` real,
	`reviewed_at` integer NOT NULL,
	FOREIGN KEY (`flashcard_id`) REFERENCES `flashcards`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_flashcard_reviews_card` ON `flashcard_reviews` (`flashcard_id`,`reviewed_at`);--> statement-breakpoint
CREATE INDEX `idx_flashcard_reviews_doc` ON `flashcard_reviews` (`document_id`,`reviewed_at`);--> statement-breakpoint
ALTER TABLE `document_chunks` ADD `embedding_model` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `document_chunks` ADD `embedding_dim` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `document_chunks` ADD `embedding_updated_at` integer;--> statement-breakpoint
ALTER TABLE `document_chunks` ADD `embedding_stale` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `chat_sessions` ADD `rolling_summary` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `chat_sessions` ADD `summary_through_message_id` text;--> statement-breakpoint
CREATE INDEX `idx_reading_logs_doc` ON `reading_logs` (`document_id`);--> statement-breakpoint
CREATE INDEX `idx_flashcards_doc_due` ON `flashcards` (`document_id`,`due_at`);--> statement-breakpoint
CREATE INDEX `idx_quiz_attempts_quiz_created` ON `quiz_attempts` (`quiz_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_chat_messages_session_created` ON `chat_messages` (`session_id`,`created_at`);