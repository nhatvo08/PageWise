CREATE TABLE `acquisition_contexts` (
	`id` text PRIMARY KEY NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`project_or_goal` text DEFAULT '' NOT NULL,
	`guiding_question` text DEFAULT '' NOT NULL,
	`reading_intent` text DEFAULT 'explore' NOT NULL,
	`mental_state_note` text DEFAULT '' NOT NULL,
	`captured_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_acq_ctx_entity` ON `acquisition_contexts` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `idx_acq_ctx_captured` ON `acquisition_contexts` (`captured_at`);--> statement-breakpoint
CREATE TABLE `claim_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`claim_id` text NOT NULL,
	`previous_statement` text NOT NULL,
	`new_statement` text NOT NULL,
	`previous_stance` text NOT NULL,
	`new_stance` text NOT NULL,
	`previous_confidence` real NOT NULL,
	`new_confidence` real NOT NULL,
	`change_type` text DEFAULT 'refinement' NOT NULL,
	`change_reason` text DEFAULT '' NOT NULL,
	`trigger_evidence_ref` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`claim_id`) REFERENCES `knowledge_claims`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_claim_revisions_claim` ON `claim_revisions` (`claim_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_claim_revisions_type` ON `claim_revisions` (`change_type`,`created_at`);--> statement-breakpoint
CREATE TABLE `knowledge_claims` (
	`id` text PRIMARY KEY NOT NULL,
	`statement` text NOT NULL,
	`stance` text DEFAULT 'tentative' NOT NULL,
	`confidence` real DEFAULT 0.6 NOT NULL,
	`domain_tag` text DEFAULT '' NOT NULL,
	`origin_document_id` text,
	`origin_note_id` text,
	`concept_id` text,
	`acquisition_context_id` text,
	`source_excerpt` text DEFAULT '' NOT NULL,
	`provenance_origin` text DEFAULT 'human' NOT NULL,
	`privacy_mode` text DEFAULT 'standard' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`revision_count` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`origin_document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`origin_note_id`) REFERENCES `notes`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`concept_id`) REFERENCES `concepts`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`acquisition_context_id`) REFERENCES `acquisition_contexts`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `idx_claims_status_updated` ON `knowledge_claims` (`status`,`updated_at`);--> statement-breakpoint
CREATE INDEX `idx_claims_doc` ON `knowledge_claims` (`origin_document_id`);--> statement-breakpoint
CREATE INDEX `idx_claims_note` ON `knowledge_claims` (`origin_note_id`);--> statement-breakpoint
CREATE INDEX `idx_claims_concept` ON `knowledge_claims` (`concept_id`);--> statement-breakpoint
CREATE TABLE `knowledge_edges` (
	`id` text PRIMARY KEY NOT NULL,
	`source_type` text NOT NULL,
	`source_id` text NOT NULL,
	`target_type` text NOT NULL,
	`target_id` text NOT NULL,
	`relation_type` text NOT NULL,
	`rationale` text DEFAULT '' NOT NULL,
	`provenance_origin` text DEFAULT 'human' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_knowledge_edges_source` ON `knowledge_edges` (`source_type`,`source_id`);--> statement-breakpoint
CREATE INDEX `idx_knowledge_edges_target` ON `knowledge_edges` (`target_type`,`target_id`);--> statement-breakpoint
CREATE INDEX `idx_knowledge_edges_rel` ON `knowledge_edges` (`relation_type`);--> statement-breakpoint
CREATE TABLE `note_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`note_id` text NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`content` text DEFAULT '' NOT NULL,
	`content_hash` text NOT NULL,
	`trigger_type` text DEFAULT 'manual_edit' NOT NULL,
	`change_summary` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`note_id`) REFERENCES `notes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_note_revisions_note` ON `note_revisions` (`note_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_note_revisions_hash` ON `note_revisions` (`note_id`,`content_hash`);