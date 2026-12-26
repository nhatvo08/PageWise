CREATE INDEX `idx_chunks_doc_embed` ON `document_chunks` (`document_id`,`embedding_stale`,`embedding_dim`);--> statement-breakpoint
CREATE INDEX `idx_documents_last_opened` ON `documents` (`last_opened_at`);--> statement-breakpoint
CREATE INDEX `idx_documents_created` ON `documents` (`created_at`);--> statement-breakpoint
CREATE INDEX `idx_highlights_created` ON `highlights` (`created_at`);--> statement-breakpoint
CREATE INDEX `idx_notes_pinned_updated` ON `notes` (`is_pinned`,`updated_at`);--> statement-breakpoint
CREATE INDEX `idx_notes_updated` ON `notes` (`updated_at`);--> statement-breakpoint
CREATE INDEX `idx_flashcard_reviews_at` ON `flashcard_reviews` (`reviewed_at`);