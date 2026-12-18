CREATE TABLE `bookmarks` (
	`id` text PRIMARY KEY NOT NULL,
	`document_id` text NOT NULL,
	`unit_index` integer NOT NULL,
	`unit_label` text DEFAULT '' NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_bookmarks_doc` ON `bookmarks` (`document_id`);--> statement-breakpoint
CREATE INDEX `idx_bookmarks_doc_unit` ON `bookmarks` (`document_id`,`unit_index`);