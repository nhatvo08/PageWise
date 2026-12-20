import {
  DEFAULT_PROVIDER_OPTIONS,
  resolveOpenAiApiMode,
  type AiProviderOptions,
} from "@/lib/ai/provider-options";
import { isValidProviderKey, slugifyProviderKey } from "@/lib/ai/provider-key";
import {
  getModelWithRole,
  getPrimaryChatModel,
  getPrimaryEmbeddingModel,
  normalizeProviderModels,
  setProviderModelRole,
  type ProviderModelEntry,
  type ProviderModelRole,
} from "@/lib/ai/provider-models";
import { PROVIDER_PRESETS, type ProviderPresetItem } from "./catalog";
import type {
  ProviderFormState,
  ProviderProtocol,
  ProviderRow,
} from "./types";

export type ApiProtocol =
  | "openai-chat"
  | "openai-responses"
  | "anthropic"
  | "google";

export type ProviderConnectionMode = "third-party" | "custom";

export const API_PROTOCOLS: ReadonlyArray<{
  id: ApiProtocol;
  labelKey:
    | "apiProtocolOpenAiChat"
    | "apiProtocolOpenAiResponses"
    | "apiProtocolAnthropic"
    | "apiProtocolGoogle";
  providerType: ProviderProtocol;
  openaiApiMode: "auto" | "chat" | "responses";
}> = [
  {
    id: "openai-chat",
    labelKey: "apiProtocolOpenAiChat",
    providerType: "openai-compatible",
    openaiApiMode: "chat",
  },
  {
    id: "openai-responses",
    labelKey: "apiProtocolOpenAiResponses",
    providerType: "openai-compatible",
    openaiApiMode: "responses",
  },
  {
    id: "anthropic",
    labelKey: "apiProtocolAnthropic",
    providerType: "anthropic",
    openaiApiMode: "auto",
  },
  {
    id: "google",
    labelKey: "apiProtocolGoogle",
    providerType: "google",
    openaiApiMode: "auto",
  },
];

function cloneOptions(options?: Partial<AiProviderOptions> | null): AiProviderOptions {
  const customHeaders = { ...(options?.customHeaders ?? {}) };
  const customQueryParams = { ...(options?.customQueryParams ?? {}) };
  let customBody: Record<string, unknown> = {};
  if (options?.customBody && typeof options.customBody === "object") {
    try {
      customBody = JSON.parse(JSON.stringify(options.customBody)) as Record<
        string,
        unknown
      >;
    } catch {
      customBody = {};
    }
  }
  return {
    ...DEFAULT_PROVIDER_OPTIONS,
    ...options,
    customHeaders,
    customBody,
    customQueryParams,
    stopSequences: [...(options?.stopSequences ?? [])],
  };
}

export function createProviderFormFromRow(row: ProviderRow): ProviderFormState {
  const models =
    row.models && row.models.length > 0
      ? normalizeProviderModels(row.models, {
          fallbackChatModel: row.model,
          fallbackEmbeddingModel: row.embeddingModel,
        })
      : normalizeProviderModels([], {
          fallbackChatModel: row.model,
          fallbackEmbeddingModel: row.embeddingModel,
        });
  return {
    id: row.id,
    providerKey:
      row.providerKey && row.providerKey !== row.id
        ? row.providerKey
        : slugifyProviderKey(row.name),
    name: row.name,
    providerType: row.providerType,
    baseUrl: row.baseUrl,
    apiKey: "",
    clearApiKey: false,
    hasExistingApiKey: row.hasApiKey,
    model: getPrimaryChatModel(models, row.model),
    embeddingModel:
      row.providerType === "anthropic"
        ? ""
        : getPrimaryEmbeddingModel(models, row.embeddingModel),
    temperature: row.temperature,
    maxTokens: row.maxTokens,
    isDefaultChat: row.isDefaultChat,
    isDefaultFast: row.isDefaultFast,
    isDefaultEmbedding: row.isDefaultEmbedding,
    isDefaultVision: row.isDefaultVision,
    options: cloneOptions(row.options),
    models:
      row.providerType === "anthropic"
        ? normalizeProviderModels(
            models.filter((model) => model.kind !== "embedding")
          )
        : models,
  };
}

export function applyPresetToForm(
  prev: ProviderFormState,
  preset: ProviderPresetItem
): ProviderFormState {
  // Keep a user-entered custom name; otherwise follow the selected preset.
  const displayName =
    !prev.name.trim() ||
    PROVIDER_PRESETS.some((item) => item.label === prev.name.trim())
      ? preset.label
      : prev.name;
  const models = normalizeProviderModels([], {
    fallbackChatModel: preset.model,
    fallbackEmbeddingModel:
      preset.providerType === "anthropic" ? "" : preset.embeddingModel,
  });
  return {
    ...prev,
    name: displayName,
    providerKey:
      prev.providerKey ||
      (prev.id ? prev.providerKey : slugifyProviderKey(displayName)),
    providerType: preset.providerType,
    baseUrl: preset.baseUrl,
    model: preset.model,
    embeddingModel:
      preset.providerType === "anthropic" ? "" : preset.embeddingModel,
    temperature:
      preset.providerType === "anthropic"
        ? Math.min(1, prev.temperature)
        : prev.temperature,
    isDefaultEmbedding: preset.embeddingModel
      ? prev.isDefaultEmbedding
      : false,
    options: {
      ...prev.options,
      openaiApiMode: "auto",
    },
    models,
  };
}

export function getFormApiProtocol(form: ProviderFormState): ApiProtocol {
  if (form.providerType === "google") return "google";
  if (form.providerType === "anthropic") return "anthropic";
  return resolveOpenAiApiMode({
    providerType: form.providerType,
    options: form.options,
    baseUrl: form.baseUrl,
  }) === "responses"
    ? "openai-responses"
    : "openai-chat";
}

export function applyApiProtocolToForm(
  form: ProviderFormState,
  protocol: ApiProtocol
): ProviderFormState {
  if (protocol === "google" || protocol === "anthropic") {
    const updatingToAnthropic = protocol === "anthropic";
    const nextModels = updatingToAnthropic
      ? normalizeProviderModels(
          form.models.filter((model) => model.kind !== "embedding")
        )
      : form.models;
    return {
      ...form,
      providerType: protocol,
      embeddingModel: updatingToAnthropic ? "" : form.embeddingModel,
      isDefaultEmbedding: updatingToAnthropic
        ? false
        : form.isDefaultEmbedding,
      temperature: updatingToAnthropic
        ? Math.min(1, form.temperature)
        : form.temperature,
      models: nextModels,
      options: {
        ...form.options,
        openaiApiMode: "auto",
      },
    };
  }

  const keepNativeType =
    form.providerType === "openai" || form.providerType === "openai-compatible";
  return {
    ...form,
    providerType: keepNativeType ? form.providerType : "openai-compatible",
    options: {
      ...form.options,
      openaiApiMode:
        protocol === "openai-responses" ? "responses" : "chat",
    },
  };
}

/**
 * Keeps the legacy single-model fields in sync with the model library so the
 * rest of the application (chat routing, embeddings, tests) keeps one obvious
 * primary model per provider.
 */
export function syncProviderFormModels(
  form: ProviderFormState
): ProviderFormState {
  const models = normalizeProviderModels(form.models, {
    preserveEmpty: true,
  });
  const primaryChat = getPrimaryChatModel(models);
  const primaryEmbedding = getPrimaryEmbeddingModel(models);
  return {
    ...form,
    models,
    model: primaryChat,
    embeddingModel: primaryEmbedding,
    isDefaultEmbedding: primaryEmbedding
      ? form.isDefaultEmbedding
      : false,
  };
}

export function prepareProviderFormForSave(
  form: ProviderFormState
): ProviderFormState {
  const models = normalizeProviderModels(form.models, {
    fallbackChatModel: form.model,
    fallbackEmbeddingModel: form.embeddingModel,
  });
  return {
    ...form,
    providerKey: form.providerKey.trim().toLowerCase(),
    name: form.name.trim(),
    baseUrl: form.baseUrl.trim(),
    apiKey: form.apiKey.trim(),
    model: getPrimaryChatModel(models, form.model),
    embeddingModel: getPrimaryEmbeddingModel(models, form.embeddingModel),
    models,
  };
}

export interface ProviderFormValidation {
  hasChatModel: boolean;
  hasEmptyModel: boolean;
  hasDuplicateModel: boolean;
  providerKeyValid: boolean;
  modelsValid: boolean;
  canSubmit: boolean;
}

export function validateProviderForm(
  form: ProviderFormState
): ProviderFormValidation {
  const ids = form.models.map((model) => model.id.trim());
  const hasChatModel = form.models.some(
    (model) => model.kind === "chat" && Boolean(model.id.trim())
  );
  const hasEmptyModel = ids.some((id) => !id);
  const nonEmpty = ids.filter(Boolean);
  const hasDuplicateModel = new Set(nonEmpty).size !== nonEmpty.length;
  const providerKey = form.providerKey.trim();
  const providerKeyValid = !providerKey || isValidProviderKey(providerKey);
  const modelsValid =
    hasChatModel && !hasEmptyModel && !hasDuplicateModel;
  return {
    hasChatModel,
    hasEmptyModel,
    hasDuplicateModel,
    providerKeyValid,
    modelsValid,
    canSubmit: Boolean(form.name.trim()) && modelsValid && providerKeyValid,
  };
}

export function getFormRoleModel(
  form: ProviderFormState,
  role: ProviderModelRole
): string {
  const selected = getModelWithRole(form.models, role);
  if (selected) return selected.id;
  if (role === "chat") return getPrimaryChatModel(form.models);
  if (role === "embedding") return getPrimaryEmbeddingModel(form.models);
  return "";
}

export function setFormRoleModel(
  form: ProviderFormState,
  role: ProviderModelRole,
  modelId: string | null
): ProviderFormState {
  const models = setProviderModelRole(form.models, role, modelId);
  return syncProviderFormModels({ ...form, models });
}

export function addProviderModelToForm(
  form: ProviderFormState,
  model: { id?: string; kind?: ProviderModelEntry["kind"] }
): ProviderFormState {
  const nextModels: ProviderModelEntry[] = [
    ...form.models,
    {
      id: (model.id || "").trim(),
      kind: model.kind === "embedding" ? "embedding" : "chat",
      roles: [],
    },
  ];
  return syncProviderFormModels({ ...form, models: nextModels });
}

export function updateProviderModelInForm(
  form: ProviderFormState,
  index: number,
  patch: Partial<ProviderModelEntry>
): ProviderFormState {
  const nextModels = form.models.map((model, current) =>
    current === index ? { ...model, ...patch } : model
  );
  return syncProviderFormModels({ ...form, models: nextModels });
}

export function removeProviderModelFromForm(
  form: ProviderFormState,
  index: number
): ProviderFormState {
  return syncProviderFormModels({
    ...form,
    models: form.models.filter((_, current) => current !== index),
  });
}
