CREATE TABLE `document_chunks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`document_id` text NOT NULL,
	`chunk_index` integer NOT NULL,
	`unit_index` integer NOT NULL,
	`unit_label` text NOT NULL,
	`heading` text DEFAULT '' NOT NULL,
	`content` text NOT NULL,
	`embedding` blob,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_chunks_doc` ON `document_chunks` (`document_id`);--> statement-breakpoint
CREATE INDEX `idx_chunks_doc_unit` ON `document_chunks` (`document_id`,`unit_index`);--> statement-breakpoint
CREATE TABLE `documents` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`author` text DEFAULT '',
	`file_type` text NOT NULL,
	`file_name` text NOT NULL,
	`file_path` text NOT NULL,
	`file_size` integer DEFAULT 0 NOT NULL,
	`source_url` text,
	`total_units` integer DEFAULT 1 NOT NULL,
	`current_unit` integer DEFAULT 1 NOT NULL,
	`reading_progress` real DEFAULT 0 NOT NULL,
	`toc_json` text DEFAULT '[]' NOT NULL,
	`rendered_json` text,
	`tags_json` text DEFAULT '[]' NOT NULL,
	`folder` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`last_opened_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `reading_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`date_key` text NOT NULL,
	`document_id` text NOT NULL,
	`duration_seconds` integer DEFAULT 0 NOT NULL,
	`units_read` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_reading_logs_date` ON `reading_logs` (`date_key`);--> statement-breakpoint
CREATE TABLE `feynman_checks` (
	`id` text PRIMARY KEY NOT NULL,
	`document_id` text NOT NULL,
	`note_id` text,
	`unit_index` integer,
	`unit_label` text DEFAULT '' NOT NULL,
	`score` integer NOT NULL,
	`verdict` text DEFAULT '' NOT NULL,
	`feedback_markdown` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_feynman_doc` ON `feynman_checks` (`document_id`);--> statement-breakpoint
CREATE TABLE `highlights` (
	`id` text PRIMARY KEY NOT NULL,
	`document_id` text NOT NULL,
	`color` text DEFAULT 'yellow' NOT NULL,
	`selected_text` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`unit_index` integer DEFAULT 1 NOT NULL,
	`unit_label` text DEFAULT '' NOT NULL,
	`locator_json` text DEFAULT '{}' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_highlights_doc` ON `highlights` (`document_id`);--> statement-breakpoint
CREATE TABLE `notes` (
	`id` text PRIMARY KEY NOT NULL,
	`document_id` text NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`content` text DEFAULT '' NOT NULL,
	`category` text DEFAULT 'general' NOT NULL,
	`tags_json` text DEFAULT '[]' NOT NULL,
	`unit_index` integer,
	`unit_label` text DEFAULT '' NOT NULL,
	`is_pinned` integer DEFAULT 0 NOT NULL,
	`source_type` text DEFAULT 'manual' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_notes_doc` ON `notes` (`document_id`);--> statement-breakpoint
CREATE INDEX `idx_notes_doc_unit` ON `notes` (`document_id`,`unit_index`);--> statement-breakpoint
CREATE TABLE `flashcards` (
	`id` text PRIMARY KEY NOT NULL,
	`document_id` text NOT NULL,
	`highlight_id` text,
	`front` text NOT NULL,
	`back` text NOT NULL,
	`card_type` text DEFAULT 'qa' NOT NULL,
	`unit_index` integer DEFAULT 1 NOT NULL,
	`unit_label` text DEFAULT '' NOT NULL,
	`stability` real DEFAULT 0 NOT NULL,
	`difficulty` real DEFAULT 0 NOT NULL,
	`scheduled_days` integer DEFAULT 0 NOT NULL,
	`reps` integer DEFAULT 0 NOT NULL,
	`lapses` integer DEFAULT 0 NOT NULL,
	`learning_steps` integer DEFAULT 0 NOT NULL,
	`state` integer DEFAULT 0 NOT NULL,
	`due_at` integer NOT NULL,
	`last_review_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_flashcards_doc` ON `flashcards` (`document_id`);--> statement-breakpoint
CREATE INDEX `idx_flashcards_due` ON `flashcards` (`due_at`);--> statement-breakpoint
CREATE TABLE `quiz_attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`quiz_id` text NOT NULL,
	`answers_json` text NOT NULL,
	`results_json` text NOT NULL,
	`score` real NOT NULL,
	`max_score` real NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`quiz_id`) REFERENCES `quizzes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_quiz_attempts_quiz` ON `quiz_attempts` (`quiz_id`);--> statement-breakpoint
CREATE TABLE `quizzes` (
	`id` text PRIMARY KEY NOT NULL,
	`document_id` text NOT NULL,
	`title` text NOT NULL,
	`scope_label` text DEFAULT '' NOT NULL,
	`questions_json` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_quizzes_doc` ON `quizzes` (`document_id`);--> statement-breakpoint
CREATE TABLE `summaries` (
	`id` text PRIMARY KEY NOT NULL,
	`document_id` text NOT NULL,
	`scope_key` text NOT NULL,
	`scope_label` text NOT NULL,
	`format` text DEFAULT 'overview' NOT NULL,
	`summary_markdown` text DEFAULT '' NOT NULL,
	`mermaid_code` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_summaries_doc` ON `summaries` (`document_id`);--> statement-breakpoint
CREATE TABLE `chat_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`role` text NOT NULL,
	`content` text NOT NULL,
	`context_snippet` text,
	`citations_json` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `chat_sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_chat_messages_session` ON `chat_messages` (`session_id`);--> statement-breakpoint
CREATE TABLE `chat_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`document_id` text NOT NULL,
	`title` text NOT NULL,
	`mode` text DEFAULT 'standard' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_chat_sessions_doc` ON `chat_sessions` (`document_id`);--> statement-breakpoint
CREATE TABLE `ai_providers` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`provider_type` text NOT NULL,
	`base_url` text DEFAULT '' NOT NULL,
	`api_key_encrypted` text DEFAULT '' NOT NULL,
	`api_key_masked` text DEFAULT '' NOT NULL,
	`model` text NOT NULL,
	`embedding_model` text DEFAULT '' NOT NULL,
	`temperature` real DEFAULT 0.4 NOT NULL,
	`max_tokens` integer DEFAULT 2048 NOT NULL,
	`is_default_chat` integer DEFAULT 0 NOT NULL,
	`is_default_fast` integer DEFAULT 0 NOT NULL,
	`is_default_embedding` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `app_settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` integer NOT NULL
);
