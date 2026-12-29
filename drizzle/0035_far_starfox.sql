CREATE TABLE `data_purge_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id_hash` text NOT NULL,
	`removed_files_count` integer DEFAULT 0 NOT NULL,
	`purged_ai_logs_count` integer DEFAULT 0 NOT NULL,
	`vacuumed` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_data_purge_logs_created` ON `data_purge_logs` (`created_at`);--> statement-breakpoint
CREATE TABLE `sovereignty_exports` (
	`id` text PRIMARY KEY NOT NULL,
	`format_version` text DEFAULT 'pwkb-v1' NOT NULL,
	`target_dir` text NOT NULL,
	`mode` text DEFAULT 'export' NOT NULL,
	`item_counts_json` text DEFAULT '{}' NOT NULL,
	`checksum_sha256` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'ok' NOT NULL,
	`error_message` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_sovereignty_exports_created` ON `sovereignty_exports` (`created_at`);--> statement-breakpoint
ALTER TABLE `documents` ADD `privacy_mode` text DEFAULT 'standard' NOT NULL;--> statement-breakpoint
ALTER TABLE `documents` ADD `provenance_json` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE `feynman_checks` ADD `provenance_origin` text DEFAULT 'ai_inferred' NOT NULL;--> statement-breakpoint
ALTER TABLE `highlights` ADD `provenance_origin` text DEFAULT 'source' NOT NULL;--> statement-breakpoint
ALTER TABLE `notes` ADD `privacy_mode` text DEFAULT 'standard' NOT NULL;--> statement-breakpoint
ALTER TABLE `notes` ADD `provenance_origin` text DEFAULT 'human' NOT NULL;--> statement-breakpoint
ALTER TABLE `notes` ADD `provenance_json` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE `courses` ADD `privacy_mode` text DEFAULT 'standard' NOT NULL;--> statement-breakpoint
ALTER TABLE `concept_edges` ADD `provenance_origin` text DEFAULT 'ai_inferred' NOT NULL;--> statement-breakpoint
ALTER TABLE `concepts` ADD `provenance_origin` text DEFAULT 'ai_inferred' NOT NULL;--> statement-breakpoint
ALTER TABLE `concepts` ADD `provenance_json` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE `misconceptions` ADD `provenance_origin` text DEFAULT 'ai_inferred' NOT NULL;