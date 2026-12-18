import { z } from "zod";
import type { generateText } from "ai";

export type ReasoningEffortOption =
  | "auto"
  | "none"
  | "minimal"
  | "low"
  | "medium"
  | "high";

export type CapabilityOverride = "auto" | "enabled" | "disabled";
export type OpenAiApiMode = "auto" | "chat" | "responses";

export type AiSdkProviderOptions = NonNullable<
  Parameters<typeof generateText>[0]["providerOptions"]
>;

const FORBIDDEN_HEADER_NAMES = new Set([
  "host",
  "content-length",
  "transfer-encoding",
  "connection",
  "keep-alive",
  "upgrade",
  "proxy-connection",
  "te",
  "trailer",
]);

const HEADER_NAME_REGEX = /^[A-Za-z0-9-]+$/;

export const AI_PARAM_LIMITS = {
  MIN_MAX_TOKENS: 128,
  MAX_MAX_TOKENS: 2_000_000,
  MIN_THINKING_BUDGET: 0,
  MAX_THINKING_BUDGET: 2_000_000,
  MIN_CONTEXT_WINDOW: 1_024,
  MAX_CONTEXT_WINDOW: 2_000_000,
} as const;

export const aiProviderOptionsSchema = z.object({
  topP: z.number().min(0).max(1).nullable().optional().default(null),
  frequencyPenalty: z
    .number()
    .min(-2)
    .max(2)
    .nullable()
    .optional()
    .default(null),
  presencePenalty: z
    .number()
    .min(-2)
    .max(2)
    .nullable()
    .optional()
    .default(null),
  seed: z.number().int().min(0).max(2147483647).nullable().optional().default(null),
  reasoningEffort: z
    .enum(["auto", "none", "minimal", "low", "medium", "high"])
    .optional()
    .default("auto"),
  thinkingBudget: z
    .number()
    .int()
    .min(AI_PARAM_LIMITS.MIN_THINKING_BUDGET)
    .max(AI_PARAM_LIMITS.MAX_THINKING_BUDGET)
    .nullable()
    .optional()
    .default(null),
  supportsVisionOverride: z
    .enum(["auto", "enabled", "disabled"])
    .optional()
    .default("auto"),
  supportsStructuredOutputOverride: z
    .enum(["auto", "enabled", "disabled"])
    .optional()
    .default("auto"),
  isReasoningModelOverride: z
    .enum(["auto", "enabled", "disabled"])
    .optional()
    .default("auto"),
  contextWindow: z
    .number()
    .int()
    .min(1024)
    .max(2_000_000)
    .nullable()
    .optional()
    .default(null),
  timeoutMs: z
    .number()
    .int()
    .min(5_000)
    .max(300_000)
    .nullable()
    .optional()
    .default(null),
  customHeaders: z
    .record(z.string(), z.string())
    .optional()
    .default({}),
  openaiApiMode: z
    .enum(["auto", "chat", "responses"])
    .optional()
    .default("auto"),
  systemPromptPrefix: z.string().max(2000).optional().default(""),
});

/**
 * Patch schema for partial provider option updates.
 * In Zod v4, `schema.partial()` still applies `.default(...)` values to omitted
 * keys, which would wipe previously saved options on partial updates.
 */
export const aiProviderOptionsPatchSchema = z.object({
  topP: z.number().min(0).max(1).nullable().optional(),
  frequencyPenalty: z.number().min(-2).max(2).nullable().optional(),
  presencePenalty: z.number().min(-2).max(2).nullable().optional(),
  seed: z.number().int().min(0).max(2147483647).nullable().optional(),
  reasoningEffort: z
    .enum(["auto", "none", "minimal", "low", "medium", "high"])
    .optional(),
  thinkingBudget: z
    .number()
    .int()
    .min(AI_PARAM_LIMITS.MIN_THINKING_BUDGET)
    .max(AI_PARAM_LIMITS.MAX_THINKING_BUDGET)
    .nullable()
    .optional(),
  supportsVisionOverride: z.enum(["auto", "enabled", "disabled"]).optional(),
  supportsStructuredOutputOverride: z
    .enum(["auto", "enabled", "disabled"])
    .optional(),
  isReasoningModelOverride: z.enum(["auto", "enabled", "disabled"]).optional(),
  contextWindow: z
    .number()
    .int()
    .min(1024)
    .max(2_000_000)
    .nullable()
    .optional(),
  timeoutMs: z.number().int().min(5_000).max(300_000).nullable().optional(),
  customHeaders: z.record(z.string(), z.string()).optional(),
  openaiApiMode: z.enum(["auto", "chat", "responses"]).optional(),
  systemPromptPrefix: z.string().max(2000).optional(),
});

export type AiProviderOptions = z.infer<typeof aiProviderOptionsSchema>;

export const DEFAULT_PROVIDER_OPTIONS: AiProviderOptions = {
  topP: null,
  frequencyPenalty: null,
  presencePenalty: null,
  seed: null,
  reasoningEffort: "auto",
  thinkingBudget: null,
  supportsVisionOverride: "auto",
  supportsStructuredOutputOverride: "auto",
  isReasoningModelOverride: "auto",
  contextWindow: null,
  timeoutMs: null,
  customHeaders: {},
  openaiApiMode: "auto",
  systemPromptPrefix: "",
};

export function sanitizeCustomHeaders(
  headers?: Record<string, string> | null
): Record<string, string> {
  if (!headers || typeof headers !== "object") return {};
  const sanitized: Record<string, string> = {};
  let count = 0;

  for (const [rawKey, rawValue] of Object.entries(headers)) {
    if (count >= 10) break;
    const key = rawKey.trim();
    const value = String(rawValue ?? "")
      .replace(/[\r\n]/g, "")
      .trim()
      .slice(0, 500);
    if (!key || !value || /[^\t\x20-\x7e\x80-\xff]/.test(value)) continue;
    if (key.length > 64 || !HEADER_NAME_REGEX.test(key)) continue;
    if (FORBIDDEN_HEADER_NAMES.has(key.toLowerCase())) continue;
    sanitized[key] = value;
    count++;
  }

  return sanitized;
}

export function normalizeProviderOptions(
  input?: Partial<AiProviderOptions> | null
): AiProviderOptions {
  if (!input || typeof input !== "object") {
    return { ...DEFAULT_PROVIDER_OPTIONS, customHeaders: {} };
  }
  const parsed = aiProviderOptionsSchema.safeParse(input);
  if (!parsed.success) {
    return { ...DEFAULT_PROVIDER_OPTIONS, customHeaders: {} };
  }
  return {
    ...parsed.data,
    customHeaders: sanitizeCustomHeaders(parsed.data.customHeaders),
    systemPromptPrefix: parsed.data.systemPromptPrefix.trim(),
  };
}

export function parseProviderOptionsJson(
  rawJson?: string | null
): AiProviderOptions {
  if (!rawJson || !rawJson.trim()) {
    return { ...DEFAULT_PROVIDER_OPTIONS, customHeaders: {} };
  }
  try {
    const parsed = JSON.parse(rawJson) as Partial<AiProviderOptions>;
    return normalizeProviderOptions(parsed);
  } catch {
    return { ...DEFAULT_PROVIDER_OPTIONS, customHeaders: {} };
  }
}

export function serializeProviderOptions(
  options?: Partial<AiProviderOptions> | null
): string {
  return JSON.stringify(normalizeProviderOptions(options));
}

export interface ProviderRuntimeOptionSource {
  name: string;
  providerType: "openai-compatible" | "openai" | "google" | "anthropic";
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

/**
 * Resolves which OpenAI-compatible text endpoint a provider talks to.
 * Custom (OpenAI-compatible) providers stay on Chat Completions unless the
 * user explicitly opts into Responses; native OpenAI keeps its historical
 * auto behavior (Responses for api.openai.com, Chat for custom base URLs).
 */
export function resolveOpenAiApiMode(
  input: OpenAiApiModeInput
): "chat" | "responses" {
  const mode = input.options?.openaiApiMode ?? "auto";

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
    runtimeOverrides?.reasoningEffort ?? opts.reasoningEffort;
  const thinkingBudget =
    runtimeOverrides?.thinkingBudget !== undefined
      ? runtimeOverrides.thinkingBudget
      : opts.thinkingBudget;
  const hasEffort = reasoningEffort !== "auto";
  const hasBudget = thinkingBudget !== null && thinkingBudget !== undefined;
  const wantThoughts = runtimeOverrides?.includeThoughts === true;
  const usesOpenAiResponses =
    cfg.providerType === "openai-compatible" &&
    resolveOpenAiApiMode({
      providerType: cfg.providerType,
      options: cfg.options,
    }) === "responses";

  if (cfg.providerType === "openai" || usesOpenAiResponses) {
    const isStrictReasoning = isStrictOpenAiReasoningModel(cfg.model);
    if (!hasEffort && !isStrictReasoning && !usesOpenAiResponses) {
      return undefined;
    }
    const mappedEffort =
      reasoningEffort === "minimal" ? "low" : reasoningEffort;
    const openaiOpts: Record<string, string | boolean | number> = {};
    if (hasEffort) {
      openaiOpts.reasoningEffort = mappedEffort;
    }
    if (wantThoughts && isStrictReasoning && reasoningEffort !== "none") {
      openaiOpts.reasoningSummary = "auto";
    }
    if (usesOpenAiResponses) {
      // Custom Responses gateways generally cannot chain stored responses.
      openaiOpts.store = false;
    }
    if (Object.keys(openaiOpts).length === 0) return undefined;
    return { openai: openaiOpts };
  }

  switch (cfg.providerType) {
    case "google": {
      const isGemini25OrNewer =
        /gemini-(2\.5|[3-9])/.test(cfg.model.toLowerCase()) ||
        cfg.model.toLowerCase().includes("thinking");
      if (reasoningEffort === "none" || thinkingBudget === 0) {
        return {
          google: {
            thinkingConfig: {
              thinkingBudget: 0,
              includeThoughts: false,
            },
          },
        };
      }
      if (hasBudget) {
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
        return {
          google: {
            thinkingConfig: {
              thinkingLevel: reasoningEffort,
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
      if (!hasEffort) return undefined;
      const key = getOpenAICompatibleProviderKey(cfg.name);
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
  frequencyPenalty?: number;
  presencePenalty?: number;
  seed?: number;
  providerOptions?: AiSdkProviderOptions;
} {
  const opts = cfg.options ?? DEFAULT_PROVIDER_OPTIONS;
  const effectiveEffort = overrides?.reasoningEffort ?? opts.reasoningEffort;
  const effectiveBudget =
    overrides?.thinkingBudget !== undefined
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
    frequencyPenalty?: number;
    presencePenalty?: number;
    seed?: number;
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

export function getEffectiveTimeoutMs(
  cfg: Pick<ProviderRuntimeOptionSource, "options"> | null | undefined,
  fallbackMs: number
): number {
  const configured = cfg?.options?.timeoutMs;
  if (
    typeof configured === "number" &&
    Number.isFinite(configured) &&
    configured >= 5_000 &&
    configured <= 300_000
  ) {
    return configured;
  }
  return fallbackMs;
}
