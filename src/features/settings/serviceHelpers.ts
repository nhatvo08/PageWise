import { desc, eq } from "drizzle-orm";
import { type getDb, schema } from "@/db";
import { encryptSecret, maskApiKey } from "@/lib/crypto";
import {
  clampTemperature,
  parseProviderOptionsJson,
  serializeProviderOptions,
  type ProviderType,
} from "@/lib/ai/provider-factory";
import { optionsForEndpoint } from "@/lib/ai/provider-options";
import {
  getPrimaryChatModel,
  getPrimaryEmbeddingModel,
  normalizeProviderModels,
  parseProviderModelsJson,
  serializeProviderModels,
  type ProviderModelEntry,
} from "@/lib/ai/provider-models";
import { ApiError } from "@/shared/api/route-handler";
import type { UpdateProviderInput } from "./schemas";
import {
  modelsForProviderType,
  replacePrimaryChatModel,
  replacePrimaryEmbeddingModel,
  resolveRequestedProviderKey,
} from "./provider-models";

type DbInstance = ReturnType<typeof getDb>;
type ProviderDbRow = typeof schema.aiProviders.$inferSelect;

interface ProviderDefaultFlags {
  chat?: boolean;
  fast?: boolean;
  embedding?: boolean;
  vision?: boolean;
}

export function clearProviderDefaultFlags(
  db: DbInstance,
  flags: ProviderDefaultFlags
): void {
  if (flags.chat) {
    db.update(schema.aiProviders)
      .set({ isDefaultChat: 0 })
      .where(eq(schema.aiProviders.isDefaultChat, 1))
      .run();
  }
  if (flags.fast) {
    db.update(schema.aiProviders)
      .set({ isDefaultFast: 0 })
      .where(eq(schema.aiProviders.isDefaultFast, 1))
      .run();
  }
  if (flags.embedding) {
    db.update(schema.aiProviders)
      .set({ isDefaultEmbedding: 0 })
      .where(eq(schema.aiProviders.isDefaultEmbedding, 1))
      .run();
  }
  if (flags.vision) {
    db.update(schema.aiProviders)
      .set({ isDefaultVision: 0 })
      .where(eq(schema.aiProviders.isDefaultVision, 1))
      .run();
  }
}

export function promoteFallbackEmbeddingDefault(
  db: DbInstance,
  excludeId?: string
): void {
  const replacement = db
    .select()
    .from(schema.aiProviders)
    .orderBy(desc(schema.aiProviders.updatedAt))
    .all()
    .find(
      (candidate) =>
        candidate.id !== excludeId &&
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

export function resolveUpdatedModels(
  existing: ProviderDbRow,
  parsed: UpdateProviderInput,
  nextProviderType: ProviderType
): {
  nextModels: ProviderModelEntry[];
  primaryChatModel: string;
  nextEmbeddingModel: string;
} {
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
  } else {
    nextModels = existingModels;
    if (parsed.model !== undefined) {
      nextModels = replacePrimaryChatModel(nextModels, parsed.model);
    }
  }

  if (parsed.embeddingModel !== undefined) {
    nextModels = replacePrimaryEmbeddingModel(
      nextModels,
      parsed.embeddingModel
    );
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

  return { nextModels, primaryChatModel, nextEmbeddingModel };
}

function applyOptionalProviderFields(
  updateValues: Partial<typeof schema.aiProviders.$inferInsert>,
  existing: ProviderDbRow,
  parsed: UpdateProviderInput,
  nextProviderType: ProviderType,
  nextBaseUrl: string
): void {
  if (parsed.name !== undefined) updateValues.name = parsed.name;
  if (parsed.providerType !== undefined) {
    updateValues.providerType = parsed.providerType;
  }
  if (parsed.baseUrl !== undefined) updateValues.baseUrl = nextBaseUrl;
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
}

export function buildProviderUpdateValues(params: {
  id: string;
  existing: ProviderDbRow;
  parsed: UpdateProviderInput;
  nextProviderType: ProviderType;
  nextBaseUrl: string;
  nextModels: ProviderModelEntry[];
  primaryChatModel: string;
  nextEmbeddingModel: string;
  nextIsDefaultEmbedding: boolean;
}): Partial<typeof schema.aiProviders.$inferInsert> {
  const {
    id,
    existing,
    parsed,
    nextProviderType,
    nextBaseUrl,
    nextModels,
    primaryChatModel,
    nextEmbeddingModel,
    nextIsDefaultEmbedding,
  } = params;

  const updateValues: Partial<typeof schema.aiProviders.$inferInsert> = {
    updatedAt: Date.now(),
    model: primaryChatModel,
    embeddingModel: nextEmbeddingModel,
    modelsJson: serializeProviderModels(nextModels),
    isDefaultEmbedding: nextIsDefaultEmbedding ? 1 : 0,
  };

  applyOptionalProviderFields(
    updateValues,
    existing,
    parsed,
    nextProviderType,
    nextBaseUrl
  );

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
    updateValues.optionsJson = serializeProviderOptions(
      optionsForEndpoint({
        providerType: nextProviderType,
        // Use the raw submitted URL so a trailing /responses still selects the
        // Responses protocol before the base URL is normalized.
        baseUrl:
          parsed.baseUrl !== undefined ? parsed.baseUrl : existing.baseUrl,
        options: merged,
      })
    );
  }

  if (parsed.clearApiKey) {
    updateValues.apiKeyEncrypted = "";
    updateValues.apiKeyMasked = "";
  } else if (parsed.apiKey && parsed.apiKey.trim().length > 0) {
    updateValues.apiKeyEncrypted = encryptSecret(parsed.apiKey.trim());
    updateValues.apiKeyMasked = maskApiKey(parsed.apiKey.trim());
  }

  return updateValues;
}
