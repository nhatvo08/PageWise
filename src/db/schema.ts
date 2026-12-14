import {
  sqliteTable,
  text,
  integer,
  real,
  blob,
  index,
} from "drizzle-orm/sqlite-core";

export const documents = sqliteTable("documents", {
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
  tocJson: text("toc_json").default("[]").notNull(),
  renderedJson: text("rendered_json"), // Pre-parsed structured content for md/txt/docx/html/pptx/epub
  tagsJson: text("tags_json").default("[]").notNull(),
  folder: text("folder").default("").notNull(),
  createdAt: integer("created_at").notNull(),
  lastOpenedAt: integer("last_opened_at").notNull(),
});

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
  },
  (table) => [
    index("idx_chunks_doc").on(table.documentId),
    index("idx_chunks_doc_unit").on(table.documentId, table.unitIndex),
  ]
);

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

export const chatSessions = sqliteTable(
  "chat_sessions",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    mode: text("mode").default("standard").notNull(), // standard | socratic
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [index("idx_chat_sessions_doc").on(table.documentId)]
);

export const chatMessages = sqliteTable(
  "chat_messages",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => chatSessions.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // user | assistant
    content: text("content").notNull(),
    contextSnippet: text("context_snippet"),
    citationsJson: text("citations_json").default("[]").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("idx_chat_messages_session").on(table.sessionId)]
);

export const flashcards = sqliteTable(
  "flashcards",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    highlightId: text("highlight_id"),
    front: text("front").notNull(),
    back: text("back").notNull(),
    cardType: text("card_type").default("qa").notNull(), // qa | cloze
    unitIndex: integer("unit_index").default(1).notNull(),
    unitLabel: text("unit_label").default("").notNull(),
    // FSRS state fields
    stability: real("stability").default(0).notNull(),
    difficulty: real("difficulty").default(0).notNull(),
    scheduledDays: integer("scheduled_days").default(0).notNull(),
    reps: integer("reps").default(0).notNull(),
    lapses: integer("lapses").default(0).notNull(),
    learningSteps: integer("learning_steps").default(0).notNull(),
    state: integer("state").default(0).notNull(), // 0=New, 1=Learning, 2=Review, 3=Relearning
    dueAt: integer("due_at").notNull(),
    lastReviewAt: integer("last_review_at"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("idx_flashcards_doc").on(table.documentId),
    index("idx_flashcards_due").on(table.dueAt),
  ]
);

export const quizzes = sqliteTable(
  "quizzes",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    scopeLabel: text("scope_label").default("").notNull(),
    questionsJson: text("questions_json").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("idx_quizzes_doc").on(table.documentId)]
);

export const quizAttempts = sqliteTable(
  "quiz_attempts",
  {
    id: text("id").primaryKey(),
    quizId: text("quiz_id")
      .notNull()
      .references(() => quizzes.id, { onDelete: "cascade" }),
    answersJson: text("answers_json").notNull(),
    resultsJson: text("results_json").notNull(),
    score: real("score").notNull(),
    maxScore: real("max_score").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("idx_quiz_attempts_quiz").on(table.quizId)]
);

export const summaries = sqliteTable(
  "summaries",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    scopeKey: text("scope_key").notNull(), // e.g. "all" | "unit-1-5" | "book:study_guide"
    scopeLabel: text("scope_label").notNull(),
    format: text("format").default("overview").notNull(), // overview | study_guide | glossary | cheatsheet
    summaryMarkdown: text("summary_markdown").default("").notNull(),
    mermaidCode: text("mermaid_code").default("").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [index("idx_summaries_doc").on(table.documentId)]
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
  (table) => [index("idx_reading_logs_date").on(table.dateKey)]
);

export const aiProviders = sqliteTable("ai_providers", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  providerType: text("provider_type").notNull(), // openai-compatible | openai | google | anthropic
  baseUrl: text("base_url").default("").notNull(),
  apiKeyEncrypted: text("api_key_encrypted").default("").notNull(),
  apiKeyMasked: text("api_key_masked").default("").notNull(),
  model: text("model").notNull(),
  embeddingModel: text("embedding_model").default("").notNull(),
  temperature: real("temperature").default(0.4).notNull(),
  maxTokens: integer("max_tokens").default(2048).notNull(),
  isDefaultChat: integer("is_default_chat").default(0).notNull(),
  isDefaultFast: integer("is_default_fast").default(0).notNull(),
  isDefaultEmbedding: integer("is_default_embedding").default(0).notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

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
