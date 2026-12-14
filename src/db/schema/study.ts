import {
  sqliteTable,
  text,
  integer,
  real,
  index,
} from "drizzle-orm/sqlite-core";
import { documents } from "./documents";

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
