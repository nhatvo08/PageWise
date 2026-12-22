import { getDb, schema } from "@/db";
import { type ProviderType } from "@/lib/ai/provider-factory";
import { isValidProviderKey, makeUniqueProviderKey, slugifyProviderKey } from "@/lib/ai/provider-key";
import { normalizeProviderModels, setProviderModelRole, type ProviderModelEntry } from "@/lib/ai/provider-models";
import { ApiError } from "@/shared/api/route-handler";
import type { CreateProviderInput } from "./schemas";

export function takenProviderIdentifiers(excludeId?: string): string[] {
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

export function resolveRequestedProviderKey(params: {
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

export function modelsForProviderType(
  models: ProviderModelEntry[],
  providerType: ProviderType
): ProviderModelEntry[] {
  if (providerType !== "anthropic") return models;
  return normalizeProviderModels(
    models.filter((model) => model.kind !== "embedding")
  );
}

export function resolveModelsForCreate(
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

export function replacePrimaryChatModel(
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

export function replacePrimaryEmbeddingModel(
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
