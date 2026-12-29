import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { documents } from "./documents";

export const courses = sqliteTable(
  "courses",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    description: text("description").default("").notNull(),
    color: text("color").default("#2563eb").notNull(),
    examDate: text("exam_date"), // Optional YYYY-MM-DD target exam date
    learningMode: text("learning_mode").default("deep_mastery").notNull(), // deep_mastery | exam_cram
    privacyMode: text("privacy_mode").default("standard").notNull(), // standard | local_only
    notebookConfigJson: text("notebook_config_json"),
    studyPlanJson: text("study_plan_json"),
    knowledgeGraphJson: text("knowledge_graph_json"),
    overviewJson: text("overview_json"), // Cached AI Notebook Guide JSON
    overviewUpdatedAt: integer("overview_updated_at"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [index("idx_courses_updated").on(table.updatedAt)]
);

export const courseDocuments = sqliteTable(
  "course_documents",
  {
    id: text("id").primaryKey(),
    courseId: text("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    sortOrder: integer("sort_order").default(0).notNull(),
    role: text("role").default("core").notNull(), // core | slides | paper | reference
    groupName: text("group_name").default("").notNull(),
    notes: text("notes").default("").notNull(),
    guideJson: text("guide_json"), // Cached AI Source Guide JSON
    guideUpdatedAt: integer("guide_updated_at"),
    addedAt: integer("added_at").notNull(),
  },
  (table) => [
    index("idx_course_docs_course").on(table.courseId),
    index("idx_course_docs_doc").on(table.documentId),
    uniqueIndex("uq_course_document").on(table.courseId, table.documentId),
  ]
);

export const courseExamSessions = sqliteTable(
  "course_exam_sessions",
  {
    id: text("id").primaryKey(),
    courseId: text("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    examJson: text("exam_json").notNull(),
    answersJson: text("answers_json"),
    createdAt: integer("created_at").notNull(),
    submittedAt: integer("submitted_at"),
  },
  (table) => [index("idx_course_exams_created").on(table.courseId, table.createdAt)]
);

export const courseChatSessions = sqliteTable(
  "course_chat_sessions",
  {
    id: text("id").primaryKey(),
    courseId: text("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    mode: text("mode").default("standard").notNull(), // standard | socratic | intuitive | exam
    selectedDocIdsJson: text("selected_doc_ids_json"),
    providerId: text("provider_id"),
    settingsJson: text("settings_json").default("{}").notNull(),
    rollingSummary: text("rolling_summary").default("").notNull(),
    rollingSummaryUptoId: text("rolling_summary_upto_id"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("idx_course_chat_sessions_course").on(table.courseId, table.updatedAt),
  ]
);

export const courseChatMessages = sqliteTable(
  "course_chat_messages",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => courseChatSessions.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // user | assistant
    content: text("content").notNull(),
    citationsJson: text("citations_json").default("[]").notNull(),
    followupsJson: text("followups_json").default("[]").notNull(),
    partsJson: text("parts_json").default("[]").notNull(),
    metaJson: text("meta_json").default("{}").notNull(),
    attachmentsJson: text("attachments_json").default("[]").notNull(),
    imageDataUrl: text("image_data_url"),
    parentMessageId: text("parent_message_id"),
    branchIndex: integer("branch_index").default(0).notNull(),
    isActiveBranch: integer("is_active_branch").default(1).notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("idx_course_chat_messages_session").on(table.sessionId, table.createdAt),
  ]
);

export const courseStudioItems = sqliteTable(
  "course_studio_items",
  {
    id: text("id").primaryKey(),
    courseId: text("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // note | study_guide | briefing | faq | comparison | mindmap | audio
    title: text("title").notNull(),
    contentMarkdown: text("content_markdown").default("").notNull(),
    payloadJson: text("payload_json").default("{}").notNull(),
    sourceDocIdsJson: text("source_doc_ids_json").default("[]").notNull(),
    citationsJson: text("citations_json").default("[]").notNull(),
    audioFilePath: text("audio_file_path"),
    audioMimeType: text("audio_mime_type"),
    isPinned: integer("is_pinned").default(0).notNull(),
    exportedNoteId: text("exported_note_id"),
    convertedDocumentId: text("converted_document_id"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("idx_course_studio_course").on(table.courseId, table.updatedAt),
    index("idx_course_studio_kind").on(table.courseId, table.kind),
  ]
);
