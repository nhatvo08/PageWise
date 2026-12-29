CREATE TABLE `canonical_concepts` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`title` text NOT NULL,
	`domain_tag` text DEFAULT '' NOT NULL,
	`document_count` integer DEFAULT 1 NOT NULL,
	`course_count` integer DEFAULT 0 NOT NULL,
	`first_seen_at` integer NOT NULL,
	`last_seen_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_canonical_concepts_slug` ON `canonical_concepts` (`slug`);--> statement-breakpoint
CREATE INDEX `idx_canonical_concepts_seen` ON `canonical_concepts` (`last_seen_at`);--> statement-breakpoint
ALTER TABLE `learning_evidence_events` ADD `transfer_scope` text;--> statement-breakpoint
ALTER TABLE `misconceptions` ADD `error_category` text DEFAULT 'uncategorized' NOT NULL;