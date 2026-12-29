CREATE TABLE `cognitive_independence_events` (
	`id` text PRIMARY KEY NOT NULL,
	`event_kind` text NOT NULL,
	`surface` text DEFAULT 'mastery' NOT NULL,
	`entity_id` text,
	`user_chars` integer DEFAULT 0 NOT NULL,
	`ai_chars` integer DEFAULT 0 NOT NULL,
	`metadata_json` text DEFAULT '{}' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_cog_indep_created` ON `cognitive_independence_events` (`created_at`);--> statement-breakpoint
CREATE INDEX `idx_cog_indep_kind` ON `cognitive_independence_events` (`event_kind`,`created_at`);--> statement-breakpoint
CREATE TABLE `epistemic_analyses` (
	`id` text PRIMARY KEY NOT NULL,
	`mode` text NOT NULL,
	`user_argument` text NOT NULL,
	`document_id` text,
	`note_id` text,
	`claim_id` text,
	`source_type` text DEFAULT 'offline_heuristic' NOT NULL,
	`facts_json` text DEFAULT '[]' NOT NULL,
	`inferences_json` text DEFAULT '[]' NOT NULL,
	`speculations_json` text DEFAULT '[]' NOT NULL,
	`limits_json` text DEFAULT '[]' NOT NULL,
	`findings_json` text DEFAULT '[]' NOT NULL,
	`contradictions_json` text DEFAULT '[]' NOT NULL,
	`self_explain_prompt` text DEFAULT '' NOT NULL,
	`provenance_origin` text DEFAULT 'ai_inferred' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`note_id`) REFERENCES `notes`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`claim_id`) REFERENCES `knowledge_claims`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `idx_epistemic_analyses_created` ON `epistemic_analyses` (`created_at`);--> statement-breakpoint
CREATE INDEX `idx_epistemic_analyses_mode` ON `epistemic_analyses` (`mode`,`created_at`);