import {
  sqliteTable,
  text,
  integer,
  index,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";
import { documents } from "./documents";

export const highlights = sqliteTable(
  "highlights",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    color: text("color").default("yellow").notNull(), // yellow | green | blue | pink | purple
    selectedText: text("selected_text").notNull(),
    note: text("note").default("").notNull(),
    unitIndex: integer("unit_index").default(1).notNull(),
    unitLabel: text("unit_label").default("").notNull(),
    locatorJson: text("locator_json").default("{}").notNull(),
    provenanceOrigin: text("provenance_origin").default("source").notNull(), // source | human | ai_inferred | ai_verified_by_human
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("idx_highlights_doc").on(table.documentId),
    index("idx_highlights_created").on(table.createdAt),
  ]
);

export const bookmarks = sqliteTable(
  "bookmarks",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    unitIndex: integer("unit_index").notNull(),
    unitLabel: text("unit_label").default("").notNull(),
    title: text("title").default("").notNull(),
    note: text("note").default("").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("idx_bookmarks_doc").on(table.documentId),
    index("idx_bookmarks_doc_unit").on(table.documentId, table.unitIndex),
  ]
);

export const noteFolders = sqliteTable(
  "note_folders",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    parentId: text("parent_id").references((): AnySQLiteColumn => noteFolders.id, {
      onDelete: "set null",
    }),
    icon: text("icon").default("").notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    deletedAt: integer("deleted_at"),
    deletedOriginalParentId: text("deleted_original_parent_id"),
    deletedBatchId: text("deleted_batch_id"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("idx_note_folders_parent").on(table.parentId),
    index("idx_note_folders_deleted").on(table.deletedAt),
  ]
);

export const notes = sqliteTable(
  "notes",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id").references(() => documents.id, {
      onDelete: "set null",
    }),
    folderId: text("folder_id").references(() => noteFolders.id, {
      onDelete: "set null",
    }),
    title: text("title").default("").notNull(),
    content: text("content").default("").notNull(),
    category: text("category").default("general").notNull(), // general | key_idea | question | review
    tagsJson: text("tags_json").default("[]").notNull(),
    aliasesJson: text("aliases_json").default("[]").notNull(),
    propertiesJson: text("properties_json").default("{}").notNull(),
    dailyDate: text("daily_date"), // YYYY-MM-DD for Daily Notes
    unitIndex: integer("unit_index"), // null = whole document / standalone note
    unitLabel: text("unit_label").default("").notNull(),
    isPinned: integer("is_pinned").default(0).notNull(),
    sourceType: text("source_type").default("manual").notNull(), // manual | ai_chat | summary | merged_highlights | daily | import
    privacyMode: text("privacy_mode").default("standard").notNull(), // standard | local_only
    provenanceOrigin: text("provenance_origin").default("human").notNull(), // source | human | ai_inferred | ai_verified_by_human
    provenanceJson: text("provenance_json").default("{}").notNull(),
    deletedAt: integer("deleted_at"),
    deletedOriginalFolderId: text("deleted_original_folder_id"),
    deletedBatchId: text("deleted_batch_id"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("idx_notes_doc").on(table.documentId),
    index("idx_notes_doc_unit").on(table.documentId, table.unitIndex),
    index("idx_notes_folder").on(table.folderId),
    index("idx_notes_daily_date").on(table.dailyDate),
    index("idx_notes_pinned_updated").on(table.isPinned, table.updatedAt),
    index("idx_notes_updated").on(table.updatedAt),
    index("idx_notes_deleted").on(table.deletedAt),
  ]
);

export const noteLinks = sqliteTable(
  "note_links",
  {
    id: text("id").primaryKey(),
    sourceNoteId: text("source_note_id")
      .notNull()
      .references(() => notes.id, { onDelete: "cascade" }),
    targetNoteId: text("target_note_id").references(() => notes.id, {
      onDelete: "set null",
    }),
    targetDocId: text("target_doc_id").references(() => documents.id, {
      onDelete: "set null",
    }),
    targetTitle: text("target_title").default("").notNull(),
    targetHeading: text("target_heading").default("").notNull(),
    alias: text("alias").default("").notNull(),
    linkType: text("link_type").default("wikilink").notNull(), // wikilink | embed | doc_ref | unit_ref
    contextSnippet: text("context_snippet").default("").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("idx_note_links_source").on(table.sourceNoteId),
    index("idx_note_links_target_note").on(table.targetNoteId),
    index("idx_note_links_target_doc").on(table.targetDocId),
    index("idx_note_links_target_title").on(table.targetTitle),
  ]
);

export const noteCanvases = sqliteTable(
  "note_canvases",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    folderId: text("folder_id").references(() => noteFolders.id, {
      onDelete: "set null",
    }),
    dataJson: text("data_json").default('{"nodes":[],"edges":[]}').notNull(),
    deletedAt: integer("deleted_at"),
    deletedOriginalFolderId: text("deleted_original_folder_id"),
    deletedBatchId: text("deleted_batch_id"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("idx_note_canvases_folder").on(table.folderId),
    index("idx_note_canvases_deleted").on(table.deletedAt),
  ]
);

export const noteAttachments = sqliteTable(
  "note_attachments",
  {
    id: text("id").primaryKey(),
    noteId: text("note_id").references(() => notes.id, {
      onDelete: "set null",
    }),
    fileName: text("file_name").notNull(),
    storedName: text("stored_name").notNull(),
    mimeType: text("mime_type").default("application/octet-stream").notNull(),
    fileKind: text("file_kind").default("file").notNull(), // pdf | docx | pptx | spreadsheet | markdown | code | text | image | audio | video | html | epub | file
    fileSize: integer("file_size").default(0).notNull(),
    sha256: text("sha256").default("").notNull(),
    metadataJson: text("metadata_json").default("{}").notNull(),
    extractedText: text("extracted_text").default("").notNull(),
    linkedDocumentId: text("linked_document_id").references(() => documents.id, {
      onDelete: "set null",
    }),
    deletedAt: integer("deleted_at"),
    deletedBatchId: text("deleted_batch_id"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("idx_note_attachments_note").on(table.noteId),
    index("idx_note_attachments_deleted").on(table.deletedAt),
    index("idx_note_attachments_linked_doc").on(table.linkedDocumentId),
  ]
);

export const noteTemplates = sqliteTable(
  "note_templates",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    description: text("description").default("").notNull(),
    category: text("category").default("general").notNull(),
    content: text("content").default("").notNull(),
    tagsJson: text("tags_json").default("[]").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [index("idx_note_templates_updated").on(table.updatedAt)]
);

export const feynmanChecks = sqliteTable(
  "feynman_checks",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    noteId: text("note_id"),
    conceptId: text("concept_id"),
    unitIndex: integer("unit_index"),
    unitLabel: text("unit_label").default("").notNull(),
    score: integer("score").notNull(),
    confidenceLevel: integer("confidence_level"),
    verdict: text("verdict").default("").notNull(),
    feedbackMarkdown: text("feedback_markdown").default("").notNull(),
    provenanceOrigin: text("provenance_origin").default("ai_inferred").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("idx_feynman_doc").on(table.documentId)]
);

export const customShapePacks = sqliteTable(
  "custom_shape_packs",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    groupName: text("group_name").default("custom").notNull(),
    shapeCount: integer("shape_count").default(0).notNull(),
    packJson: text("pack_json").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [index("idx_custom_shape_packs_updated").on(table.updatedAt)]
);
