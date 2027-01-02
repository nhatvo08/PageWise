import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";
import { chatProjects, chatAssistants, chatSessions } from "./chat";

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

export const sandboxWorkspaces = sqliteTable(
  "sandbox_workspaces",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => chatSessions.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").default("").notNull(),
    pythonExecutable: text("python_executable").default("").notNull(),
    venvPath: text("venv_path").default("").notNull(),
    activeFile: text("active_file").default("").notNull(),
    openTabsJson: text("open_tabs_json").default("[]").notNull(),
    breakpointsJson: text("breakpoints_json").default("{}").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    index("idx_sandbox_workspaces_updated").on(table.updatedAt),
    index("idx_sandbox_workspaces_session").on(table.sessionId),
  ]
);
