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
    cardType: text("card_type").default("qa").notNull(), // qa | cloze | image_occlusion
    occlusionJson: text("occlusion_json"), // JSON payload for ImageOcclusionData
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
    siblingGroupId: text("sibling_group_id"),
    buriedUntil: integer("buried_until"),
    isSuspended: integer("is_suspended").default(0).notNull(),
    isLeech: integer("is_leech").default(0).notNull(),
    sourceQuizAttemptId: text("source_quiz_attempt_id"),
    conceptId: text("concept_id"),
    isTransferVariant: integer("is_transfer_variant").default(0).notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("idx_flashcards_doc").on(table.documentId),
    index("idx_flashcards_due").on(table.dueAt),
    index("idx_flashcards_doc_due").on(table.documentId, table.dueAt),
    index("idx_flashcards_sibling").on(table.siblingGroupId),
  ]
);

export const flashcardReviews = sqliteTable(
  "flashcard_reviews",
  {
    id: text("id").primaryKey(),
    flashcardId: text("flashcard_id")
      .notNull()
      .references(() => flashcards.id, { onDelete: "cascade" }),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    rating: text("rating").notNull(), // again | hard | good | easy
    stateBefore: integer("state_before").notNull(),
    stateAfter: integer("state_after").notNull(),
    stabilityAfter: real("stability_after").notNull(),
    difficultyAfter: real("difficulty_after").notNull(),
    scheduledDays: integer("scheduled_days").notNull(),
    hintUsed: integer("hint_used").default(0).notNull(),
    recallScore: real("recall_score"),
    confidenceLevel: integer("confidence_level"),
    responseMs: integer("response_ms"),
    reviewedAt: integer("reviewed_at").notNull(),
    previousStateJson: text("previous_state_json"),
  },
  (table) => [
    index("idx_flashcard_reviews_card").on(table.flashcardId, table.reviewedAt),
    index("idx_flashcard_reviews_doc").on(table.documentId, table.reviewedAt),
    index("idx_flashcard_reviews_at").on(table.reviewedAt),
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
    sourceType: text("source_type").default("ai").notNull(), // ai | deterministic | manual | ai_upgraded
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
  (table) => [
    index("idx_quiz_attempts_quiz").on(table.quizId),
    index("idx_quiz_attempts_quiz_created").on(table.quizId, table.createdAt),
  ]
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
    sourceType: text("source_type").default("ai").notNull(), // ai | deterministic | manual | ai_upgraded
    summaryMarkdown: text("summary_markdown").default("").notNull(),
    mermaidCode: text("mermaid_code").default("").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [index("idx_summaries_doc").on(table.documentId)]
);
