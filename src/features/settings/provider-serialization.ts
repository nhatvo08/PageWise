import { desc } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { parseProviderOptionsJson, type AiProviderOptions, type ProviderType } from "@/lib/ai/provider-factory";
import { resolveModelCapabilities, type ModelCapabilities } from "@/lib/ai/model-capabilities";
import { parseProviderModelsJson, type ProviderModelEntry } from "@/lib/ai/provider-models";

export interface SerializedProviderRow {
  id: string;
  providerKey: string;
  name: string;
  providerType: ProviderType;
  baseUrl: string;
  apiKeyMasked: string;
  hasApiKey: boolean;
  model: string;
  embeddingModel: string;
  temperature: number;
  maxTokens: number;
  isDefaultChat: boolean;
  isDefaultFast: boolean;
  isDefaultEmbedding: boolean;
  isDefaultVision: boolean;
  options: AiProviderOptions;
  models: ProviderModelEntry[];
  capabilities: ModelCapabilities;
  createdAt: number;
  updatedAt: number;
}

export function serializeProviderRow(
  r: typeof schema.aiProviders.$inferSelect
): SerializedProviderRow {
  const providerType = r.providerType as ProviderType;
  const options = parseProviderOptionsJson(r.optionsJson);
  const models = parseProviderModelsJson(r.modelsJson, {
    fallbackChatModel: r.model,
    fallbackEmbeddingModel: r.embeddingModel,
  });
  return {
    id: r.id,
    providerKey: r.providerKey || r.id,
    name: r.name,
    providerType,
    baseUrl: r.baseUrl,
    apiKeyMasked: r.apiKeyMasked,
    hasApiKey: Boolean(r.apiKeyEncrypted),
    model: r.model,
    embeddingModel: r.embeddingModel,
    temperature: r.temperature,
    maxTokens: r.maxTokens,
    isDefaultChat: r.isDefaultChat === 1,
    isDefaultFast: r.isDefaultFast === 1,
    isDefaultEmbedding: r.isDefaultEmbedding === 1,
    isDefaultVision: r.isDefaultVision === 1,
    options,
    models,
    capabilities: resolveModelCapabilities({
      providerType,
      model: r.model,
      baseUrl: r.baseUrl,
      options,
    }),
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

export function listProviders(): SerializedProviderRow[] {
  const db = getDb();
  const rows = db
    .select()
    .from(schema.aiProviders)
    .orderBy(
      desc(schema.aiProviders.isDefaultChat),
      desc(schema.aiProviders.updatedAt)
    )
    .all();
  return rows.map(serializeProviderRow);
}
