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

export const AI_TIMEOUT_UNLIMITED = 0;
export const AI_TIMEOUT_MIN_MS = 5_000;
export const AI_TIMEOUT_MAX_MS = 3_600_000;
export const AI_GLOBAL_TIMEOUT_MIN_SEC = 10;
export const AI_GLOBAL_TIMEOUT_MAX_SEC = 3_600;

const providerTimeoutMsSchema = z
  .number()
  .int()
  .refine(
    (v) =>
      v === AI_TIMEOUT_UNLIMITED ||
      (v >= AI_TIMEOUT_MIN_MS && v <= AI_TIMEOUT_MAX_MS),
    {
      message: `Timeout must be ${AI_TIMEOUT_UNLIMITED} (unlimited) or between ${AI_TIMEOUT_MIN_MS} and ${AI_TIMEOUT_MAX_MS} ms`,
    }
  );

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
  jsonRepair: z.enum(["standard", "strict"]).optional(),
  contextWindow: z
    .number()
    .int()
    .min(1024)
    .max(2_000_000)
    .nullable()
    .optional()
    .default(null),
  timeoutMs: providerTimeoutMsSchema.nullable().optional().default(null),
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
  jsonRepair: z.enum(["standard", "strict"]).optional(),
  contextWindow: z
    .number()
    .int()
    .min(1024)
    .max(2_000_000)
    .nullable()
    .optional(),
  timeoutMs: providerTimeoutMsSchema.nullable().optional(),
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
