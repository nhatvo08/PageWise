import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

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
