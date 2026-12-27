/**
 * Declarative, client-safe AI Task Registry & layered deep-merge contracts.
 *
 * Zero DB/fs/feature/lib imports allowed in src/core/.
 */

import { createRegistry } from "../registry";
import {
  fuzzyMatchesQuery,
  type SettingEnumOption,
  type SettingScope,
  type SettingTier,
} from "../settings";

export type BuiltinAiTaskGroupId =
  | "chat"
  | "reader"
  | "study"
  | "courses"
  | "notes"
  | "media"
  | "rag";

export type AiTaskGroupId = BuiltinAiTaskGroupId | (string & {});

export type BuiltinAiTaskId =
  | "readerChat"
  | "standaloneChat"
  | "courseChat"
  | "courseDeepResearch"
  | "chatFollowups"
  | "chatCompaction"
  | "chatSubagent"
  | "quickAi"
  | "summary"
  | "tocExtraction"
  | "webDiscussionSummary"
  | "webAutoClassify"
  | "flashcards"
  | "flashcardAssist"
  | "quiz"
  | "quizGrading"
  | "mindmap"
  | "studyCoach"
  | "studioGenerate"
  | "studioAudio"
  | "courseOverview"
  | "noteAi"
  | "canvasAi"
  | "crossDocSynthesis"
  | "ocr"
  | "visionQa"
  | "videoAnalysis"
  | "speechTranscription"
  | "embedding"
  | "rerank"
  | "queryRewrite"
  | "structuredRepair";

export type AiTaskId = BuiltinAiTaskId | (string & {});

export type AiTaskCoreRole = "chat" | "fast" | "vision" | "embedding";

export type AiTaskKind = "text" | "stream" | "structured" | "vision" | "embedding";

export type AiTaskReasoningEffort =
  | "auto"
  | "none"
  | "minimal"
  | "low"
  | "medium"
  | "high";

export type AiTaskCapabilityOverride = "auto" | "enabled" | "disabled";

export type AiTaskOpenAiApiMode = "auto" | "chat" | "responses";

export type AiTaskParamValue = boolean | number | string;

export interface AiTaskGroupDescriptor {
  readonly id: AiTaskGroupId;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly descVi: string;
  readonly descEn: string;
  readonly icon: string;
  readonly order: number;
}

export interface AiTaskCapabilities {
  readonly supportsStreaming?: boolean;
  readonly supportsStructuredOutput?: boolean;
  readonly supportsReasoning?: boolean;
  readonly supportsVision?: boolean;
  readonly supportsTools?: boolean;
  readonly supportsFallback?: boolean;
  readonly supportsRepairModel?: boolean;
  readonly supportsPromptTemplate?: boolean;
}

export interface AiTaskRecommendedDefaults {
  readonly temperature?: number;
  readonly maxTokens?: number;
  readonly reasoningEffort?: AiTaskReasoningEffort;
  readonly timeoutSec?: number;
  readonly timeoutMs?: number;
}

export interface AiTaskParamDescriptor {
  readonly key: string;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly descVi: string;
  readonly descEn: string;
  readonly tier: SettingTier;
  readonly type: "boolean" | "number" | "enum" | "string";
  readonly defaultValue: AiTaskParamValue;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly unit?: string;
  readonly options?: readonly SettingEnumOption[];
}

export interface AiTaskPromptDescriptor {
  readonly variables: readonly string[];
  readonly structuredOutput: boolean;
  readonly defaultTemplateVi: string;
  readonly defaultTemplateEn: string;
}

export interface AiTaskDescriptor {
  readonly id: AiTaskId;
  readonly group: AiTaskGroupId;
  readonly order: number;
  readonly version?: number;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly descVi: string;
  readonly descEn: string;
  readonly keywords?: string;
  readonly defaultRole: AiTaskCoreRole;
  readonly kind: AiTaskKind;
  readonly scopes: readonly SettingScope[];
  readonly capabilities: AiTaskCapabilities;
  readonly recommendedDefaults?: AiTaskRecommendedDefaults;
  readonly promptTemplate?: AiTaskPromptDescriptor;
  readonly taskParams?: readonly AiTaskParamDescriptor[];
}

export interface AiTaskConfigOverride {
  // Basic
  providerId?: string;
  model?: string;
  presetId?: string;
  // Advanced — Sampling
  temperature?: number | null;
  maxTokens?: number | null;
  topP?: number | null;
  topK?: number | null;
  frequencyPenalty?: number | null;
  presencePenalty?: number | null;
  stopSequences?: string[];
  seed?: number | null;
  // Advanced — Reasoning / Thinking
  reasoningEffort?: AiTaskReasoningEffort;
  thinkingBudget?: number | null;
  includeThoughts?: boolean;
  // Advanced — Reliability, Fallback & Repair
  timeoutMs?: number | null;
  maxRetries?: number | null;
  fallbackChain?: string[];
  repairProviderId?: string;
  repairModel?: string;
  // Advanced — Prompt & Feature-specific params
  systemPromptPrefix?: string;
  promptTemplate?: string;
  taskParams?: Record<string, AiTaskParamValue>;
  // Expert — Capabilities, Protocol & Raw Request Overrides
  supportsVisionOverride?: AiTaskCapabilityOverride;
  supportsStructuredOutputOverride?: AiTaskCapabilityOverride;
  isReasoningModelOverride?: AiTaskCapabilityOverride;
  contextWindow?: number | null;
  openaiApiMode?: AiTaskOpenAiApiMode;
  customHeaders?: Record<string, string>;
  customBody?: Record<string, unknown>;
  customQueryParams?: Record<string, string>;
}

export type AiTaskRoutingMap = Partial<Record<AiTaskId, AiTaskConfigOverride>>;

export type AiTaskFieldSource =
  | "default"
  | "role"
  | "provider"
  | "global"
  | "course"
  | "document"
  | "explicit";

export type TaskSource = AiTaskFieldSource;

export interface MergedTaskOverrideResult {
  readonly merged: AiTaskConfigOverride;
  readonly fieldSources: Record<string, AiTaskFieldSource>;
  readonly hasAnyOverride: boolean;
}

export const aiTaskGroupRegistry = createRegistry<AiTaskGroupDescriptor>(
  "ai-task-groups",
  { allowOverride: true }
);

export const aiTaskRegistry = createRegistry<AiTaskDescriptor>("ai-tasks", {
  allowOverride: true,
});

/** Type-safe helper for features declaring an AI task descriptor. */
export function defineAiTask(descriptor: AiTaskDescriptor): AiTaskDescriptor {
  return descriptor;
}

export function listAiTaskGroupsSorted(): AiTaskGroupDescriptor[] {
  return [...aiTaskGroupRegistry.list()].sort((a, b) => a.order - b.order);
}

export function listAiTasksSorted(): AiTaskDescriptor[] {
  const groupOrder = new Map(
    aiTaskGroupRegistry.list().map((g) => [g.id, g.order])
  );
  return [...aiTaskRegistry.list()].sort((a, b) => {
    const ga = groupOrder.get(a.group) ?? 999;
    const gb = groupOrder.get(b.group) ?? 999;
    if (ga !== gb) return ga - gb;
    return a.order - b.order;
  });
}

export function listAiTasksByGroup(
  groupId: AiTaskGroupId
): AiTaskDescriptor[] {
  return [...aiTaskRegistry.filter((t) => t.group === groupId)].sort(
    (a, b) => a.order - b.order
  );
}

export function searchAiTasks(
  query: string,
  options?: {
    group?: AiTaskGroupId | "all";
    onlyModifiedMap?: AiTaskRoutingMap;
  }
): AiTaskDescriptor[] {
  const tasks = listAiTasksSorted();
  return tasks.filter((task) => {
    if (options?.group && options.group !== "all" && task.group !== options.group) {
      return false;
    }
    if (options?.onlyModifiedMap) {
      const entry = options.onlyModifiedMap[task.id];
      if (!entry || countTaskOverrideFields(entry) === 0) return false;
    }
    if (!query.trim()) return true;
    const group = aiTaskGroupRegistry.get(task.group);
    const haystack = [
      task.id,
      task.labelVi,
      task.labelEn,
      task.descVi,
      task.descEn,
      task.keywords ?? "",
      task.defaultRole,
      task.kind,
      group?.labelVi ?? "",
      group?.labelEn ?? "",
      ...(task.taskParams ?? []).flatMap((p) => [p.key, p.labelVi, p.labelEn]),
    ].join(" ");
    return fuzzyMatchesQuery(haystack, query);
  });
}

export function isMeaningfulOverrideValue(value: unknown): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") {
    return Object.keys(value as Record<string, unknown>).length > 0;
  }
  return true;
}

export function countTaskOverrideFields(
  override?: AiTaskConfigOverride | null
): number {
  if (!override) return 0;
  let count = 0;
  for (const [key, value] of Object.entries(override)) {
    if (key === "presetId") continue;
    if (key === "taskParams" && value && typeof value === "object") {
      count += Object.keys(value as Record<string, unknown>).length;
      continue;
    }
    if (isMeaningfulOverrideValue(value)) count += 1;
  }
  return count;
}

export function getTaskDefaultParams(
  descriptor?: AiTaskDescriptor | null
): Record<string, AiTaskParamValue> {
  const out: Record<string, AiTaskParamValue> = {};
  for (const param of descriptor?.taskParams ?? []) {
    out[param.key] = param.defaultValue;
  }
  return out;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function deepMergeRecordWithSources(
  base: Record<string, unknown>,
  incoming: Record<string, unknown>,
  prefix: string,
  source: AiTaskFieldSource,
  fieldSources: Record<string, AiTaskFieldSource>
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(incoming)) {
    if (v === undefined) continue;
    const path = `${prefix}.${k}`;
    if (isPlainRecord(v) && isPlainRecord(out[k])) {
      out[k] = deepMergeRecordWithSources(
        out[k] as Record<string, unknown>,
        v,
        path,
        source,
        fieldSources
      );
    } else if (isPlainRecord(v)) {
      out[k] = deepMergeRecordWithSources({}, v, path, source, fieldSources);
    } else {
      out[k] = Array.isArray(v) ? [...v] : v;
      fieldSources[path] = source;
    }
  }
  return out;
}

/**
 * Deep-merges per-task overrides across Global -> Course -> Document layers
 * field-by-field (including nested customBody & taskParams keys) so overriding
 * one parameter in a Course or Document never wipes out parent-layer overrides.
 */
export function mergeTaskOverrideLayers(layers: {
  global?: AiTaskConfigOverride | null;
  course?: AiTaskConfigOverride | null;
  document?: AiTaskConfigOverride | null;
}): MergedTaskOverrideResult {
  const merged: AiTaskConfigOverride = {};
  const fieldSources: Record<string, AiTaskFieldSource> = {};

  const applyLayer = (
    layer: AiTaskConfigOverride | null | undefined,
    source: "global" | "course" | "document"
  ) => {
    if (!layer) return;
    for (const [key, raw] of Object.entries(layer)) {
      if (!isMeaningfulOverrideValue(raw)) continue;
      if (key === "taskParams" && isPlainRecord(raw)) {
        const nextParams: Record<string, AiTaskParamValue> = {
          ...(merged.taskParams ?? {}),
        };
        for (const [pKey, pVal] of Object.entries(raw as Record<string, AiTaskParamValue>)) {
          if (pVal === undefined || pVal === null) continue;
          nextParams[pKey] = pVal;
          fieldSources[`taskParams.${pKey}`] = source;
        }
        if (Object.keys(nextParams).length > 0) {
          merged.taskParams = nextParams;
        }
        continue;
      }
      if (
        (key === "customHeaders" || key === "customQueryParams" || key === "customBody") &&
        isPlainRecord(raw)
      ) {
        const prevObj = isPlainRecord(merged[key])
          ? (merged[key] as Record<string, unknown>)
          : {};
        (merged as Record<string, unknown>)[key] = deepMergeRecordWithSources(
          prevObj,
          raw,
          key,
          source,
          fieldSources
        );
        fieldSources[key] = source;
        continue;
      }
      if (Array.isArray(raw)) {
        (merged as Record<string, unknown>)[key] = [...raw];
        fieldSources[key] = source;
        continue;
      }
      (merged as Record<string, unknown>)[key] = raw;
      fieldSources[key] = source;
    }
  };

  applyLayer(layers.global, "global");
  applyLayer(layers.course, "course");
  applyLayer(layers.document, "document");

  return {
    merged,
    fieldSources,
    hasAnyOverride: countTaskOverrideFields(merged) > 0,
  };
}

export const BASIC_OVERRIDE_KEYS = new Set([
  "providerId",
  "model",
  "presetId",
]);

export const ADVANCED_OVERRIDE_KEYS = new Set([
  "temperature",
  "maxTokens",
  "topP",
  "topK",
  "frequencyPenalty",
  "presencePenalty",
  "stopSequences",
  "seed",
  "reasoningEffort",
  "thinkingBudget",
  "includeThoughts",
  "timeoutMs",
  "maxRetries",
  "fallbackChain",
  "repairProviderId",
  "repairModel",
  "systemPromptPrefix",
  "promptTemplate",
]);

export const EXPERT_OVERRIDE_KEYS = new Set([
  "supportsVisionOverride",
  "supportsStructuredOutputOverride",
  "isReasoningModelOverride",
  "contextWindow",
  "openaiApiMode",
  "customHeaders",
  "customBody",
  "customQueryParams",
]);

export function countTaskOverridesByTier(
  override: AiTaskConfigOverride | null | undefined,
  descriptor?: AiTaskDescriptor | null
): { basic: number; advanced: number; expert: number } {
  const counts = { basic: 0, advanced: 0, expert: 0 };
  if (!override) return counts;

  for (const [key, value] of Object.entries(override)) {
    if (key === "presetId") continue;
    if (key === "taskParams" && isPlainRecord(value)) {
      const paramTier = new Map(
        (descriptor?.taskParams ?? []).map((p) => [p.key, p.tier])
      );
      for (const pKey of Object.keys(value)) {
        const tier = paramTier.get(pKey) ?? "advanced";
        counts[tier] += 1;
      }
      continue;
    }
    if (!isMeaningfulOverrideValue(value)) continue;
    if (BASIC_OVERRIDE_KEYS.has(key)) counts.basic += 1;
    else if (EXPERT_OVERRIDE_KEYS.has(key)) counts.expert += 1;
    else counts.advanced += 1;
  }
  return counts;
}
