CREATE TABLE `note_canvases` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`folder_id` text,
	`data_json` text DEFAULT '{"nodes":[],"edges":[]}' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`folder_id`) REFERENCES `note_folders`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `idx_note_canvases_folder` ON `note_canvases` (`folder_id`);--> statement-breakpoint
CREATE TABLE `note_folders` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`parent_id` text,
	`icon` text DEFAULT '' NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`parent_id`) REFERENCES `note_folders`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `idx_note_folders_parent` ON `note_folders` (`parent_id`);--> statement-breakpoint
CREATE TABLE `note_links` (
	`id` text PRIMARY KEY NOT NULL,
	`source_note_id` text NOT NULL,
	`target_note_id` text,
	`target_doc_id` text,
	`target_title` text DEFAULT '' NOT NULL,
	`target_heading` text DEFAULT '' NOT NULL,
	`alias` text DEFAULT '' NOT NULL,
	`link_type` text DEFAULT 'wikilink' NOT NULL,
	`context_snippet` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`source_note_id`) REFERENCES `notes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`target_note_id`) REFERENCES `notes`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`target_doc_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `idx_note_links_source` ON `note_links` (`source_note_id`);--> statement-breakpoint
CREATE INDEX `idx_note_links_target_note` ON `note_links` (`target_note_id`);--> statement-breakpoint
CREATE INDEX `idx_note_links_target_doc` ON `note_links` (`target_doc_id`);--> statement-breakpoint
CREATE INDEX `idx_note_links_target_title` ON `note_links` (`target_title`);--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_notes` (
	`id` text PRIMARY KEY NOT NULL,
	`document_id` text,
	`folder_id` text,
	`title` text DEFAULT '' NOT NULL,
	`content` text DEFAULT '' NOT NULL,
	`category` text DEFAULT 'general' NOT NULL,
	`tags_json` text DEFAULT '[]' NOT NULL,
	`aliases_json` text DEFAULT '[]' NOT NULL,
	`properties_json` text DEFAULT '{}' NOT NULL,
	`daily_date` text,
	`unit_index` integer,
	`unit_label` text DEFAULT '' NOT NULL,
	`is_pinned` integer DEFAULT 0 NOT NULL,
	`source_type` text DEFAULT 'manual' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`folder_id`) REFERENCES `note_folders`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO `__new_notes`("id", "document_id", "folder_id", "title", "content", "category", "tags_json", "aliases_json", "properties_json", "daily_date", "unit_index", "unit_label", "is_pinned", "source_type", "created_at", "updated_at") SELECT "id", "document_id", NULL, "title", "content", "category", "tags_json", '[]', '{}', NULL, "unit_index", "unit_label", "is_pinned", "source_type", "created_at", "updated_at" FROM `notes`;--> statement-breakpoint
DROP TABLE `notes`;--> statement-breakpoint
ALTER TABLE `__new_notes` RENAME TO `notes`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `idx_notes_doc` ON `notes` (`document_id`);--> statement-breakpoint
CREATE INDEX `idx_notes_doc_unit` ON `notes` (`document_id`,`unit_index`);--> statement-breakpoint
CREATE INDEX `idx_notes_folder` ON `notes` (`folder_id`);--> statement-breakpoint
CREATE INDEX `idx_notes_daily_date` ON `notes` (`daily_date`);--> statement-breakpoint
CREATE VIRTUAL TABLE IF NOT EXISTS `notes_fts` USING fts5(
	title,
	content,
	tags_json,
	aliases_json,
	content='notes',
	content_rowid='rowid',
	tokenize='unicode61 remove_diacritics 2'
);--> statement-breakpoint
CREATE TRIGGER `notes_ai` AFTER INSERT ON `notes` BEGIN
	INSERT INTO `notes_fts`(rowid, title, content, tags_json, aliases_json)
	VALUES (new.rowid, new.title, new.content, new.tags_json, new.aliases_json);
END;--> statement-breakpoint
CREATE TRIGGER `notes_ad` AFTER DELETE ON `notes` BEGIN
	INSERT INTO `notes_fts`(`notes_fts`, rowid, title, content, tags_json, aliases_json)
	VALUES ('delete', old.rowid, old.title, old.content, old.tags_json, old.aliases_json);
END;--> statement-breakpoint
CREATE TRIGGER `notes_au` AFTER UPDATE OF title, content, tags_json, aliases_json ON `notes` BEGIN
	INSERT INTO `notes_fts`(`notes_fts`, rowid, title, content, tags_json, aliases_json)
	VALUES ('delete', old.rowid, old.title, old.content, old.tags_json, old.aliases_json);
	INSERT INTO `notes_fts`(rowid, title, content, tags_json, aliases_json)
	VALUES (new.rowid, new.title, new.content, new.tags_json, new.aliases_json);
END;--> statement-breakpoint
INSERT INTO `notes_fts`(`notes_fts`) VALUES('rebuild');