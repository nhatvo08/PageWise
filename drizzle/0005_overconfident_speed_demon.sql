ALTER TABLE `documents` ADD `ocr_status` text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE `documents` ADD `scanned_pages_json` text DEFAULT '[]' NOT NULL;