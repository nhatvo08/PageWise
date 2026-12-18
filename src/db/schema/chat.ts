import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";
import { documents } from "./documents";

export const chatProjects = sqliteTable(
  "chat_projects",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    description: text("description").default("").notNull(),
    icon: text("icon").default("folder").notNull(),
    color: text("color").default("").notNull(),
    systemPrompt: text("system_prompt").default("").notNull(),
    pinnedRefsJson: text("pinned_refs_json").default("[]").notNull(),
    defaultProviderId: text("default_provider_id"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [index("idx_chat_projects_updated").on(table.updatedAt)]
);

export const chatAssistants = sqliteTable(
  "chat_assistants",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    description: text("description").default("").notNull(),
    icon: text("icon").default("sparkles").notNull(),
    systemPrompt: text("system_prompt").default("").notNull(),
    defaultProviderId: text("default_provider_id"),
    defaultRuntimeJson: text("default_runtime_json").default("{}").notNull(),
    starterPromptsJson: text("starter_prompts_json").default("[]").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [index("idx_chat_assistants_updated").on(table.updatedAt)]
);

export const chatSessions = sqliteTable(
  "chat_sessions",
  {
    id: text("id").primaryKey(),
    documentId: text("document_id").references(() => documents.id, {
      onDelete: "cascade",
    }),
    kind: text("kind").default("document").notNull(), // document | standalone
    projectId: text("project_id").references(() => chatProjects.id, {
      onDelete: "set null",
    }),
    assistantId: text("assistant_id"),
    providerId: text("provider_id"),
    isPinned: integer("is_pinned").default(0).notNull(),
    title: text("title").notNull(),
    mode: text("mode").default("standard").notNull(), // general | standard | socratic | intuitive | exam
    customSystemPrompt: text("custom_system_prompt").default("").notNull(),
    settingsJson: text("settings_json").default("{}").notNull(),
    rollingSummary: text("rolling_summary").default("").notNull(),
    summaryThroughMessageId: text("summary_through_message_id"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("idx_chat_sessions_doc").on(table.documentId),
    index("idx_chat_sessions_kind_updated").on(table.kind, table.updatedAt),
    index("idx_chat_sessions_project").on(table.projectId),
  ]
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
    imageDataUrl: text("image_data_url"),
    citationsJson: text("citations_json").default("[]").notNull(),
    partsJson: text("parts_json").default("[]").notNull(),
    metaJson: text("meta_json").default("{}").notNull(),
    attachmentsJson: text("attachments_json").default("[]").notNull(),
    parentMessageId: text("parent_message_id"),
    branchIndex: integer("branch_index").default(0).notNull(),
    isActiveBranch: integer("is_active_branch").default(1).notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("idx_chat_messages_session").on(table.sessionId),
    index("idx_chat_messages_session_created").on(table.sessionId, table.createdAt),
    index("idx_chat_messages_parent").on(table.sessionId, table.parentMessageId),
  ]
);
