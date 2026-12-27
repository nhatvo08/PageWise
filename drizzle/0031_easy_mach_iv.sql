CREATE TABLE `concept_edges` (
	`id` text PRIMARY KEY NOT NULL,
	`source_concept_id` text NOT NULL,
	`target_concept_id` text NOT NULL,
	`relation_type` text NOT NULL,
	`weight` real DEFAULT 1 NOT NULL,
	`rationale` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`source_concept_id`) REFERENCES `concepts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`target_concept_id`) REFERENCES `concepts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_concept_edges_source` ON `concept_edges` (`source_concept_id`);--> statement-breakpoint
CREATE INDEX `idx_concept_edges_target` ON `concept_edges` (`target_concept_id`);--> statement-breakpoint
CREATE INDEX `idx_concept_edges_type` ON `concept_edges` (`relation_type`);--> statement-breakpoint
CREATE TABLE `concepts` (
	`id` text PRIMARY KEY NOT NULL,
	`document_id` text NOT NULL,
	`course_id` text,
	`canonical_concept_id` text,
	`slug` text NOT NULL,
	`title` text NOT NULL,
	`short_definition` text DEFAULT '' NOT NULL,
	`unit_index` integer DEFAULT 1 NOT NULL,
	`unit_label` text DEFAULT '' NOT NULL,
	`source_quote` text DEFAULT '' NOT NULL,
	`extraction_source` text DEFAULT 'lazy_ai' NOT NULL,
	`importance_weight` real DEFAULT 1 NOT NULL,
	`stability_days` real DEFAULT 0 NOT NULL,
	`difficulty` real DEFAULT 5 NOT NULL,
	`retrievability_cache` real DEFAULT 0 NOT NULL,
	`next_review_at` integer,
	`last_unassisted_at` integer,
	`mastery_tier` text DEFAULT 'unseen' NOT NULL,
	`scaffold_level` integer DEFAULT 4 NOT NULL,
	`unassisted_streak` integer DEFAULT 0 NOT NULL,
	`transfer_passed_count` integer DEFAULT 0 NOT NULL,
	`verified_at` integer,
	`calibration_samples` integer DEFAULT 0 NOT NULL,
	`brier_score_ema` real,
	`overconfidence_bias` real DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `idx_concepts_doc` ON `concepts` (`document_id`);--> statement-breakpoint
CREATE INDEX `idx_concepts_doc_unit` ON `concepts` (`document_id`,`unit_index`);--> statement-breakpoint
CREATE INDEX `idx_concepts_course` ON `concepts` (`course_id`);--> statement-breakpoint
CREATE INDEX `idx_concepts_canonical` ON `concepts` (`canonical_concept_id`);--> statement-breakpoint
CREATE INDEX `idx_concepts_tier` ON `concepts` (`mastery_tier`);--> statement-breakpoint
CREATE INDEX `idx_concepts_due` ON `concepts` (`next_review_at`);--> statement-breakpoint
CREATE TABLE `learning_evidence_events` (
	`id` text PRIMARY KEY NOT NULL,
	`concept_id` text,
	`document_id` text NOT NULL,
	`course_id` text,
	`session_id` text,
	`event_type` text NOT NULL,
	`assisted` integer DEFAULT 0 NOT NULL,
	`confidence_level` integer,
	`outcome_score` real,
	`delay_hours_since_prev` real,
	`response_ms` integer,
	`learning_mode_snapshot` text DEFAULT 'deep_mastery' NOT NULL,
	`metadata_json` text DEFAULT '{}' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`concept_id`) REFERENCES `concepts`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`session_id`) REFERENCES `study_sessions`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `idx_evidence_concept` ON `learning_evidence_events` (`concept_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_evidence_doc` ON `learning_evidence_events` (`document_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_evidence_session` ON `learning_evidence_events` (`session_id`);--> statement-breakpoint
CREATE INDEX `idx_evidence_created` ON `learning_evidence_events` (`created_at`);--> statement-breakpoint
CREATE TABLE `misconceptions` (
	`id` text PRIMARY KEY NOT NULL,
	`concept_id` text NOT NULL,
	`document_id` text NOT NULL,
	`pattern_summary` text NOT NULL,
	`learner_belief` text DEFAULT '' NOT NULL,
	`correct_model` text DEFAULT '' NOT NULL,
	`source_type` text NOT NULL,
	`source_ref_id` text,
	`severity` text DEFAULT 'medium' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`occurrences` integer DEFAULT 1 NOT NULL,
	`last_seen_at` integer NOT NULL,
	`resolved_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`concept_id`) REFERENCES `concepts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_misconceptions_concept` ON `misconceptions` (`concept_id`);--> statement-breakpoint
CREATE INDEX `idx_misconceptions_doc_status` ON `misconceptions` (`document_id`,`status`);--> statement-breakpoint
CREATE TABLE `study_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`scope_type` text NOT NULL,
	`scope_id` text,
	`learning_mode` text DEFAULT 'deep_mastery' NOT NULL,
	`budget_minutes` integer DEFAULT 15 NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`plan_json` text DEFAULT '[]' NOT NULL,
	`progress_json` text DEFAULT '{}' NOT NULL,
	`receipt_json` text,
	`active_seconds` integer DEFAULT 0 NOT NULL,
	`started_at` integer NOT NULL,
	`completed_at` integer
);
--> statement-breakpoint
CREATE INDEX `idx_study_sessions_status` ON `study_sessions` (`status`,`started_at`);--> statement-breakpoint
CREATE INDEX `idx_study_sessions_scope` ON `study_sessions` (`scope_type`,`scope_id`);--> statement-breakpoint
ALTER TABLE `feynman_checks` ADD `concept_id` text;--> statement-breakpoint
ALTER TABLE `feynman_checks` ADD `confidence_level` integer;--> statement-breakpoint
ALTER TABLE `flashcard_reviews` ADD `confidence_level` integer;--> statement-breakpoint
ALTER TABLE `flashcard_reviews` ADD `response_ms` integer;--> statement-breakpoint
ALTER TABLE `flashcards` ADD `concept_id` text;--> statement-breakpoint
ALTER TABLE `flashcards` ADD `is_transfer_variant` integer DEFAULT 0 NOT NULL;