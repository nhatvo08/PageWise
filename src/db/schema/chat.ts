import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";
import { documents } from "./documents";
import { courseChatSessions } from "./courses";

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

export const chatWorkspaceFiles = sqliteTable(
  "chat_workspace_files",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").references(() => chatSessions.id, {
      onDelete: "cascade",
    }),
    courseSessionId: text("course_session_id").references(
      () => courseChatSessions.id,
      { onDelete: "cascade" }
    ),
    projectId: text("project_id").references(() => chatProjects.id, {
      onDelete: "cascade",
    }),
    relativePath: text("relative_path").notNull(),
    originalName: text("original_name").notNull(),
    storedFileName: text("stored_file_name").notNull(),
    mediaType: text("media_type").notNull(),
    kind: text("kind").notNull(), // image | pdf | audio | spreadsheet | presentation | ebook | document | code | data
    size: integer("size").default(0).notNull(),
    metadataJson: text("metadata_json").default("{}").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("idx_chat_workspace_files_session").on(table.sessionId),
    index("idx_chat_workspace_files_course_session").on(table.courseSessionId),
    index("idx_chat_workspace_files_project").on(table.projectId),
    index("idx_chat_workspace_files_session_path").on(
      table.sessionId,
      table.relativePath
    ),
    index("idx_chat_workspace_files_course_path").on(
      table.courseSessionId,
      table.relativePath
    ),
    index("idx_chat_workspace_files_project_path").on(
      table.projectId,
      table.relativePath
    ),
  ]
);

export const chatSkills = sqliteTable(
  "chat_skills",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    description: text("description").default("").notNull(),
    icon: text("icon").default("sparkles").notNull(),
    category: text("category").default("general").notNull(),
    instructionsMarkdown: text("instructions_markdown").default("").notNull(),
    referencesJson: text("references_json").default("[]").notNull(),
    triggersJson: text("triggers_json").default("{}").notNull(),
    boundToolIdsJson: text("bound_tool_ids_json").default("[]").notNull(),
    assistantId: text("assistant_id").references(() => chatAssistants.id, { onDelete: "cascade" }),
    toolPresetsJson: text("tool_presets_json").default("{}").notNull(),
    isBuiltIn: integer("is_built_in").default(0).notNull(),
    isCustomized: integer("is_customized").default(0).notNull(),
    enabled: integer("enabled").default(1).notNull(),
    scope: text("scope").default("global").notNull(), // global | project
    projectId: text("project_id").references(() => chatProjects.id, {
      onDelete: "cascade",
    }),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("idx_chat_skills_slug").on(table.slug),
    index("idx_chat_skills_scope_project").on(table.scope, table.projectId),
  ]
);

export const chatMcpServers = sqliteTable(
  "chat_mcp_servers",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    transport: text("transport").default("http").notNull(), // http | sse | stdio
    url: text("url").default("").notNull(),
    headersEncrypted: text("headers_encrypted").default("").notNull(),
    command: text("command").default("").notNull(),
    argsJson: text("args_json").default("[]").notNull(),
    envEncrypted: text("env_encrypted").default("").notNull(),
    enabled: integer("enabled").default(1).notNull(),
    allowedToolsJson: text("allowed_tools_json").default("[]").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("idx_chat_mcp_servers_slug").on(table.slug),
    index("idx_chat_mcp_servers_enabled").on(table.enabled),
  ]
);

export const chatRunCheckpoints = sqliteTable(
  "chat_run_checkpoints",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull(),
    surface: text("surface").default("reader").notNull(), // reader | standalone | course
    assistantMessageId: text("assistant_message_id").notNull(),
    status: text("status").default("running").notNull(), // running | paused_for_approval | completed | failed | aborted
    stepIndex: integer("step_index").default(0).notNull(),
    pendingApprovalJson: text("pending_approval_json").default("null").notNull(),
    checkpointPayloadJson: text("checkpoint_payload_json").default("{}").notNull(),
    contextBudgetJson: text("context_budget_json").default("{}").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("idx_chat_run_checkpoints_session").on(table.sessionId, table.updatedAt),
    index("idx_chat_run_checkpoints_status").on(table.status),
  ]
);

export const chatPlugins = sqliteTable("chat_plugins", {
  schemaVersion: integer("schema_version").default(1).notNull(),
  scope: text("scope").default("global").notNull(),
  projectId: text("project_id").references(() => chatProjects.id, { onDelete: "cascade" }),
  assistantId: text("assistant_id").references(() => chatAssistants.id, { onDelete: "cascade" }),
  source: text("source").default("db").notNull(),
  sourcePath: text("source_path"),
  id: text("id").primaryKey(),
  manifestJson: text("manifest_json").notNull(),
  enabled: integer("enabled").default(0).notNull(),
  updatedAt: integer("updated_at").notNull(),
});

function scopedColumns() {
  return {
    id: text("id").primaryKey(),
    description: text("description").default("").notNull(),
    scope: text("scope").default("global").notNull(),
    projectId: text("project_id").references(() => chatProjects.id, { onDelete: "cascade" }),
    assistantId: text("assistant_id").references(() => chatAssistants.id, { onDelete: "cascade" }),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  };
}

function extensionColumns() {
  return {
    ...scopedColumns(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    pluginId: text("plugin_id").references(() => chatPlugins.id, { onDelete: "cascade" }),
    enabled: integer("enabled").default(0).notNull(),
  };
}

export const chatCustomTools = sqliteTable("chat_custom_tools", {
  ...extensionColumns(),
  kind: text("kind").notNull(),
  inputSchemaJson: text("input_schema_json").notNull(),
  configJson: text("config_json").notNull(),
  securityTier: text("security_tier").notNull(),
  confirmOnExecute: integer("confirm_on_execute").default(1).notNull(),
});

export const chatCustomCommands = sqliteTable("chat_custom_commands", {
  ...extensionColumns(),
  argsSchemaJson: text("args_schema_json").notNull(),
  mode: text("mode").notNull(),
  promptTemplate: text("prompt_template").notNull(),
  stepsJson: text("steps_json").notNull(),
  skillSlug: text("skill_slug"),
  runtimeOverridesJson: text("runtime_overrides_json").notNull(),
  surfacesJson: text("surfaces_json").notNull(),
});

export const chatHooks = sqliteTable("chat_hooks", {
  ...extensionColumns(),
  event: text("event").notNull(),
  matcherJson: text("matcher_json").notNull(),
  actionKind: text("action_kind").notNull(),
  configJson: text("config_json").notNull(),
  priority: integer("priority").default(0).notNull(),
});

export const chatExtensionSecrets = sqliteTable("chat_extension_secrets", {
  ...scopedColumns(),
  key: text("key").notNull(),
  valueEncrypted: text("value_encrypted").notNull(),
  allowedDomainsJson: text("allowed_domains_json").notNull(),
});

export const chatArtifactRevisions = sqliteTable(
  "chat_artifact_revisions",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => chatSessions.id, { onDelete: "cascade" }),
    artifactKey: text("artifact_key").notNull(),
    version: integer("version").default(1).notNull(),
    source: text("source").default("user").notNull(), // ai | user
    kind: text("kind").notNull(), // html | react | svg | mermaid | markdown | csv | json | yaml | xml | xlsx | docx | pptx | pdf | ics | zip | code
    codeLang: text("code_lang").default("text").notNull(),
    title: text("title").notNull(),
    content: text("content").notNull(),
    metadataJson: text("metadata_json").default("{}").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("idx_chat_artifact_revisions_session").on(
      table.sessionId,
      table.createdAt
    ),
    index("idx_chat_artifact_revisions_key").on(
      table.sessionId,
      table.artifactKey,
      table.version
    ),
  ]
);

export const chatScheduledWorkflows = sqliteTable(
  "chat_scheduled_workflows",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    kind: text("kind").default("daily_briefing").notNull(), // daily_briefing | weekly_review | custom_workflow
    workflowSlug: text("workflow_slug").default("").notNull(),
    customPrompt: text("custom_prompt").default("").notNull(),
    scheduleExpr: text("schedule_expr").default("daily@08:00").notNull(), // daily@HH:MM | weekly@mon:HH:MM | interval@Nh
    timezone: text("timezone").default("local").notNull(),
    locale: text("locale").default("vi").notNull(),
    targetProjectId: text("target_project_id").references(() => chatProjects.id, {
      onDelete: "set null",
    }),
    providerId: text("provider_id"),
    enabled: integer("enabled").default(1).notNull(),
    lastRunAt: integer("last_run_at"),
    nextRunAt: integer("next_run_at").notNull(),
    lastStatus: text("last_status").default("idle").notNull(), // idle | ok | error
    lastSessionId: text("last_session_id"),
    lastError: text("last_error").default("").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("idx_chat_scheduled_workflows_due").on(table.enabled, table.nextRunAt),
  ]
);

export const chatSandboxSnapshots = sqliteTable(
  "chat_sandbox_snapshots",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull(),
    projectId: text("project_id"),
    label: text("label").default("").notNull(),
    source: text("source").default("auto").notNull(), // auto | user | ai
    filesJson: text("files_json").default("[]").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("idx_chat_sandbox_snapshots_session").on(table.sessionId, table.createdAt),
  ]
);

export const chatSandboxRuns = sqliteTable(
  "chat_sandbox_runs",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull(),
    runtime: text("runtime").notNull(), // pyodide | browser_js | server_js | sql | web_preview | local_command
    trigger: text("trigger").default("user").notNull(), // user | ai
    entryFile: text("entry_file").default("").notNull(),
    code: text("code").default("").notNull(),
    outcome: text("outcome").default("ok").notNull(), // ok | error | timeout
    stdout: text("stdout").default("").notNull(),
    stderr: text("stderr").default("").notNull(),
    durationMs: integer("duration_ms").default(0).notNull(),
    artifactsJson: text("artifacts_json").default("{}").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("idx_chat_sandbox_runs_session").on(table.sessionId, table.createdAt),
  ]
);

export const chatSandboxNotebooks = sqliteTable(
  "chat_sandbox_notebooks",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id").notNull(),
    cellsJson: text("cells_json").default("[]").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("idx_chat_sandbox_notebooks_session").on(table.sessionId),
  ]
);
