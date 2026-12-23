import type {
  AiTaskConfigOverride,
  AiTaskDescriptor,
  AiTaskFieldSource,
} from "@/core";
import {
  clampTemperature,
  getProviderById,
  type ResolvedProviderConfig,
} from "@/lib/ai/provider-factory";
import { getProviderModelForRole } from "@/lib/ai/provider-models";
import {
  DEFAULT_PROVIDER_OPTIONS,
  type AiProviderOptions,
} from "@/lib/ai/provider-options";
import type { AppSettingsValues } from "./types";

export function adjustProviderModelForRole(
  cfg: ResolvedProviderConfig,
  role: AiTaskDescriptor["defaultRole"]
): ResolvedProviderConfig {
  if (!cfg.models || cfg.models.length === 0) return cfg;
  if (role === "embedding") {
    return {
      ...cfg,
      embeddingModel: getProviderModelForRole(
        cfg.models,
        "embedding",
        cfg.embeddingModel
      ),
    };
  }
  return {
    ...cfg,
    model: getProviderModelForRole(cfg.models, role, cfg.model),
  };
}

export function resolveFallbackChainFromIds(
  chainIds: string[],
  excludeProviderId?: string | null
): ResolvedProviderConfig[] {
  const out: ResolvedProviderConfig[] = [];
  const seen = new Set<string>();
  if (excludeProviderId) seen.add(excludeProviderId);
  for (const id of chainIds) {
    if (!id || seen.has(id)) continue;
    const cfg = getProviderById(id);
    if (!cfg || cfg.decryptError) continue;
    if (seen.has(cfg.id)) continue;
    seen.add(cfg.id);
    out.push(cfg);
  }
  return out;
}

export function defaultTemplateVars(
  globalSettings: AppSettingsValues,
  locale: "vi" | "en"
): Record<string, string> {
  return {
    level: globalSettings.learnerLevel,
    style: globalSettings.explanationStyle,
    language: locale === "vi" ? "Tiếng Việt" : "English",
    preserveTerms: globalSettings.preserveEnglishTerms
      ? locale === "vi"
        ? "Giữ thuật ngữ tiếng Anh."
        : "Preserve English terminology."
      : "",
    customInstructions: globalSettings.customStudyInstructions,
  };
}

function mergeRecordDeep(
  base: Record<string, unknown>,
  incoming: Record<string, unknown>
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(incoming)) {
    if (
      v &&
      typeof v === "object" &&
      !Array.isArray(v) &&
      out[k] &&
      typeof out[k] === "object" &&
      !Array.isArray(out[k])
    ) {
      out[k] = mergeRecordDeep(
        out[k] as Record<string, unknown>,
        v as Record<string, unknown>
      );
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function patchEffectiveProviderConfig(params: {
  base: ResolvedProviderConfig;
  descriptor: AiTaskDescriptor;
  merged: AiTaskConfigOverride;
  fieldSources: Record<string, AiTaskFieldSource>;
  providerSource: AiTaskFieldSource;
  explicitModel?: string | null;
}): ResolvedProviderConfig {
  const { base, descriptor, merged, fieldSources, providerSource, explicitModel } =
    params;
  const baseOpts: AiProviderOptions = {
    ...DEFAULT_PROVIDER_OPTIONS,
    ...base.options,
  };
  const nextOpts: AiProviderOptions = { ...baseOpts };

  const patchOpt = <K extends keyof AiProviderOptions>(
    key: K,
    value: AiProviderOptions[K] | null | undefined,
    sourceKey: string = String(key)
  ) => {
    if (value !== undefined && value !== null) {
      nextOpts[key] = value;
      if (!fieldSources[sourceKey]) fieldSources[sourceKey] = "global";
    } else if (!fieldSources[sourceKey]) {
      fieldSources[sourceKey] =
        baseOpts[key] !== DEFAULT_PROVIDER_OPTIONS[key] ? "provider" : "default";
    }
  };

  patchOpt("topP", merged.topP);
  patchOpt("topK", merged.topK);
  patchOpt("frequencyPenalty", merged.frequencyPenalty);
  patchOpt("presencePenalty", merged.presencePenalty);
  patchOpt("seed", merged.seed);
  patchOpt("thinkingBudget", merged.thinkingBudget);
  patchOpt("contextWindow", merged.contextWindow);
  patchOpt("timeoutMs", merged.timeoutMs);

  if (merged.stopSequences && merged.stopSequences.length > 0) {
    nextOpts.stopSequences = [...merged.stopSequences];
  } else if (!fieldSources.stopSequences) {
    fieldSources.stopSequences =
      baseOpts.stopSequences.length > 0 ? "provider" : "default";
  }

  if (merged.reasoningEffort && merged.reasoningEffort !== "auto") {
    nextOpts.reasoningEffort = merged.reasoningEffort;
  } else if (merged.reasoningEffort === "auto" && fieldSources.reasoningEffort) {
    nextOpts.reasoningEffort = "auto";
  } else {
    fieldSources.reasoningEffort =
      baseOpts.reasoningEffort !== "auto" ? "provider" : "default";
  }

  const patchEnumOpt = <K extends "supportsVisionOverride" | "supportsStructuredOutputOverride" | "isReasoningModelOverride" | "openaiApiMode">(
    key: K,
    val: AiProviderOptions[K] | undefined
  ) => {
    if (val) {
      nextOpts[key] = val;
    } else {
      fieldSources[key] = baseOpts[key] !== "auto" ? "provider" : "default";
    }
  };
  patchEnumOpt("supportsVisionOverride", merged.supportsVisionOverride);
  patchEnumOpt("supportsStructuredOutputOverride", merged.supportsStructuredOutputOverride);
  patchEnumOpt("isReasoningModelOverride", merged.isReasoningModelOverride);
  patchEnumOpt("openaiApiMode", merged.openaiApiMode);

  if (merged.customHeaders && Object.keys(merged.customHeaders).length > 0) {
    nextOpts.customHeaders = { ...baseOpts.customHeaders, ...merged.customHeaders };
  } else {
    fieldSources.customHeaders =
      Object.keys(baseOpts.customHeaders).length > 0 ? "provider" : "default";
  }
  if (merged.customBody && Object.keys(merged.customBody).length > 0) {
    nextOpts.customBody = mergeRecordDeep(baseOpts.customBody, merged.customBody);
  } else {
    fieldSources.customBody =
      Object.keys(baseOpts.customBody).length > 0 ? "provider" : "default";
  }
  if (merged.customQueryParams && Object.keys(merged.customQueryParams).length > 0) {
    nextOpts.customQueryParams = {
      ...baseOpts.customQueryParams,
      ...merged.customQueryParams,
    };
  } else {
    fieldSources.customQueryParams =
      Object.keys(baseOpts.customQueryParams).length > 0 ? "provider" : "default";
  }

  if (merged.systemPromptPrefix) {
    nextOpts.systemPromptPrefix = baseOpts.systemPromptPrefix
      ? `${baseOpts.systemPromptPrefix}\n\n${merged.systemPromptPrefix}`
      : merged.systemPromptPrefix;
  } else {
    fieldSources.systemPromptPrefix = baseOpts.systemPromptPrefix
      ? "provider"
      : "default";
  }

  const isEmbedding = descriptor.kind === "embedding";
  let effectiveModel = base.model;
  let effectiveEmbeddingModel = base.embeddingModel;

  if (explicitModel?.trim()) {
    const m = explicitModel.trim();
    effectiveModel = m;
    if (isEmbedding) effectiveEmbeddingModel = m;
    fieldSources.model = "explicit";
  } else if (merged.model?.trim()) {
    const m = merged.model.trim();
    effectiveModel = m;
    if (isEmbedding) effectiveEmbeddingModel = m;
    fieldSources.model = fieldSources.model ?? "global";
  } else {
    if (isEmbedding && effectiveEmbeddingModel) effectiveModel = effectiveEmbeddingModel;
    fieldSources.model = providerSource === "role" ? "role" : "provider";
  }

  const hasTempOverride = typeof merged.temperature === "number";
  const effectiveTemp = clampTemperature(
    base.providerType,
    hasTempOverride ? merged.temperature! : base.temperature
  );
  if (!hasTempOverride) fieldSources.temperature = "provider";

  const hasMaxTokensOverride = typeof merged.maxTokens === "number";
  const effectiveMaxTokens = hasMaxTokensOverride ? merged.maxTokens! : base.maxTokens;
  if (!hasMaxTokensOverride) fieldSources.maxTokens = "provider";

  return {
    ...base,
    model: effectiveModel,
    embeddingModel: effectiveEmbeddingModel,
    temperature: effectiveTemp,
    maxTokens: effectiveMaxTokens,
    options: nextOpts,
  };
}
