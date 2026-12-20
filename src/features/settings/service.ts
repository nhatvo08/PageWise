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
import { optionsForEndpoint } from "@/lib/ai/provider-options";
import {
  isValidProviderKey,
  makeUniqueProviderKey,
  slugifyProviderKey,
} from "@/lib/ai/provider-key";
import {
  getPrimaryChatModel,
  getPrimaryEmbeddingModel,
  normalizeProviderModels,
  parseProviderModelsJson,
  serializeProviderModels,
  setProviderModelRole,
  type ProviderModelEntry,
} from "@/lib/ai/provider-models";
import { ApiError } from "@/shared/api/route-handler";
import type {
  CloneProviderInput,
  CreateProviderInput,
  UpdateProviderInput,
} from "./schemas";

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

function serializeProviderRow(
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

function takenProviderIdentifiers(excludeId?: string): string[] {
  const rows = getDb()
    .select({
      id: schema.aiProviders.id,
      providerKey: schema.aiProviders.providerKey,
    })
    .from(schema.aiProviders)
    .all();
  const keys: string[] = [];
  for (const row of rows) {
    if (row.id === excludeId) continue;
    keys.push(row.id);
    if (row.providerKey) keys.push(row.providerKey);
  }
  return keys;
}

function resolveRequestedProviderKey(params: {
  requestedKey?: string;
  name: string;
  excludeId?: string;
  existingKey?: string;
}): string {
  const requested = (params.requestedKey || "").trim().toLowerCase();
  if (!requested) {
    if (params.existingKey) return params.existingKey;
    return makeUniqueProviderKey(
      slugifyProviderKey(params.name),
      takenProviderIdentifiers(params.excludeId)
    );
  }
  if (!isValidProviderKey(requested)) {
    throw new ApiError(
      400,
      "Provider ID must start with a lowercase letter and contain only lowercase letters, numbers, '-' or '_'."
    );
  }
  if (takenProviderIdentifiers(params.excludeId).includes(requested)) {
    throw new ApiError(409, `Provider ID "${requested}" is already in use.`);
  }
  return requested;
}

function modelsForProviderType(
  models: ProviderModelEntry[],
  providerType: ProviderType
): ProviderModelEntry[] {
  if (providerType !== "anthropic") return models;
  return normalizeProviderModels(
    models.filter((model) => model.kind !== "embedding")
  );
}

function resolveModelsForCreate(
  parsed: CreateProviderInput,
  providerType: ProviderType
): ProviderModelEntry[] {
  const raw =
    parsed.models && parsed.models.length > 0 ? parsed.models : [];
  const models = normalizeProviderModels(raw, {
    fallbackChatModel: parsed.model,
    fallbackEmbeddingModel: parsed.embeddingModel,
  });
  return modelsForProviderType(models, providerType);
}

function replacePrimaryChatModel(
  models: ProviderModelEntry[],
  nextModelId: string
): ProviderModelEntry[] {
  const cleanId = nextModelId.trim();
  if (!cleanId) return models;
  if (models.some((model) => model.kind === "chat" && model.id === cleanId)) {
    return setProviderModelRole(models, "chat", cleanId);
  }
  const primaryIndex = models.findIndex(
    (model) => model.kind === "chat" && model.roles.includes("chat")
  );
  if (primaryIndex >= 0) {
    const replaced = models.map((model, index) =>
      index === primaryIndex ? { ...model, id: cleanId } : model
    );
    return normalizeProviderModels(replaced);
  }
  return normalizeProviderModels([
    ...models,
    { id: cleanId, kind: "chat", roles: ["chat"] },
  ]);
}

function replacePrimaryEmbeddingModel(
  models: ProviderModelEntry[],
  nextEmbeddingModel: string
): ProviderModelEntry[] {
  const cleanId = nextEmbeddingModel.trim();
  if (!cleanId) {
    return normalizeProviderModels(
      models.filter((model) => model.kind !== "embedding")
    );
  }
  if (
    models.some(
      (model) => model.kind === "embedding" && model.id === cleanId
    )
  ) {
    return setProviderModelRole(models, "embedding", cleanId);
  }
  const primaryIndex = models.findIndex(
    (model) => model.kind === "embedding" && model.roles.includes("embedding")
  );
  if (primaryIndex >= 0) {
    return normalizeProviderModels(
      models.map((model, index) =>
        index === primaryIndex ? { ...model, id: cleanId } : model
      )
    );
  }
  return normalizeProviderModels([
    ...models,
    { id: cleanId, kind: "embedding", roles: ["embedding"] },
  ]);
}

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

  const existingModels = parseProviderModelsJson(existing.modelsJson, {
    fallbackChatModel: existing.model,
    fallbackEmbeddingModel: existing.embeddingModel,
  });
  let nextModels: ProviderModelEntry[];
  if (parsed.models !== undefined) {
    nextModels = normalizeProviderModels(parsed.models, {
      fallbackChatModel: parsed.model,
      fallbackEmbeddingModel: parsed.embeddingModel,
    });
    if (parsed.embeddingModel !== undefined) {
      nextModels = replacePrimaryEmbeddingModel(
        nextModels,
        parsed.embeddingModel
      );
    }
  } else {
    nextModels = existingModels;
    if (parsed.model !== undefined) {
      nextModels = replacePrimaryChatModel(nextModels, parsed.model);
    }
    if (parsed.embeddingModel !== undefined) {
      nextModels = replacePrimaryEmbeddingModel(
        nextModels,
        parsed.embeddingModel
      );
    }
  }
  nextModels = modelsForProviderType(nextModels, nextProviderType);

  const primaryChatModel = getPrimaryChatModel(nextModels);
  if (!primaryChatModel) {
    throw new ApiError(400, "At least one chat model is required.");
  }
  const nextEmbeddingModel =
    nextProviderType === "anthropic"
      ? ""
      : getPrimaryEmbeddingModel(nextModels);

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
  updateValues.model = primaryChatModel;
  updateValues.embeddingModel = nextEmbeddingModel;
  updateValues.modelsJson = serializeProviderModels(nextModels);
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

  if (parsed.providerKey !== undefined) {
    updateValues.providerKey = resolveRequestedProviderKey({
      requestedKey: parsed.providerKey,
      name: parsed.name ?? existing.name,
      excludeId: id,
      existingKey: existing.providerKey || undefined,
    });
  }

  if (
    parsed.options !== undefined ||
    parsed.baseUrl !== undefined ||
    parsed.providerType !== undefined
  ) {
    const merged = {
      ...parseProviderOptionsJson(existing.optionsJson),
      ...parsed.options,
    };
    updateValues.optionsJson = serializeProviderOptions(optionsForEndpoint({
      providerType: nextProviderType,
      // Use the raw submitted URL so a trailing /responses still selects the
      // Responses protocol before the base URL is normalized.
      baseUrl: parsed.baseUrl !== undefined ? parsed.baseUrl : existing.baseUrl,
      options: merged,
    }));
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
