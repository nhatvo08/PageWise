import {
  sqliteTable,
  text,
  integer,
  real,
  blob,
  index,
} from "drizzle-orm/sqlite-core";

export const documents = sqliteTable(
  "documents",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    author: text("author").default(""),
    fileType: text("file_type").notNull(), // pdf | md | txt | docx | epub | html | pptx
    fileName: text("file_name").notNull(),
    filePath: text("file_path").notNull(),
    fileSize: integer("file_size").default(0).notNull(),
    sourceUrl: text("source_url"),
    totalUnits: integer("total_units").default(1).notNull(),
    currentUnit: integer("current_unit").default(1).notNull(),
    readingProgress: real("reading_progress").default(0).notNull(),
    completedUnitsJson: text("completed_units_json").default("[]").notNull(),
    learningMode: text("learning_mode"), // deep_mastery | exam_cram | null (inherit)
    tocJson: text("toc_json").default("[]").notNull(),
    mediaMetaJson: text("media_meta_json"),
    renderedJson: text("rendered_json"), // Pre-parsed structured content for md/txt/docx/html/pptx/epub
    tagsJson: text("tags_json").default("[]").notNull(),
    folder: text("folder").default("").notNull(),
    ocrStatus: text("ocr_status").default("none").notNull(), // none | needed | processing | done | failed
    scannedPagesJson: text("scanned_pages_json").default("[]").notNull(), // JSON array of 1-based page numbers lacking text layer
    privacyMode: text("privacy_mode").default("standard").notNull(), // standard | local_only
    provenanceJson: text("provenance_json").default("{}").notNull(),
    createdAt: integer("created_at").notNull(),
    lastOpenedAt: integer("last_opened_at").notNull(),
  },
  (table) => [
    index("idx_documents_last_opened").on(table.lastOpenedAt),
    index("idx_documents_created").on(table.createdAt),
  ]
);

export const documentChunks = sqliteTable(
  "document_chunks",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").notNull(),
    unitIndex: integer("unit_index").notNull(),
    unitLabel: text("unit_label").notNull(),
    heading: text("heading").default("").notNull(),
    content: text("content").notNull(),
    embedding: blob("embedding", { mode: "buffer" }),
    embeddingModel: text("embedding_model").default("").notNull(),
    embeddingDim: integer("embedding_dim").default(0).notNull(),
    embeddingUpdatedAt: integer("embedding_updated_at"),
    embeddingStale: integer("embedding_stale").default(0).notNull(),
  },
  (table) => [
    index("idx_chunks_doc").on(table.documentId),
    index("idx_chunks_doc_unit").on(table.documentId, table.unitIndex),
    index("idx_chunks_doc_embed").on(
      table.documentId,
      table.embeddingStale,
      table.embeddingDim
    ),
  ]
);

export const readingLogs = sqliteTable(
  "reading_logs",
  {
    id: text("id").primaryKey(),
    dateKey: text("date_key").notNull(), // YYYY-MM-DD
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    durationSeconds: integer("duration_seconds").default(0).notNull(),
    unitsRead: integer("units_read").default(0).notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("idx_reading_logs_date").on(table.dateKey),
    index("idx_reading_logs_doc").on(table.documentId),
  ]
);
