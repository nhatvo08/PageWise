DROP TRIGGER IF EXISTS document_chunks_ai;
--> statement-breakpoint
DROP TRIGGER IF EXISTS document_chunks_ad;
--> statement-breakpoint
DROP TRIGGER IF EXISTS document_chunks_au;
--> statement-breakpoint
DROP TABLE IF EXISTS document_chunks_fts;
--> statement-breakpoint
CREATE VIRTUAL TABLE document_chunks_fts USING fts5(
	heading,
	content,
	content='document_chunks',
	content_rowid='id',
	tokenize='unicode61 remove_diacritics 2'
);
--> statement-breakpoint
CREATE TRIGGER document_chunks_ai AFTER INSERT ON document_chunks BEGIN
	INSERT INTO document_chunks_fts(rowid, heading, content)
	VALUES (new.id, new.heading, new.content);
END;
--> statement-breakpoint
CREATE TRIGGER document_chunks_ad AFTER DELETE ON document_chunks BEGIN
	INSERT INTO document_chunks_fts(document_chunks_fts, rowid, heading, content)
	VALUES ('delete', old.id, old.heading, old.content);
END;
--> statement-breakpoint
CREATE TRIGGER document_chunks_au AFTER UPDATE OF heading, content ON document_chunks BEGIN
	INSERT INTO document_chunks_fts(document_chunks_fts, rowid, heading, content)
	VALUES ('delete', old.id, old.heading, old.content);
	INSERT INTO document_chunks_fts(rowid, heading, content)
	VALUES (new.id, new.heading, new.content);
END;
--> statement-breakpoint
INSERT INTO document_chunks_fts(document_chunks_fts) VALUES('rebuild');
