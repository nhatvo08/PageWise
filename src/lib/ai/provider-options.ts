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

export const MAX_CUSTOM_BODY_BYTES = 16 * 1024;
export const MAX_CUSTOM_BODY_KEYS = 50;
export const MAX_CUSTOM_QUERY_PARAMS = 20;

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
const QUERY_PARAM_NAME_REGEX = /^[A-Za-z0-9_.~-]+$/;
// Request-shaping fields owned by the application / AI SDK. Overriding them
// through a raw body override would break streaming, conversations, or tools.
const FORBIDDEN_BODY_KEYS = new Set([
  "model",
  "messages",
  "input",
  "contents",
  "system",
  "systeminstruction",
  "instructions",
  "stream",
  "tools",
  "tool_choice",
  "functions",
  "function_call",
]);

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
  topK: z.number().int().min(0).max(1000).nullable().optional().default(null),
  stopSequences: z
    .array(z.string().trim().min(1).max(200))
    .max(8)
    .optional()
    .default([]),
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
  customBody: z
    .record(z.string(), z.unknown())
    .optional()
    .default({}),
  customQueryParams: z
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
  topK: z.number().int().min(0).max(1000).nullable().optional(),
  stopSequences: z
    .array(z.string().trim().min(1).max(200))
    .max(8)
    .optional(),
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
  customBody: z.record(z.string(), z.unknown()).optional(),
  customQueryParams: z.record(z.string(), z.string()).optional(),
  openaiApiMode: z.enum(["auto", "chat", "responses"]).optional(),
  systemPromptPrefix: z.string().max(2000).optional(),
});

export type AiProviderOptions = z.infer<typeof aiProviderOptionsSchema>;

export const DEFAULT_PROVIDER_OPTIONS: AiProviderOptions = {
  topP: null,
  topK: null,
  stopSequences: [],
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
  customBody: {},
  customQueryParams: {},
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

function sanitizeJsonValue(
  value: unknown,
  depth: number
): unknown | undefined {
  if (depth > 6) return undefined;
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : undefined;
  }
  if (Array.isArray(value)) {
    const list: unknown[] = [];
    for (const item of value.slice(0, 100)) {
      const clean = sanitizeJsonValue(item, depth + 1);
      if (clean !== undefined) list.push(clean);
    }
    return list;
  }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const clean: Record<string, unknown> = {};
    let count = 0;
    for (const [rawKey, item] of Object.entries(record)) {
      if (count >= 100) break;
      const key = rawKey.trim();
      if (!key || key.length > 100) continue;
      const next = sanitizeJsonValue(item, depth + 1);
      if (next === undefined) continue;
      clean[key] = next;
      count++;
    }
    return clean;
  }
  return undefined;
}

/**
 * Optional raw request-body fields merged into JSON bodies sent by the AI SDK.
 * Core conversation/protocol fields are rejected so customization cannot
 * corrupt messages, streaming, or tool definitions.
 */
export function sanitizeCustomBody(
  input?: Record<string, unknown> | null
): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const clean: Record<string, unknown> = {};
  let count = 0;
  for (const [rawKey, rawValue] of Object.entries(input)) {
    if (count >= MAX_CUSTOM_BODY_KEYS) break;
    const key = rawKey.trim();
    if (
      !key ||
      key.length > 100 ||
      FORBIDDEN_BODY_KEYS.has(key.toLowerCase())
    ) {
      continue;
    }
    const value = sanitizeJsonValue(rawValue, 0);
    if (value === undefined) continue;
    clean[key] = value;
    if (JSON.stringify(clean).length > MAX_CUSTOM_BODY_BYTES) {
      delete clean[key];
      break;
    }
    count++;
  }
  return clean;
}

export function sanitizeCustomQueryParams(
  params?: Record<string, string> | null
): Record<string, string> {
  if (!params || typeof params !== "object") return {};
  const clean: Record<string, string> = {};
  let count = 0;
  for (const [rawKey, rawValue] of Object.entries(params)) {
    if (count >= MAX_CUSTOM_QUERY_PARAMS) break;
    const key = rawKey.trim();
    const value = String(rawValue ?? "")
      .replace(/[\r\n]/g, "")
      .trim()
      .slice(0, 1000);
    if (!key || !QUERY_PARAM_NAME_REGEX.test(key) || !value) continue;
    clean[key] = value;
    count++;
  }
  return clean;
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
    customBody: sanitizeCustomBody(parsed.data.customBody),
    customQueryParams: sanitizeCustomQueryParams(
      parsed.data.customQueryParams
    ),
    stopSequences: Array.from(new Set(parsed.data.stopSequences)),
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
  providerKey?: string;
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
  const usesOpenAiResponses =
    cfg.providerType === "openai-compatible" &&
    resolveOpenAiApiMode({
      providerType: cfg.providerType,
      options: cfg.options,
    }) === "responses";

  if (cfg.providerType === "openai" || usesOpenAiResponses) {
    const m = cfg.model.toLowerCase();
    const isStrictReasoning = isStrictOpenAiReasoningModel(cfg.model);
    const supportsNoneEffort = /gpt-5\.[1-9]|gpt-6/.test(m);
    if (!hasEffort && !isStrictReasoning && !usesOpenAiResponses) {
      return undefined;
    }
    const mappedEffort =
      reasoningEffort === "minimal" ? "low" : reasoningEffort;
    const openaiOpts: Record<string, string | boolean | number> = {};
    if (
      hasEffort &&
      (mappedEffort !== "none" || supportsNoneEffort) &&
      (isStrictReasoning || usesOpenAiResponses)
    ) {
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
