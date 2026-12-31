import {
  sqliteTable,
  text,
  integer,
  real,
  uniqueIndex,
  index,
} from "drizzle-orm/sqlite-core";

export const aiProviders = sqliteTable("ai_providers", {
  id: text("id").primaryKey(),
  providerKey: text("provider_key").default("").notNull(),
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
  isDefaultVision: integer("is_default_vision").default(0).notNull(),
  optionsJson: text("options_json").default("{}").notNull(),
  modelsJson: text("models_json").default("[]").notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const settingsProfiles = sqliteTable("settings_profiles", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").default("").notNull(),
  icon: text("icon").default("sliders").notNull(),
  settingsJson: text("settings_json").default("{}").notNull(),
  isBuiltin: integer("is_builtin").default(0).notNull(),
  isActive: integer("is_active").default(0).notNull(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const settingsOverrides = sqliteTable(
  "settings_overrides",
  {
    id: text("id").primaryKey(),
    scope: text("scope").notNull(), // course | document
    scopeId: text("scope_id").notNull(),
    key: text("key").notNull(),
    value: text("value").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("settings_overrides_scope_key_idx").on(
      table.scope,
      table.scopeId,
      table.key
    ),
    index("settings_overrides_scope_id_idx").on(table.scope, table.scopeId),
  ]
);

export const aiRequestLogs = sqliteTable(
  "ai_request_logs",
  {
    id: text("id").primaryKey(),
    task: text("task").notNull(),
    providerId: text("provider_id").default("").notNull(),
    providerName: text("provider_name").default("").notNull(),
    model: text("model").default("").notNull(),
    status: text("status").notNull(), // ok | error | fallback | aborted
    latencyMs: integer("latency_ms").default(0).notNull(),
    inputTokens: integer("input_tokens").default(0).notNull(),
    outputTokens: integer("output_tokens").default(0).notNull(),
    estimatedCostUsd: real("estimated_cost_usd"),
    errorMessage: text("error_message").default("").notNull(),
    promptPreview: text("prompt_preview").default("").notNull(),
    responsePreview: text("response_preview").default("").notNull(),
    scope: text("scope").default("").notNull(),
    scopeId: text("scope_id").default("").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("ai_request_logs_created_at_idx").on(table.createdAt),
    index("ai_request_logs_task_idx").on(table.task),
  ]
);

export const settingsAuditLogs = sqliteTable(
  "settings_audit_logs",
  {
    id: text("id").primaryKey(),
    action: text("action").notNull(), // save | json_import | profile_apply | reset | override_set | override_delete | rollback | repair
    source: text("source").default("settings").notNull(),
    summary: text("summary").default("").notNull(),
    changedKeysJson: text("changed_keys_json").default("[]").notNull(),
    beforeJson: text("before_json").default("{}").notNull(),
    afterJson: text("after_json").default("{}").notNull(),
    scope: text("scope").default("global").notNull(),
    scopeId: text("scope_id").default("").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("settings_audit_logs_created_at_idx").on(table.createdAt),
    index("settings_audit_logs_action_idx").on(table.action),
  ]
);
