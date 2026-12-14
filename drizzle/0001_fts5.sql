CREATE VIRTUAL TABLE IF NOT EXISTS document_chunks_fts USING fts5(
	heading,
	content,
	content='document_chunks',
	content_rowid='id',
	tokenize='unicode61 remove_diacritics 0'
);
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS document_chunks_ai AFTER INSERT ON document_chunks BEGIN
	INSERT INTO document_chunks_fts(rowid, heading, content)
	VALUES (new.id, new.heading, new.content);
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS document_chunks_ad AFTER DELETE ON document_chunks BEGIN
	INSERT INTO document_chunks_fts(document_chunks_fts, rowid, heading, content)
	VALUES ('delete', old.id, old.heading, old.content);
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS document_chunks_au AFTER UPDATE ON document_chunks BEGIN
	INSERT INTO document_chunks_fts(document_chunks_fts, rowid, heading, content)
	VALUES ('delete', old.id, old.heading, old.content);
	INSERT INTO document_chunks_fts(rowid, heading, content)
	VALUES (new.id, new.heading, new.content);
END;
