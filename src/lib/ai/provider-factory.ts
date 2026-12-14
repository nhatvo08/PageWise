import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { createOpenAI } from "@ai-sdk/openai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createAnthropic } from "@ai-sdk/anthropic";
import type { LanguageModel, EmbeddingModel } from "ai";
import { eq, desc } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { decryptSecret } from "@/lib/crypto";

export type ProviderType =
  | "openai-compatible"
  | "openai"
  | "google"
  | "anthropic";

export interface ResolvedProviderConfig {
  id: string;
  name: string;
  providerType: ProviderType;
  baseUrl: string;
  apiKey: string;
  model: string;
  embeddingModel: string;
  temperature: number;
  maxTokens: number;
}

export function createLanguageModelFromConfig(
  cfg: ResolvedProviderConfig
): LanguageModel {
  const { providerType, baseUrl, apiKey, model, name } = cfg;

  switch (providerType) {
    case "google": {
      const google = createGoogleGenerativeAI({
        apiKey: apiKey || undefined,
        baseURL: baseUrl || undefined,
      });
      return google(model);
    }
    case "anthropic": {
      const anthropic = createAnthropic({
        apiKey: apiKey || undefined,
        baseURL: baseUrl || undefined,
      });
      return anthropic(model);
    }
    case "openai": {
      const openai = createOpenAI({
        apiKey: apiKey || undefined,
        baseURL: baseUrl || undefined,
      });
      return openai(model);
    }
    case "openai-compatible":
    default: {
      const cleanBaseUrl = (baseUrl || "https://api.openai.com/v1").replace(
        /\/+$/,
        ""
      );
      const compat = createOpenAICompatible({
        name: name.toLowerCase().replace(/[^a-z0-9_-]/g, "_") || "custom",
        baseURL: cleanBaseUrl,
        apiKey: apiKey || "not-required",
      });
      return compat.chatModel(model);
    }
  }
}

export function createEmbeddingModelFromConfig(
  cfg: ResolvedProviderConfig
): EmbeddingModel | null {
  if (!cfg.embeddingModel) return null;
  const { providerType, baseUrl, apiKey, embeddingModel, name } = cfg;

  switch (providerType) {
    case "google": {
      const google = createGoogleGenerativeAI({
        apiKey: apiKey || undefined,
        baseURL: baseUrl || undefined,
      });
      return google.embeddingModel(embeddingModel);
    }
    case "openai": {
      const openai = createOpenAI({
        apiKey: apiKey || undefined,
        baseURL: baseUrl || undefined,
      });
      return openai.embeddingModel(embeddingModel);
    }
    case "openai-compatible": {
      const cleanBaseUrl = (baseUrl || "https://api.openai.com/v1").replace(
        /\/+$/,
        ""
      );
      const compat = createOpenAICompatible({
        name: name.toLowerCase().replace(/[^a-z0-9_-]/g, "_") || "custom",
        baseURL: cleanBaseUrl,
        apiKey: apiKey || "not-required",
      });
      return compat.embeddingModel(embeddingModel);
    }
    case "anthropic":
    default:
      return null;
  }
}

function rowToConfig(
  row: typeof schema.aiProviders.$inferSelect
): ResolvedProviderConfig {
  return {
    id: row.id,
    name: row.name,
    providerType: row.providerType as ProviderType,
    baseUrl: row.baseUrl,
    apiKey: row.apiKeyEncrypted ? decryptSecret(row.apiKeyEncrypted) : "",
    model: row.model,
    embeddingModel: row.embeddingModel,
    temperature: row.temperature,
    maxTokens: row.maxTokens,
  };
}

export function getActiveChatProvider(
  providerId?: string | null
): ResolvedProviderConfig | null {
  const db = getDb();

  if (providerId) {
    const specific = db
      .select()
      .from(schema.aiProviders)
      .where(eq(schema.aiProviders.id, providerId))
      .get();
    if (specific) return rowToConfig(specific);
  }

  const def = db
    .select()
    .from(schema.aiProviders)
    .where(eq(schema.aiProviders.isDefaultChat, 1))
    .get();
  if (def) return rowToConfig(def);

  const first = db
    .select()
    .from(schema.aiProviders)
    .orderBy(desc(schema.aiProviders.updatedAt))
    .get();
  if (first) return rowToConfig(first);

  return null;
}

export function getActiveFastProvider(
  fallbackProviderId?: string | null
): ResolvedProviderConfig | null {
  const db = getDb();
  const fast = db
    .select()
    .from(schema.aiProviders)
    .where(eq(schema.aiProviders.isDefaultFast, 1))
    .get();
  if (fast) return rowToConfig(fast);
  return getActiveChatProvider(fallbackProviderId);
}

export function getActiveEmbeddingProvider(): ResolvedProviderConfig | null {
  const db = getDb();
  const def = db
    .select()
    .from(schema.aiProviders)
    .where(eq(schema.aiProviders.isDefaultEmbedding, 1))
    .get();
  if (!def || !def.embeddingModel) return null;
  return rowToConfig(def);
}
