CREATE TABLE `note_attachments` (
	`id` text PRIMARY KEY NOT NULL,
	`note_id` text,
	`file_name` text NOT NULL,
	`stored_name` text NOT NULL,
	`mime_type` text DEFAULT 'application/octet-stream' NOT NULL,
	`file_kind` text DEFAULT 'file' NOT NULL,
	`file_size` integer DEFAULT 0 NOT NULL,
	`sha256` text DEFAULT '' NOT NULL,
	`metadata_json` text DEFAULT '{}' NOT NULL,
	`extracted_text` text DEFAULT '' NOT NULL,
	`linked_document_id` text,
	`deleted_at` integer,
	`deleted_batch_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`note_id`) REFERENCES `notes`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`linked_document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `idx_note_attachments_note` ON `note_attachments` (`note_id`);--> statement-breakpoint
CREATE INDEX `idx_note_attachments_deleted` ON `note_attachments` (`deleted_at`);--> statement-breakpoint
CREATE INDEX `idx_note_attachments_linked_doc` ON `note_attachments` (`linked_document_id`);--> statement-breakpoint
CREATE TABLE `note_templates` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`category` text DEFAULT 'general' NOT NULL,
	`content` text DEFAULT '' NOT NULL,
	`tags_json` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_note_templates_updated` ON `note_templates` (`updated_at`);--> statement-breakpoint
ALTER TABLE `note_canvases` ADD `deleted_at` integer;--> statement-breakpoint
ALTER TABLE `note_canvases` ADD `deleted_original_folder_id` text;--> statement-breakpoint
ALTER TABLE `note_canvases` ADD `deleted_batch_id` text;--> statement-breakpoint
CREATE INDEX `idx_note_canvases_deleted` ON `note_canvases` (`deleted_at`);--> statement-breakpoint
ALTER TABLE `note_folders` ADD `deleted_at` integer;--> statement-breakpoint
ALTER TABLE `note_folders` ADD `deleted_original_parent_id` text;--> statement-breakpoint
ALTER TABLE `note_folders` ADD `deleted_batch_id` text;--> statement-breakpoint
CREATE INDEX `idx_note_folders_deleted` ON `note_folders` (`deleted_at`);--> statement-breakpoint
ALTER TABLE `notes` ADD `deleted_at` integer;--> statement-breakpoint
ALTER TABLE `notes` ADD `deleted_original_folder_id` text;--> statement-breakpoint
ALTER TABLE `notes` ADD `deleted_batch_id` text;--> statement-breakpoint
CREATE INDEX `idx_notes_deleted` ON `notes` (`deleted_at`);