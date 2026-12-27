import {
  AI_GLOBAL_TIMEOUT_MAX_SEC,
  AI_GLOBAL_TIMEOUT_MIN_SEC,
  AI_PARAM_LIMITS,
  AI_TIMEOUT_MAX_MS,
  AI_TIMEOUT_MIN_MS,
  AI_TIMEOUT_UNLIMITED,
  DEFAULT_PROVIDER_OPTIONS,
  normalizeProviderOptions,
  parseProviderOptionsJson,
  sanitizeCustomBody,
  sanitizeCustomHeaders,
  sanitizeCustomQueryParams,
  serializeProviderOptions,
  aiProviderOptionsSchema,
  aiProviderOptionsPatchSchema,
  MAX_CUSTOM_BODY_BYTES,
  MAX_CUSTOM_BODY_KEYS,
  MAX_CUSTOM_QUERY_PARAMS,
  type AiProviderOptions,
  type AiSdkProviderOptions,
  type CapabilityOverride,
  type OpenAiApiMode,
  type ReasoningEffortOption,
} from "./provider-options-schema";

export {
  AI_GLOBAL_TIMEOUT_MAX_SEC,
  AI_GLOBAL_TIMEOUT_MIN_SEC,
  AI_PARAM_LIMITS,
  AI_TIMEOUT_MAX_MS,
  AI_TIMEOUT_MIN_MS,
  AI_TIMEOUT_UNLIMITED,
  DEFAULT_PROVIDER_OPTIONS,
  normalizeProviderOptions,
  parseProviderOptionsJson,
  sanitizeCustomBody,
  sanitizeCustomHeaders,
  sanitizeCustomQueryParams,
  serializeProviderOptions,
  aiProviderOptionsSchema,
  aiProviderOptionsPatchSchema,
  MAX_CUSTOM_BODY_BYTES,
  MAX_CUSTOM_BODY_KEYS,
  MAX_CUSTOM_QUERY_PARAMS,
  type AiProviderOptions,
  type AiSdkProviderOptions,
  type CapabilityOverride,
  type OpenAiApiMode,
  type ReasoningEffortOption,
};

export interface ProviderRuntimeOptionSource {
  name: string;
  providerKey?: string;
  providerType: "openai-compatible" | "openai" | "google" | "anthropic";
  baseUrl?: string;
  model: string;
  temperature: number;
  maxTokens: number;
  options?: AiProviderOptions;
}

export interface OpenAiApiModeInput {
  providerType: ProviderRuntimeOptionSource["providerType"];
  options?: Partial<AiProviderOptions> | null;
  baseUrl?: string;
}

/** Preserve an explicit endpoint suffix before normalizing the SDK base URL. */
export function optionsForEndpoint(input: OpenAiApiModeInput): AiProviderOptions {
  const options = normalizeProviderOptions(input.options);
  if (options.openaiApiMode === "auto" && hasResponsesEndpoint(input)) {
    return { ...options, openaiApiMode: "responses" };
  }
  return options;
}

function hasResponsesEndpoint(input: OpenAiApiModeInput): boolean {
  return (
    (input.providerType === "openai" || input.providerType === "openai-compatible") &&
    /\/responses\/*$/i.test(input.baseUrl?.trim() ?? "")
  );
}

export function resolveOpenAiApiMode(
  input: OpenAiApiModeInput
): "chat" | "responses" {
  const mode = input.options?.openaiApiMode ?? "auto";
  if (mode === "auto" && hasResponsesEndpoint(input)) return "responses";

  if (input.providerType === "openai") {
    if (mode === "responses") return "responses";
    if (mode === "chat") return "chat";
    return input.baseUrl?.trim() ? "chat" : "responses";
  }

  if (input.providerType === "openai-compatible") {
    return mode === "responses" ? "responses" : "chat";
  }

  return "chat";
}

function mapEffortToAnthropicBudget(effort: ReasoningEffortOption): number {
  switch (effort) {
    case "minimal":
      return 1024;
    case "low":
      return 2048;
    case "medium":
      return 8192;
    case "high":
      return 65536;
    default:
      return 4096;
  }
}

export function getOpenAICompatibleProviderKey(name: string): string {
  const parts = name
    .trim()
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  if (parts.length === 0) return "custom";
  return parts
    .map((part, idx) => {
      const lower = part.toLowerCase();
      return idx === 0 ? lower : lower[0].toUpperCase() + lower.slice(1);
    })
    .join("");
}

function mapEffortToGeminiBudget(effort: ReasoningEffortOption): number {
  switch (effort) {
    case "minimal":
      return 512;
    case "low":
      return 2048;
    case "medium":
      return 8192;
    case "high":
      return 24576;
    default:
      return 4096;
  }
}

export function buildAiSdkProviderOptions(
  cfg: ProviderRuntimeOptionSource,
  runtimeOverrides?: {
    reasoningEffort?: ReasoningEffortOption;
    thinkingBudget?: number | null;
    includeThoughts?: boolean;
  }
): AiSdkProviderOptions | undefined {
  const opts = cfg.options ?? DEFAULT_PROVIDER_OPTIONS;
  const reasoningEffort =
    runtimeOverrides?.reasoningEffort &&
    runtimeOverrides.reasoningEffort !== "auto"
      ? runtimeOverrides.reasoningEffort
      : opts.reasoningEffort;
  const thinkingBudget =
    runtimeOverrides?.thinkingBudget !== undefined &&
    runtimeOverrides.thinkingBudget !== null
      ? runtimeOverrides.thinkingBudget
      : opts.thinkingBudget;
  const hasEffort = reasoningEffort !== "auto";
  const hasBudget = thinkingBudget !== null && thinkingBudget !== undefined;
  const wantThoughts = runtimeOverrides?.includeThoughts === true;
  const resolvedOpenAiMode = resolveOpenAiApiMode({
    providerType: cfg.providerType,
    options: cfg.options,
    baseUrl: cfg.baseUrl,
  });
  const usesOpenAiResponses =
    cfg.providerType === "openai-compatible" &&
    resolvedOpenAiMode === "responses";
  const usesCustomOpenAiResponses =
    usesOpenAiResponses ||
    (cfg.providerType === "openai" &&
      resolvedOpenAiMode === "responses" &&
      Boolean(cfg.baseUrl?.trim()) &&
      !/^https?:\/\/api\.openai\.com(\/|$)/i.test(cfg.baseUrl!.trim()));

  if (cfg.providerType === "openai" || usesOpenAiResponses) {
    const m = cfg.model.toLowerCase();
    const isStrictReasoning = isStrictOpenAiReasoningModel(cfg.model);
    const supportsNoneEffort = /gpt-5\.[1-9]|gpt-6/.test(m);
    if (!hasEffort && !isStrictReasoning && !usesCustomOpenAiResponses) {
      return undefined;
    }
    const mappedEffort =
      reasoningEffort === "minimal" ? "low" : reasoningEffort;
    const openaiOpts: Record<string, string | boolean | number> = {};
    if (
      hasEffort &&
      (mappedEffort !== "none" || supportsNoneEffort) &&
      (isStrictReasoning || usesCustomOpenAiResponses)
    ) {
      openaiOpts.reasoningEffort = mappedEffort;
    }
    if (wantThoughts && isStrictReasoning && reasoningEffort !== "none") {
      openaiOpts.reasoningSummary = "auto";
    }
    if (usesCustomOpenAiResponses) {
      // Custom Responses gateways generally cannot chain stored responses.
      openaiOpts.store = false;
    }
    if (Object.keys(openaiOpts).length === 0) return undefined;
    return { openai: openaiOpts };
  }

  switch (cfg.providerType) {
    case "google": {
      const m = cfg.model.toLowerCase();
      const isGemini3OrNewer = /gemini-[3-9]/.test(m);
      const isGemini25Pro = /gemini-2\.5-pro/.test(m);
      const isGemini25OrNewer =
        /gemini-(2\.5|[3-9])/.test(m) || m.includes("thinking");
      if (reasoningEffort === "none" || thinkingBudget === 0) {
        if (!isGemini25OrNewer) return undefined;
        return {
          google: {
            thinkingConfig: isGemini25Pro
              ? { includeThoughts: false }
              : {
                  thinkingBudget: 0,
                  includeThoughts: false,
                },
          },
        };
      }
      if (hasBudget) {
        if (!isGemini25OrNewer) return undefined;
        return {
          google: {
            thinkingConfig: {
              thinkingBudget,
              ...(wantThoughts ? { includeThoughts: true } : {}),
            },
          },
        };
      }
      if (hasEffort) {
        if (!isGemini25OrNewer) return undefined;
        if (isGemini3OrNewer) {
          return {
            google: {
              thinkingConfig: {
                thinkingLevel: reasoningEffort,
                ...(wantThoughts ? { includeThoughts: true } : {}),
              },
            },
          };
        }
        return {
          google: {
            thinkingConfig: {
              thinkingBudget: mapEffortToGeminiBudget(reasoningEffort),
              ...(wantThoughts ? { includeThoughts: true } : {}),
            },
          },
        };
      }
      if (wantThoughts && isGemini25OrNewer) {
        return {
          google: {
            thinkingConfig: {
              includeThoughts: true,
            },
          },
        };
      }
      return undefined;
    }
    case "anthropic": {
      if (!hasEffort && !hasBudget) return undefined;
      if (reasoningEffort === "none" || thinkingBudget === 0) {
        return {
          anthropic: {
            thinking: {
              type: "disabled",
            },
          },
        };
      }
      const budgetTokens = Math.max(
        1024,
        hasBudget ? thinkingBudget : mapEffortToAnthropicBudget(reasoningEffort)
      );
      return {
        anthropic: {
          thinking: {
            type: "enabled",
            budgetTokens,
          },
        },
      };
    }
    case "openai-compatible":
    default: {
      if (!hasEffort || reasoningEffort === "none") return undefined;
      const key = getOpenAICompatibleProviderKey(cfg.providerKey || cfg.name);
      return {
        [key]: {
          reasoningEffort:
            reasoningEffort === "minimal" ? "low" : reasoningEffort,
        },
      };
    }
  }
}

function isStrictOpenAiReasoningModel(model: string): boolean {
  const m = model.toLowerCase();
  return (
    /\b(o1|o3|o4)(-|\b)/.test(m) ||
    m.includes("gpt-5") ||
    m.includes("gpt-6")
  );
}

export function buildGenerationCallParams(
  cfg: ProviderRuntimeOptionSource,
  overrides?: {
    temperature?: number;
    omitSamplingIfReasoning?: boolean;
    reasoningEffort?: ReasoningEffortOption;
    thinkingBudget?: number | null;
    includeThoughts?: boolean;
  }
): {
  temperature?: number;
  topP?: number;
  topK?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
  seed?: number;
  stopSequences?: string[];
  providerOptions?: AiSdkProviderOptions;
} {
  const opts = cfg.options ?? DEFAULT_PROVIDER_OPTIONS;
  const effectiveEffort =
    overrides?.reasoningEffort && overrides.reasoningEffort !== "auto"
      ? overrides.reasoningEffort
      : opts.reasoningEffort;
  const effectiveBudget =
    overrides?.thinkingBudget !== undefined && overrides.thinkingBudget !== null
      ? overrides.thinkingBudget
      : opts.thinkingBudget;
  const providerOptions = buildAiSdkProviderOptions(cfg, {
    reasoningEffort: overrides?.reasoningEffort,
    thinkingBudget: overrides?.thinkingBudget,
    includeThoughts: overrides?.includeThoughts,
  });
  const reasoningActive =
    (cfg.providerType === "openai" ||
      (cfg.providerType === "openai-compatible" &&
        resolveOpenAiApiMode({
          providerType: cfg.providerType,
          options: cfg.options,
          baseUrl: cfg.baseUrl,
        }) === "responses")) &&
    isStrictOpenAiReasoningModel(cfg.model) &&
    effectiveEffort !== "none";
  const anthropicThinkingActive =
    cfg.providerType === "anthropic" &&
    effectiveEffort !== "none" &&
    (effectiveBudget !== null ? effectiveBudget > 0 : effectiveEffort !== "auto");

  const suppressSampling =
    reasoningActive ||
    anthropicThinkingActive ||
    Boolean(overrides?.omitSamplingIfReasoning);

  const out: {
    temperature?: number;
    topP?: number;
    topK?: number;
    frequencyPenalty?: number;
    presencePenalty?: number;
    seed?: number;
    stopSequences?: string[];
    providerOptions?: AiSdkProviderOptions;
  } = {};

  if (!suppressSampling) {
    const rawTemp = overrides?.temperature ?? cfg.temperature;
    const maxTemp = cfg.providerType === "anthropic" ? 1 : 2;
    out.temperature = Number.isFinite(rawTemp)
      ? Math.max(0, Math.min(maxTemp, rawTemp))
      : cfg.temperature;
    if (opts.topP !== null && opts.topP !== undefined) {
      out.topP = opts.topP;
    }
    if (opts.topK !== null && opts.topK !== undefined) {
      out.topK = opts.topK;
    }
    if (
      cfg.providerType !== "anthropic" &&
      opts.frequencyPenalty !== null &&
      opts.frequencyPenalty !== undefined
    ) {
      out.frequencyPenalty = opts.frequencyPenalty;
    }
    if (
      cfg.providerType !== "anthropic" &&
      opts.presencePenalty !== null &&
      opts.presencePenalty !== undefined
    ) {
      out.presencePenalty = opts.presencePenalty;
    }
  }

  if (
    cfg.providerType !== "anthropic" &&
    opts.seed !== null &&
    opts.seed !== undefined
  ) {
    out.seed = opts.seed;
  }

  if (Array.isArray(opts.stopSequences) && opts.stopSequences.length > 0) {
    out.stopSequences = [...opts.stopSequences];
  }

  if (providerOptions) {
    out.providerOptions = providerOptions;
  }

  return out;
}

export function applyModelSystemPrefix(
  systemPrompt: string | undefined,
  cfg?: Pick<ProviderRuntimeOptionSource, "options"> | null
): string | undefined {
  const prefix = cfg?.options?.systemPromptPrefix?.trim();
  if (!prefix) return systemPrompt;
  if (!systemPrompt || !systemPrompt.trim()) return prefix;
  return `${prefix}\n\n${systemPrompt}`;
}

export function isUnlimitedTimeout(
  timeoutMs: number | null | undefined
): boolean {
  return timeoutMs === 0;
}

export function getEffectiveTimeoutMs(
  cfg: Pick<ProviderRuntimeOptionSource, "options"> | null | undefined,
  fallbackMs: number
): number {
  const configured = cfg?.options?.timeoutMs;
  if (configured === 0) {
    return 0;
  }
  if (
    typeof configured === "number" &&
    Number.isFinite(configured) &&
    configured >= AI_TIMEOUT_MIN_MS &&
    configured <= AI_TIMEOUT_MAX_MS
  ) {
    return configured;
  }
  return fallbackMs;
}
