/**
 * Client-safe types, catalogs & parsers for AI Per-Task Routing,
 * Fallback Chain, Diagnostics & Experimental Feature Flags.
 */

import {
  aiTaskRegistry,
  listAiTasksSorted,
  mergeTaskOverrideLayers,
  type AiTaskCapabilityOverride,
  type AiTaskConfigOverride,
  type AiTaskCoreRole,
  type AiTaskDescriptor,
  type AiTaskId,
  type AiTaskOpenAiApiMode,
  type AiTaskParamValue,
  type AiTaskReasoningEffort,
  type AiTaskRoutingMap,
} from "@/core";
import {
  AI_PARAM_LIMITS,
  sanitizeCustomBody,
  sanitizeCustomHeaders,
  sanitizeCustomQueryParams,
} from "@/lib/ai/provider-options-schema";
import { ensureBuiltinAiTasksRegistered } from "./ai-tasks";

ensureBuiltinAiTasksRegistered();

export type {
  AiTaskCapabilityOverride,
  AiTaskConfigOverride,
  AiTaskCoreRole,
  AiTaskDescriptor,
  AiTaskId,
  AiTaskOpenAiApiMode,
  AiTaskParamValue,
  AiTaskReasoningEffort,
  AiTaskRoutingMap,
};

/** @deprecated Alias kept for backward compatibility. Prefer `AiTaskCoreRole`. */
export type AiCoreRole = AiTaskCoreRole;

/** @deprecated Alias kept for backward compatibility. Prefer `AiTaskConfigOverride`. */
export type AiTaskRoutingEntry = AiTaskConfigOverride;

/**
 * Live catalog view backed by `aiTaskRegistry`.
 * Automatically reflects both built-in tasks and any dynamically registered plugins.
 */
export const AI_TASK_CATALOG: readonly AiTaskDescriptor[] = new Proxy(
  [] as AiTaskDescriptor[],
  {
    get(_target, prop, receiver) {
      const list = listAiTasksSorted();
      if (prop === "length") return list.length;
      if (prop === Symbol.iterator) return list[Symbol.iterator].bind(list);
      const value = Reflect.get(list, prop, list);
      if (typeof value === "function") return value.bind(list);
      return value ?? Reflect.get(_target, prop, receiver);
    },
    has(_target, prop) {
      return prop in listAiTasksSorted();
    },
    ownKeys() {
      return Reflect.ownKeys(listAiTasksSorted());
    },
    getOwnPropertyDescriptor(_target, prop) {
      return Object.getOwnPropertyDescriptor(listAiTasksSorted(), prop);
    },
  }
);

const VALID_REASONING_EFFORTS = new Set<AiTaskReasoningEffort>([
  "auto",
  "none",
  "minimal",
  "low",
  "medium",
  "high",
]);

const VALID_CAPABILITY_OVERRIDES = new Set<AiTaskCapabilityOverride>([
  "auto",
  "enabled",
  "disabled",
]);

const VALID_OPENAI_API_MODES = new Set<AiTaskOpenAiApiMode>([
  "auto",
  "chat",
  "responses",
]);

function clampNumber(
  raw: unknown,
  min: number,
  max: number,
  options?: { integer?: boolean; roundDecimals?: number }
): number | undefined {
  if (raw === null || raw === undefined || raw === "") return undefined;
  const num = Number(raw);
  if (!Number.isFinite(num)) return undefined;
  const clamped = Math.min(max, Math.max(min, num));
  if (options?.integer) return Math.round(clamped);
  if (options?.roundDecimals !== undefined) {
    const factor = 10 ** options.roundDecimals;
    return Math.round(clamped * factor) / factor;
  }
  return clamped;
}

function sanitizeTaskParams(
  raw: unknown,
  descriptor: AiTaskDescriptor
): Record<string, AiTaskParamValue> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const specs = descriptor.taskParams;
  if (!specs || specs.length === 0) return undefined;
  const specMap = new Map(specs.map((s) => [s.key, s]));
  const out: Record<string, AiTaskParamValue> = {};

  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const spec = specMap.get(key);
    if (!spec || val === undefined || val === null) continue;
    if (spec.type === "boolean") {
      if (typeof val === "boolean") out[key] = val;
      else if (val === "true" || val === "false") out[key] = val === "true";
    } else if (spec.type === "number") {
      const n = Number(val);
      if (!Number.isFinite(n)) continue;
      const min = spec.min ?? -1e9;
      const max = spec.max ?? 1e9;
      out[key] = Math.min(max, Math.max(min, n));
    } else if (spec.type === "enum") {
      const str = String(val);
      if (spec.options?.some((o) => o.value === str)) out[key] = str;
    } else if (spec.type === "string") {
      const str = String(val).trim().slice(0, 500);
      if (str) out[key] = str;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeTrimmedString(raw: unknown, maxLen: number): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed ? trimmed.slice(0, maxLen) : undefined;
}

function sanitizeCapabilityOverride(
  raw: unknown
): AiTaskCapabilityOverride | undefined {
  if (
    typeof raw === "string" &&
    VALID_CAPABILITY_OVERRIDES.has(raw as AiTaskCapabilityOverride) &&
    raw !== "auto"
  ) {
    return raw as AiTaskCapabilityOverride;
  }
  return undefined;
}

function applySamplingOverrides(
  rec: Record<string, unknown>,
  entry: AiTaskConfigOverride
): void {
  const temp = clampNumber(rec.temperature, 0, 2, { roundDecimals: 2 });
  if (temp !== undefined) entry.temperature = temp;

  if (rec.maxTokens !== null && rec.maxTokens !== undefined && rec.maxTokens !== "") {
    const tokens = Number(rec.maxTokens);
    if (Number.isFinite(tokens) && tokens >= AI_PARAM_LIMITS.MIN_MAX_TOKENS) {
      entry.maxTokens = Math.min(AI_PARAM_LIMITS.MAX_MAX_TOKENS, Math.round(tokens));
    }
  }

  const topP = clampNumber(rec.topP, 0, 1, { roundDecimals: 3 });
  if (topP !== undefined) entry.topP = topP;

  const topK = clampNumber(rec.topK, 0, 1000, { integer: true });
  if (topK !== undefined) entry.topK = topK;

  const freqPen = clampNumber(rec.frequencyPenalty, -2, 2, { roundDecimals: 2 });
  if (freqPen !== undefined) entry.frequencyPenalty = freqPen;

  const presPen = clampNumber(rec.presencePenalty, -2, 2, { roundDecimals: 2 });
  if (presPen !== undefined) entry.presencePenalty = presPen;

  const seed = clampNumber(rec.seed, 0, 2147483647, { integer: true });
  if (seed !== undefined) entry.seed = seed;

  if (Array.isArray(rec.stopSequences)) {
    const cleanStops = Array.from(
      new Set(
        rec.stopSequences
          .filter((s): s is string => typeof s === "string")
          .map((s) => s.trim().slice(0, 200))
          .filter(Boolean)
      )
    ).slice(0, 8);
    if (cleanStops.length > 0) entry.stopSequences = cleanStops;
  }
}

function applyReasoningAndReliabilityOverrides(
  rec: Record<string, unknown>,
  entry: AiTaskConfigOverride
): void {
  if (
    typeof rec.reasoningEffort === "string" &&
    VALID_REASONING_EFFORTS.has(rec.reasoningEffort as AiTaskReasoningEffort)
  ) {
    entry.reasoningEffort = rec.reasoningEffort as AiTaskReasoningEffort;
  }
  const thinkingBudget = clampNumber(
    rec.thinkingBudget,
    AI_PARAM_LIMITS.MIN_THINKING_BUDGET,
    AI_PARAM_LIMITS.MAX_THINKING_BUDGET,
    { integer: true }
  );
  if (thinkingBudget !== undefined) entry.thinkingBudget = thinkingBudget;

  if (typeof rec.includeThoughts === "boolean") {
    entry.includeThoughts = rec.includeThoughts;
  }

  if (rec.timeoutMs === 0 || rec.timeoutMs === "0") {
    entry.timeoutMs = 0;
  } else {
    const timeoutMs = clampNumber(rec.timeoutMs, 5_000, 3_600_000, { integer: true });
    if (timeoutMs !== undefined) entry.timeoutMs = timeoutMs;
  }

  const maxRetries = clampNumber(rec.maxRetries, 0, 5, { integer: true });
  if (maxRetries !== undefined) entry.maxRetries = maxRetries;

  if (Array.isArray(rec.fallbackChain)) {
    const seen = new Set<string>();
    const chain: string[] = [];
    for (const item of rec.fallbackChain) {
      if (typeof item !== "string") continue;
      const trimmed = item.trim().slice(0, 120);
      if (!trimmed || seen.has(trimmed)) continue;
      seen.add(trimmed);
      chain.push(trimmed);
      if (chain.length >= 10) break;
    }
    if (chain.length > 0) entry.fallbackChain = chain;
  }

  const repairProviderId = sanitizeTrimmedString(rec.repairProviderId, 120);
  if (repairProviderId) entry.repairProviderId = repairProviderId;
  const repairModel = sanitizeTrimmedString(rec.repairModel, 200);
  if (repairModel) entry.repairModel = repairModel;
}

function applyExpertOverrides(
  rec: Record<string, unknown>,
  entry: AiTaskConfigOverride
): void {
  const visionOverride = sanitizeCapabilityOverride(rec.supportsVisionOverride);
  if (visionOverride) entry.supportsVisionOverride = visionOverride;

  const structuredOverride = sanitizeCapabilityOverride(
    rec.supportsStructuredOutputOverride
  );
  if (structuredOverride) entry.supportsStructuredOutputOverride = structuredOverride;

  const reasoningOverride = sanitizeCapabilityOverride(rec.isReasoningModelOverride);
  if (reasoningOverride) entry.isReasoningModelOverride = reasoningOverride;

  const contextWindow = clampNumber(
    rec.contextWindow,
    AI_PARAM_LIMITS.MIN_CONTEXT_WINDOW,
    AI_PARAM_LIMITS.MAX_CONTEXT_WINDOW,
    { integer: true }
  );
  if (contextWindow !== undefined) entry.contextWindow = contextWindow;

  if (
    typeof rec.openaiApiMode === "string" &&
    VALID_OPENAI_API_MODES.has(rec.openaiApiMode as AiTaskOpenAiApiMode) &&
    rec.openaiApiMode !== "auto"
  ) {
    entry.openaiApiMode = rec.openaiApiMode as AiTaskOpenAiApiMode;
  }

  if (rec.customHeaders && typeof rec.customHeaders === "object") {
    const cleanHeaders = sanitizeCustomHeaders(rec.customHeaders as Record<string, string>);
    if (Object.keys(cleanHeaders).length > 0) entry.customHeaders = cleanHeaders;
  }
  if (rec.customBody && typeof rec.customBody === "object") {
    const cleanBody = sanitizeCustomBody(rec.customBody as Record<string, unknown>);
    if (Object.keys(cleanBody).length > 0) entry.customBody = cleanBody;
  }
  if (rec.customQueryParams && typeof rec.customQueryParams === "object") {
    const cleanQuery = sanitizeCustomQueryParams(
      rec.customQueryParams as Record<string, string>
    );
    if (Object.keys(cleanQuery).length > 0) entry.customQueryParams = cleanQuery;
  }
}

function sanitizeTaskOverrideEntry(
  raw: unknown,
  descriptor: AiTaskDescriptor
): AiTaskConfigOverride | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const entry: AiTaskConfigOverride = {};

  const providerId = sanitizeTrimmedString(rec.providerId, 120);
  if (providerId) entry.providerId = providerId;
  const model = sanitizeTrimmedString(rec.model, 200);
  if (model) entry.model = model;
  const presetId = sanitizeTrimmedString(rec.presetId, 64);
  if (presetId) entry.presetId = presetId;

  applySamplingOverrides(rec, entry);
  applyReasoningAndReliabilityOverrides(rec, entry);

  const systemPromptPrefix = sanitizeTrimmedString(rec.systemPromptPrefix, 2000);
  if (systemPromptPrefix) entry.systemPromptPrefix = systemPromptPrefix;
  const promptTemplate = sanitizeTrimmedString(rec.promptTemplate, 6000);
  if (promptTemplate) entry.promptTemplate = promptTemplate;
  const taskParams = sanitizeTaskParams(rec.taskParams, descriptor);
  if (taskParams) entry.taskParams = taskParams;

  applyExpertOverrides(rec, entry);

  return Object.keys(entry).length > 0 ? entry : null;
}

export function parseTaskOverride(
  descriptor: AiTaskDescriptor,
  raw: unknown
): AiTaskConfigOverride {
  return sanitizeTaskOverrideEntry(raw, descriptor) ?? {};
}

export function parseAiTaskRouting(raw: string | undefined): AiTaskRoutingMap {
  ensureBuiltinAiTasksRegistered();
  if (!raw || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: AiTaskRoutingMap = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      const descriptor = aiTaskRegistry.get(key);
      if (!descriptor) continue;
      const entry = sanitizeTaskOverrideEntry(val, descriptor);
      if (entry) {
        out[key as AiTaskId] = entry;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function mergedSettingJson(
  key: "aiTaskRouting" | "promptTemplateOverrides",
  globalRaw?: string,
  courseRaw?: string,
  documentRaw?: string
): string {
  ensureBuiltinAiTasksRegistered();
  if (key === "promptTemplateOverrides") {
    const parseLayer = (raw?: string): Record<string, string> => {
      if (!raw || !raw.trim()) return {};
      try {
        const obj = JSON.parse(raw);
        if (!obj || typeof obj !== "object" || Array.isArray(obj)) return {};
        const out: Record<string, string> = {};
        for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
          if (aiTaskRegistry.get(k)?.promptTemplate && typeof v === "string" && v.trim()) {
            out[k] = v.trim().slice(0, 6000);
          }
        }
        return out;
      } catch {
        return {};
      }
    };
    return JSON.stringify({
      ...parseLayer(globalRaw),
      ...parseLayer(courseRaw),
      ...parseLayer(documentRaw),
    });
  }

  const g = parseAiTaskRouting(globalRaw);
  const c = parseAiTaskRouting(courseRaw);
  const d = parseAiTaskRouting(documentRaw);
  const ids = new Set<string>([
    ...Object.keys(g),
    ...Object.keys(c),
    ...Object.keys(d),
  ]);
  const out: AiTaskRoutingMap = {};
  for (const id of ids) {
    const { merged, hasAnyOverride } = mergeTaskOverrideLayers({
      global: g[id],
      course: c[id],
      document: d[id],
    });
    if (hasAnyOverride) out[id] = merged;
  }
  return JSON.stringify(out);
}

export {
  EXPERIMENTAL_FLAG_CATALOG,
  estimateRequestCostUsd,
  getDefaultExperimentalFlags,
  parseAiFallbackChain,
  parseExperimentalFlags,
  redactSecretsInText,
  type ExperimentalFlagDescriptor,
  type ExperimentalFlagsMap,
} from "./ai-routing-utils";
