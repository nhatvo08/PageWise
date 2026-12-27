import { desc, eq } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId } from "@/lib/utils";
import { encryptSecret, maskApiKey } from "@/lib/crypto";
import {
  clampTemperature,
  normalizeProviderBaseUrl,
  serializeProviderOptions,
  type ProviderType,
} from "@/lib/ai/provider-factory";
import { requiresApiKeyReentry } from "@/lib/ai/provider-endpoint-security";
import { clearEndpointCompatHints } from "@/lib/ai/endpoint-compat-cache";
import { resetProviderHealth } from "@/lib/ai/provider-health";
import { optionsForEndpoint } from "@/lib/ai/provider-options";
import { makeUniqueProviderKey, slugifyProviderKey } from "@/lib/ai/provider-key";
import {
  getPrimaryChatModel,
  getPrimaryEmbeddingModel,
  parseProviderModelsJson,
  serializeProviderModels,
} from "@/lib/ai/provider-models";
import { ApiError } from "@/shared/api/route-handler";
import type { CloneProviderInput, CreateProviderInput, UpdateProviderInput } from "./schemas";
import {
  resolveModelsForCreate,
  resolveRequestedProviderKey,
  replacePrimaryChatModel,
  takenProviderIdentifiers,
} from "./provider-models";
import { type SerializedProviderRow, serializeProviderRow } from "./provider-serialization";
import {
  buildProviderUpdateValues,
  clearProviderDefaultFlags,
  promoteFallbackEmbeddingDefault,
  resolveUpdatedModels,
} from "./serviceHelpers";
export { type SerializedProviderRow, listProviders } from "./provider-serialization";

export function createProvider(parsed: CreateProviderInput): { id: string } {
  const db = getDb();
  const sqlite = getSqlite();
  const now = Date.now();

  const models = resolveModelsForCreate(parsed, parsed.providerType);
  const primaryChatModel = getPrimaryChatModel(models);
  if (!primaryChatModel) {
    throw new ApiError(400, "At least one chat model is required.");
  }
  const cleanEmbeddingModel =
    parsed.providerType === "anthropic"
      ? ""
      : getPrimaryEmbeddingModel(models, parsed.embeddingModel);
  const shouldBeDefaultEmbedding =
    parsed.isDefaultEmbedding &&
    parsed.providerType !== "anthropic" &&
    Boolean(cleanEmbeddingModel);

  const id = createId("prov");
  const providerKey = resolveRequestedProviderKey({
    requestedKey: parsed.providerKey,
    name: parsed.name,
  });
  const cleanApiKey = parsed.apiKey.trim();
  const apiKeyEncrypted = cleanApiKey ? encryptSecret(cleanApiKey) : "";
  const apiKeyMasked = cleanApiKey ? maskApiKey(cleanApiKey) : "";
  const optionsJson = serializeProviderOptions(optionsForEndpoint(parsed));

  const runTx = sqlite.transaction(() => {
    const existingCount = db
      .select({ id: schema.aiProviders.id })
      .from(schema.aiProviders)
      .all().length;
    const shouldBeDefaultChat = parsed.isDefaultChat || existingCount === 0;
    const shouldBeDefaultFast = parsed.isDefaultFast;
    const shouldBeDefaultVision = parsed.isDefaultVision;

    clearProviderDefaultFlags(db, {
      chat: shouldBeDefaultChat,
      fast: shouldBeDefaultFast,
      embedding: shouldBeDefaultEmbedding,
      vision: shouldBeDefaultVision,
    });

    db.insert(schema.aiProviders)
      .values({
        id,
        providerKey,
        name: parsed.name,
        providerType: parsed.providerType,
        baseUrl: normalizeProviderBaseUrl(parsed.baseUrl),
        apiKeyEncrypted,
        apiKeyMasked,
        model: primaryChatModel,
        embeddingModel: cleanEmbeddingModel,
        temperature: clampTemperature(parsed.providerType, parsed.temperature),
        maxTokens: parsed.maxTokens,
        isDefaultChat: shouldBeDefaultChat ? 1 : 0,
        isDefaultFast: shouldBeDefaultFast ? 1 : 0,
        isDefaultEmbedding: shouldBeDefaultEmbedding ? 1 : 0,
        isDefaultVision: shouldBeDefaultVision ? 1 : 0,
        optionsJson,
        modelsJson: serializeProviderModels(models),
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

  const { nextModels, primaryChatModel, nextEmbeddingModel } =
    resolveUpdatedModels(existing, parsed, nextProviderType);

  const canBeDefaultEmbedding =
    nextProviderType !== "anthropic" && Boolean(nextEmbeddingModel);
  const lostEmbeddingDefault =
    existing.isDefaultEmbedding === 1 && !canBeDefaultEmbedding;
  const nextIsDefaultEmbedding =
    parsed.isDefaultEmbedding !== undefined
      ? parsed.isDefaultEmbedding && canBeDefaultEmbedding
      : existing.isDefaultEmbedding === 1 && canBeDefaultEmbedding;

  const updateValues = buildProviderUpdateValues({
    id,
    existing,
    parsed,
    nextProviderType,
    nextBaseUrl,
    nextModels,
    primaryChatModel,
    nextEmbeddingModel,
    nextIsDefaultEmbedding,
  });

  const runTx = sqlite.transaction(() => {
    clearProviderDefaultFlags(db, {
      chat: Boolean(parsed.isDefaultChat),
      fast: Boolean(parsed.isDefaultFast),
      vision: Boolean(parsed.isDefaultVision),
      embedding: nextIsDefaultEmbedding,
    });

    db.update(schema.aiProviders)
      .set(updateValues)
      .where(eq(schema.aiProviders.id, id))
      .run();

    if (lostEmbeddingDefault) {
      promoteFallbackEmbeddingDefault(db, id);
    }
  });

  runTx();
  if (existing.baseUrl) clearEndpointCompatHints(existing.baseUrl);
  if (nextBaseUrl && nextBaseUrl !== existing.baseUrl) {
    clearEndpointCompatHints(nextBaseUrl);
  }
  resetProviderHealth(id);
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
      promoteFallbackEmbeddingDefault(db);
    }
  });

  runTx();
  if (existing.baseUrl) clearEndpointCompatHints(existing.baseUrl);
  resetProviderHealth(id);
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
  const sourceModels = parseProviderModelsJson(existing.modelsJson, {
    fallbackChatModel: existing.model,
    fallbackEmbeddingModel: existing.embeddingModel,
  });
  const nextModels = overrides?.model?.trim()
    ? replacePrimaryChatModel(sourceModels, overrides.model)
    : sourceModels;
  const nextModel = getPrimaryChatModel(nextModels, existing.model);
  const nextProviderKey = makeUniqueProviderKey(
    `${existing.providerKey || slugifyProviderKey(existing.name)}-copy`,
    takenProviderIdentifiers()
  );

  const inserted: typeof schema.aiProviders.$inferInsert = {
    id,
    providerKey: nextProviderKey,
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
    modelsJson: serializeProviderModels(nextModels),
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
