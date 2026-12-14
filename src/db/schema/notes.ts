import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";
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
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [index("idx_highlights_doc").on(table.documentId)]
);

export const notes = sqliteTable(
  "notes",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    title: text("title").default("").notNull(),
    content: text("content").default("").notNull(),
    category: text("category").default("general").notNull(), // general | key_idea | question | review
    tagsJson: text("tags_json").default("[]").notNull(),
    unitIndex: integer("unit_index"), // null = whole document / general lesson note
    unitLabel: text("unit_label").default("").notNull(),
    isPinned: integer("is_pinned").default(0).notNull(),
    sourceType: text("source_type").default("manual").notNull(), // manual | ai_chat | summary | merged_highlights
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("idx_notes_doc").on(table.documentId),
    index("idx_notes_doc_unit").on(table.documentId, table.unitIndex),
  ]
);

export const feynmanChecks = sqliteTable(
  "feynman_checks",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    noteId: text("note_id"),
    unitIndex: integer("unit_index"),
    unitLabel: text("unit_label").default("").notNull(),
    score: integer("score").notNull(),
    verdict: text("verdict").default("").notNull(),
    feedbackMarkdown: text("feedback_markdown").default("").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("idx_feynman_doc").on(table.documentId)]
);
