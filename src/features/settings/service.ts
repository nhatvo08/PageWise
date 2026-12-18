import { desc, eq } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId } from "@/lib/utils";
import { encryptSecret, maskApiKey } from "@/lib/crypto";
import {
  clampTemperature,
  normalizeProviderBaseUrl,
  parseProviderOptionsJson,
  serializeProviderOptions,
  type AiProviderOptions,
  type ProviderType,
} from "@/lib/ai/provider-factory";
import {
  resolveModelCapabilities,
  type ModelCapabilities,
} from "@/lib/ai/model-capabilities";
import { requiresApiKeyReentry } from "@/lib/ai/provider-endpoint-security";
import { ApiError } from "@/shared/api/route-handler";
import type {
  CloneProviderInput,
  CreateProviderInput,
  UpdateProviderInput,
} from "./schemas";

export interface SerializedProviderRow {
  id: string;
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
  capabilities: ModelCapabilities;
  createdAt: number;
  updatedAt: number;
}

function serializeProviderRow(
  r: typeof schema.aiProviders.$inferSelect
): SerializedProviderRow {
  const providerType = r.providerType as ProviderType;
  const options = parseProviderOptionsJson(r.optionsJson);
  return {
    id: r.id,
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

export function createProvider(parsed: CreateProviderInput): { id: string } {
  const db = getDb();
  const sqlite = getSqlite();
  const now = Date.now();

  const cleanEmbeddingModel =
    parsed.providerType === "anthropic" ? "" : parsed.embeddingModel.trim();
  const shouldBeDefaultEmbedding =
    parsed.isDefaultEmbedding &&
    parsed.providerType !== "anthropic" &&
    Boolean(cleanEmbeddingModel);

  const id = createId("prov");
  const cleanApiKey = parsed.apiKey.trim();
  const apiKeyEncrypted = cleanApiKey ? encryptSecret(cleanApiKey) : "";
  const apiKeyMasked = cleanApiKey ? maskApiKey(cleanApiKey) : "";
  const optionsJson = serializeProviderOptions(parsed.options);

  const runTx = sqlite.transaction(() => {
    const existingCount = db
      .select({ id: schema.aiProviders.id })
      .from(schema.aiProviders)
      .all().length;
    const shouldBeDefaultChat = parsed.isDefaultChat || existingCount === 0;
    const shouldBeDefaultFast = parsed.isDefaultFast;
    const shouldBeDefaultVision = parsed.isDefaultVision;

    if (shouldBeDefaultChat) {
      db.update(schema.aiProviders)
        .set({ isDefaultChat: 0 })
        .where(eq(schema.aiProviders.isDefaultChat, 1))
        .run();
    }
    if (shouldBeDefaultFast) {
      db.update(schema.aiProviders)
        .set({ isDefaultFast: 0 })
        .where(eq(schema.aiProviders.isDefaultFast, 1))
        .run();
    }
    if (shouldBeDefaultEmbedding) {
      db.update(schema.aiProviders)
        .set({ isDefaultEmbedding: 0 })
        .where(eq(schema.aiProviders.isDefaultEmbedding, 1))
        .run();
    }
    if (shouldBeDefaultVision) {
      db.update(schema.aiProviders)
        .set({ isDefaultVision: 0 })
        .where(eq(schema.aiProviders.isDefaultVision, 1))
        .run();
    }

    db.insert(schema.aiProviders)
      .values({
        id,
        name: parsed.name,
        providerType: parsed.providerType,
        baseUrl: normalizeProviderBaseUrl(parsed.baseUrl),
        apiKeyEncrypted,
        apiKeyMasked,
        model: parsed.model,
        embeddingModel: cleanEmbeddingModel,
        temperature: clampTemperature(parsed.providerType, parsed.temperature),
        maxTokens: parsed.maxTokens,
        isDefaultChat: shouldBeDefaultChat ? 1 : 0,
        isDefaultFast: shouldBeDefaultFast ? 1 : 0,
        isDefaultEmbedding: shouldBeDefaultEmbedding ? 1 : 0,
        isDefaultVision: shouldBeDefaultVision ? 1 : 0,
        optionsJson,
        createdAt: now,
        updatedAt: now,
      })
      .run();
  });

  runTx();
  return { id };
}

export function updateProvider(
  id: string,
  parsed: UpdateProviderInput
): { ok: true } {
  const db = getDb();
  const sqlite = getSqlite();

  const existing = db
    .select()
    .from(schema.aiProviders)
    .where(eq(schema.aiProviders.id, id))
    .get();
  if (!existing) {
    throw new ApiError(404, "Provider not found");
  }

  const nextProviderType = (parsed.providerType ??
    existing.providerType) as ProviderType;
  const nextBaseUrl =
    parsed.baseUrl !== undefined
      ? normalizeProviderBaseUrl(parsed.baseUrl)
      : existing.baseUrl;
  const hasStoredKey = Boolean(existing.apiKeyEncrypted);
  const hasNewKey = Boolean(parsed.apiKey && parsed.apiKey.trim().length > 0);

  if (
    requiresApiKeyReentry({
      savedProviderType: existing.providerType as ProviderType,
      savedBaseUrl: existing.baseUrl,
      nextProviderType,
      nextBaseUrl,
      hasStoredKey,
      hasNewKey,
      clearApiKey: parsed.clearApiKey,
    })
  ) {
    throw new ApiError(
      400,
      "Changing the provider type or base URL requires re-entering the API key. The stored key is never reused for a different endpoint."
    );
  }

  const nextEmbeddingModel =
    nextProviderType === "anthropic"
      ? ""
      : (parsed.embeddingModel ?? existing.embeddingModel).trim();

  const canBeDefaultEmbedding =
    nextProviderType !== "anthropic" && Boolean(nextEmbeddingModel);
  const lostEmbeddingDefault =
    existing.isDefaultEmbedding === 1 && !canBeDefaultEmbedding;
  const nextIsDefaultEmbedding =
    parsed.isDefaultEmbedding !== undefined
      ? parsed.isDefaultEmbedding && canBeDefaultEmbedding
      : existing.isDefaultEmbedding === 1 && canBeDefaultEmbedding;

  const updateValues: Partial<typeof schema.aiProviders.$inferInsert> = {
    updatedAt: Date.now(),
  };

  if (parsed.name !== undefined) updateValues.name = parsed.name;
  if (parsed.providerType !== undefined) {
    updateValues.providerType = parsed.providerType;
  }
  if (parsed.baseUrl !== undefined) updateValues.baseUrl = nextBaseUrl;
  if (parsed.model !== undefined) updateValues.model = parsed.model;
  if (parsed.embeddingModel !== undefined || nextProviderType === "anthropic") {
    updateValues.embeddingModel = nextEmbeddingModel;
  }
  if (parsed.temperature !== undefined || parsed.providerType !== undefined) {
    updateValues.temperature = clampTemperature(
      nextProviderType,
      parsed.temperature ?? existing.temperature
    );
  }
  if (parsed.maxTokens !== undefined) updateValues.maxTokens = parsed.maxTokens;
  if (parsed.isDefaultChat !== undefined) {
    updateValues.isDefaultChat = parsed.isDefaultChat ? 1 : 0;
  }
  if (parsed.isDefaultFast !== undefined) {
    updateValues.isDefaultFast = parsed.isDefaultFast ? 1 : 0;
  }
  if (parsed.isDefaultVision !== undefined) {
    updateValues.isDefaultVision = parsed.isDefaultVision ? 1 : 0;
  }
  updateValues.isDefaultEmbedding = nextIsDefaultEmbedding ? 1 : 0;

  if (parsed.options !== undefined) {
    const merged = {
      ...parseProviderOptionsJson(existing.optionsJson),
      ...parsed.options,
    };
    updateValues.optionsJson = serializeProviderOptions(merged);
  }

  if (parsed.clearApiKey) {
    updateValues.apiKeyEncrypted = "";
    updateValues.apiKeyMasked = "";
  } else if (parsed.apiKey && parsed.apiKey.trim().length > 0) {
    updateValues.apiKeyEncrypted = encryptSecret(parsed.apiKey.trim());
    updateValues.apiKeyMasked = maskApiKey(parsed.apiKey.trim());
  }

  const runTx = sqlite.transaction(() => {
    if (parsed.isDefaultChat) {
      db.update(schema.aiProviders)
        .set({ isDefaultChat: 0 })
        .where(eq(schema.aiProviders.isDefaultChat, 1))
        .run();
    }
    if (parsed.isDefaultFast) {
      db.update(schema.aiProviders)
        .set({ isDefaultFast: 0 })
        .where(eq(schema.aiProviders.isDefaultFast, 1))
        .run();
    }
    if (parsed.isDefaultVision) {
      db.update(schema.aiProviders)
        .set({ isDefaultVision: 0 })
        .where(eq(schema.aiProviders.isDefaultVision, 1))
        .run();
    }
    if (nextIsDefaultEmbedding) {
      db.update(schema.aiProviders)
        .set({ isDefaultEmbedding: 0 })
        .where(eq(schema.aiProviders.isDefaultEmbedding, 1))
        .run();
    }

    db.update(schema.aiProviders)
      .set(updateValues)
      .where(eq(schema.aiProviders.id, id))
      .run();

    if (lostEmbeddingDefault) {
      const replacement = db
        .select()
        .from(schema.aiProviders)
        .orderBy(desc(schema.aiProviders.updatedAt))
        .all()
        .find(
          (candidate) =>
            candidate.id !== id &&
            candidate.providerType !== "anthropic" &&
            candidate.embeddingModel.trim().length > 0
        );
      if (replacement) {
        db.update(schema.aiProviders)
          .set({ isDefaultEmbedding: 1 })
          .where(eq(schema.aiProviders.id, replacement.id))
          .run();
      }
    }
  });

  runTx();
  return { ok: true };
}

export function deleteProvider(id: string): { ok: true } {
  const db = getDb();
  const sqlite = getSqlite();

  const existing = db
    .select()
    .from(schema.aiProviders)
    .where(eq(schema.aiProviders.id, id))
    .get();
  if (!existing) {
    throw new ApiError(404, "Provider not found");
  }

  const runTx = sqlite.transaction(() => {
    db.delete(schema.aiProviders).where(eq(schema.aiProviders.id, id)).run();

    if (existing.isDefaultChat === 1) {
      const replacement = db
        .select({ id: schema.aiProviders.id })
        .from(schema.aiProviders)
        .orderBy(desc(schema.aiProviders.updatedAt))
        .get();
      if (replacement) {
        db.update(schema.aiProviders)
          .set({ isDefaultChat: 1 })
          .where(eq(schema.aiProviders.id, replacement.id))
          .run();
      }
    }

    if (existing.isDefaultEmbedding === 1) {
      const replacement = db
        .select()
        .from(schema.aiProviders)
        .orderBy(desc(schema.aiProviders.updatedAt))
        .all()
        .find(
          (candidate) =>
            candidate.providerType !== "anthropic" &&
            candidate.embeddingModel.trim().length > 0
        );
      if (replacement) {
        db.update(schema.aiProviders)
          .set({ isDefaultEmbedding: 1 })
          .where(eq(schema.aiProviders.id, replacement.id))
          .run();
      }
    }
  });

  runTx();
  return { ok: true };
}

/**
 * Duplicates a saved provider for the exact same endpoint (preserving the encrypted
 * API key securely without ever exposing or redirecting it to another host).
 */
export function cloneProvider(
  sourceId: string,
  overrides?: CloneProviderInput
): { id: string; provider: SerializedProviderRow } {
  const db = getDb();
  const existing = db
    .select()
    .from(schema.aiProviders)
    .where(eq(schema.aiProviders.id, sourceId))
    .get();
  if (!existing) {
    throw new ApiError(404, "Provider not found");
  }

  const id = createId("prov");
  const now = Date.now();
  const nextName = (overrides?.name?.trim() || `${existing.name} (Copy)`).slice(
    0,
    100
  );
  const nextModel = overrides?.model?.trim() || existing.model;

  const inserted: typeof schema.aiProviders.$inferInsert = {
    id,
    name: nextName,
    providerType: existing.providerType,
    baseUrl: existing.baseUrl,
    apiKeyEncrypted: existing.apiKeyEncrypted,
    apiKeyMasked: existing.apiKeyMasked,
    model: nextModel,
    embeddingModel: existing.embeddingModel,
    temperature: existing.temperature,
    maxTokens: existing.maxTokens,
    isDefaultChat: 0,
    isDefaultFast: 0,
    isDefaultEmbedding: 0,
    isDefaultVision: 0,
    optionsJson: existing.optionsJson,
    createdAt: now,
    updatedAt: now,
  };

  db.insert(schema.aiProviders).values(inserted).run();

  const row = db
    .select()
    .from(schema.aiProviders)
    .where(eq(schema.aiProviders.id, id))
    .get()!;

  return { id, provider: serializeProviderRow(row) };
}
