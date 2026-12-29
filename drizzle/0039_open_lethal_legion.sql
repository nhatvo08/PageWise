CREATE TABLE `higher_order_submissions` (
	`id` text PRIMARY KEY NOT NULL,
	`stage` text NOT NULL,
	`bloom_stage_number` integer NOT NULL,
	`document_id` text,
	`course_id` text,
	`concept_ids_json` text DEFAULT '[]' NOT NULL,
	`prompt_text` text NOT NULL,
	`rubric_json` text DEFAULT '[]' NOT NULL,
	`learner_response` text NOT NULL,
	`self_rubric_scores_json` text DEFAULT '[]' NOT NULL,
	`self_confidence` integer,
	`evaluated_score` real NOT NULL,
	`feedback_markdown` text DEFAULT '' NOT NULL,
	`grading_mode` text DEFAULT 'self_rubric' NOT NULL,
	`linked_claim_id` text,
	`provenance_origin` text DEFAULT 'human' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`linked_claim_id`) REFERENCES `knowledge_claims`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `idx_ho_submissions_stage` ON `higher_order_submissions` (`stage`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_ho_submissions_doc` ON `higher_order_submissions` (`document_id`);--> statement-breakpoint
CREATE TABLE `learning_experiments` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`hypothesis` text DEFAULT '' NOT NULL,
	`scope_type` text DEFAULT 'global' NOT NULL,
	`scope_id` text,
	`method_a` text NOT NULL,
	`method_b` text NOT NULL,
	`metric_target` text DEFAULT 'outcome_score' NOT NULL,
	`status` text DEFAULT 'running' NOT NULL,
	`assignment_seed` integer DEFAULT 42 NOT NULL,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_learning_experiments_status` ON `learning_experiments` (`status`,`updated_at`);--> statement-breakpoint
ALTER TABLE `learning_evidence_events` ADD `method_tag` text;--> statement-breakpoint
ALTER TABLE `learning_evidence_events` ADD `bloom_stage` integer;