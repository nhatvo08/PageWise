import {
  aiTaskRegistry,
  getTaskDefaultParams,
  mergeTaskOverrideLayers,
  type AiTaskConfigOverride,
  type AiTaskDescriptor,
  type AiTaskFieldSource,
  type AiTaskId,
  type AiTaskParamValue,
} from "@/core";
import {
  getActiveChatProvider,
  getActiveEmbeddingProvider,
  getActiveFastProvider,
  getActiveVisionProvider,
  getProviderById,
  type ResolvedProviderConfig,
} from "@/lib/ai/provider-factory";
import { ensureBuiltinAiTasksRegistered } from "./ai-tasks";
import { enforcePrivacyBoundaryForAiTask } from "@/features/sovereignty/server";
import { enforceAiGovernanceForTask } from "./ai-governance-enforcer";
import { parseAiFallbackChain, parseAiTaskRouting } from "./ai-routing-types";
import {
  createAiTaskStreamTelemetry,
  executeTask,
  type AiTaskAttempt,
} from "./ai-task-execution";
import { bindTaskModels } from "./ai-task-models";
import {
  adjustProviderModelForRole,
  defaultTemplateVars,
  patchEffectiveProviderConfig,
  resolveFallbackChainFromIds,
} from "./ai-task-resolve-helpers";
import {
  getRawGlobalSettingsMap,
  getScopeOverridesMap,
  getStoredGlobalOverridesMap,
  resolveSetting,
} from "./hub-service";
import {
  getDefaultPromptTemplate,
  parsePromptTemplateOverrides,
  renderPromptTemplate,
} from "./prompt-template-types";
import { parseAppSettingsRecord } from "./types";

ensureBuiltinAiTasksRegistered();

export { createAiTaskStreamTelemetry, type AiTaskAttempt };

export interface AiTaskContext {
  courseId?: string | null;
  documentId?: string | null;
  scope?: "global" | "course" | "document";
  scopeId?: string;
  explicitProviderId?: string | null;
  explicitModel?: string | null;
  draftOverride?: AiTaskConfigOverride | Record<string, unknown> | null;
  locale?: "vi" | "en";
  signal?: AbortSignal;
}

export type AiTaskRuntimeContext = AiTaskContext;

export interface ResolvedAiTaskPrompt {
  raw: string;
  isOverridden: boolean;
  source: AiTaskFieldSource;
  render: (variables?: Partial<Record<string, string>>) => string;
}

export interface ResolvedAiTaskRuntime {
  taskId: AiTaskId;
  task: AiTaskDescriptor;
  descriptor: AiTaskDescriptor;
  context: AiTaskContext;
  config: ResolvedProviderConfig | null;
  source: "task-override" | "role-default" | "explicit";
  override: AiTaskConfigOverride;
  fieldSources: Record<string, AiTaskFieldSource>;
  fallbackProviders: ResolvedProviderConfig[];
  repairConfig: ResolvedProviderConfig | null;
  maxRetries: number;
  timeoutMs: number;
  includeThoughts?: boolean;
  taskParams: Record<string, AiTaskParamValue>;
  promptTemplate: ResolvedAiTaskPrompt;
  scope: string;
  scopeId: string;
}

function getFallbackDescriptor(taskId: AiTaskId): AiTaskDescriptor {
  return {
    id: taskId,
    group: "chat",
    order: 999,
    labelVi: String(taskId),
    labelEn: String(taskId),
    descVi: "",
    descEn: "",
    defaultRole: "chat",
    kind: "text",
    scopes: ["global", "course", "document"],
    capabilities: { supportsFallback: true },
  };
}

function resolveRoleDefaultProvider(
  role: AiTaskDescriptor["defaultRole"]
): ResolvedProviderConfig | null {
  if (role === "embedding") return getActiveEmbeddingProvider();
  if (role === "fast") return getActiveFastProvider();
  if (role === "vision") return getActiveVisionProvider();
  return getActiveChatProvider();
}

function normalizeContext(context?: AiTaskContext): AiTaskContext {
  if (!context) return {};
  const courseId =
    context.courseId ||
    (context.scope === "course" ? context.scopeId : undefined) ||
    undefined;
  const documentId =
    context.documentId ||
    (context.scope === "document" ? context.scopeId : undefined) ||
    undefined;
  return { ...context, courseId, documentId };
}

function readLayeredTaskOverrides(taskId: AiTaskId, context: AiTaskContext) {
  const globalStored = getStoredGlobalOverridesMap();
  const courseStored = context.courseId
    ? getScopeOverridesMap("course", context.courseId)
    : undefined;
  const docStored = context.documentId
    ? getScopeOverridesMap("document", context.documentId)
    : undefined;

  return {
    global: parseAiTaskRouting(globalStored.aiTaskRouting)[taskId],
    course: courseStored ? parseAiTaskRouting(courseStored.aiTaskRouting)[taskId] : undefined,
    document: docStored ? parseAiTaskRouting(docStored.aiTaskRouting)[taskId] : undefined,
    legacyPrompt: {
      global: parsePromptTemplateOverrides(globalStored.promptTemplateOverrides)[taskId],
      course: courseStored
        ? parsePromptTemplateOverrides(courseStored.promptTemplateOverrides)[taskId]
        : undefined,
      document: docStored
        ? parsePromptTemplateOverrides(docStored.promptTemplateOverrides)[taskId]
        : undefined,
    },
  };
}

function combinePromptLayer(
  routing?: AiTaskConfigOverride,
  legacyPrompt?: string
): AiTaskConfigOverride | undefined {
  if (!routing && !legacyPrompt) return undefined;
  if (routing?.promptTemplate || !legacyPrompt) return routing;
  return { ...(routing ?? {}), promptTemplate: legacyPrompt };
}

function mergeTaskRuntimeLayers(
  taskId: AiTaskId,
  context: AiTaskContext,
  layers: ReturnType<typeof readLayeredTaskOverrides>
) {
  const baseMerge = mergeTaskOverrideLayers({
    global: combinePromptLayer(layers.global, layers.legacyPrompt.global),
    course: combinePromptLayer(layers.course, layers.legacyPrompt.course),
    document: combinePromptLayer(layers.document, layers.legacyPrompt.document),
  });
  const merged: AiTaskConfigOverride = { ...baseMerge.merged };
  const fieldSources: Record<string, AiTaskFieldSource> = { ...baseMerge.fieldSources };

  if (context.draftOverride && Object.keys(context.draftOverride).length > 0) {
    const parsedDraft = parseAiTaskRouting(
      JSON.stringify({ [taskId]: context.draftOverride })
    )[taskId];
    if (parsedDraft) {
      const draftMerge = mergeTaskOverrideLayers({ global: merged, document: parsedDraft });
      Object.assign(merged, draftMerge.merged);
      for (const [k, src] of Object.entries(draftMerge.fieldSources)) {
        if (src === "document") fieldSources[k] = "explicit";
      }
    }
  }
  return { merged, fieldSources, hasAnyOverride: baseMerge.hasAnyOverride };
}

function resolveBaseProvider(
  context: AiTaskContext,
  descriptor: AiTaskDescriptor,
  merged: AiTaskConfigOverride,
  fieldSources: Record<string, AiTaskFieldSource>
): { base: ResolvedProviderConfig | null; providerSource: AiTaskFieldSource } {
  if (context.explicitProviderId) {
    const specific = getProviderById(context.explicitProviderId);
    if (specific && !specific.decryptError) {
      fieldSources.providerId = "explicit";
      return {
        base: adjustProviderModelForRole(specific, descriptor.defaultRole),
        providerSource: "explicit",
      };
    }
  }
  if (merged.providerId) {
    const specific = getProviderById(merged.providerId);
    if (specific && !specific.decryptError) {
      const providerSource = fieldSources.providerId ?? "global";
      fieldSources.providerId = providerSource;
      return {
        base: adjustProviderModelForRole(specific, descriptor.defaultRole),
        providerSource,
      };
    }
  }
  fieldSources.providerId = "role";
  return {
    base: resolveRoleDefaultProvider(descriptor.defaultRole),
    providerSource: "role",
  };
}

function resolveRepairConfig(
  taskId: AiTaskId,
  descriptor: AiTaskDescriptor,
  merged: AiTaskConfigOverride,
  effectiveConfig: ResolvedProviderConfig | null,
  options?: { skipRepairRecursion?: boolean }
): ResolvedProviderConfig | null {
  if (merged.repairProviderId || merged.repairModel) {
    const repBase = merged.repairProviderId
      ? getProviderById(merged.repairProviderId)
      : getActiveFastProvider(effectiveConfig?.id) ?? effectiveConfig;
    if (!repBase || repBase.decryptError) return null;
    return {
      ...repBase,
      ...(merged.repairModel ? { model: merged.repairModel } : {}),
    };
  }
  if (
    !options?.skipRepairRecursion &&
    taskId !== "structuredRepair" &&
    descriptor.capabilities.supportsRepairModel
  ) {
    const specialist = resolveAiTaskRuntime("structuredRepair", undefined, {
      skipRepairRecursion: true,
    });
    return specialist.config ?? getActiveFastProvider(effectiveConfig?.id) ?? effectiveConfig;
  }
  return getActiveFastProvider(effectiveConfig?.id) ?? effectiveConfig;
}

function resolveEffectiveTimeoutMs(
  descriptor: AiTaskDescriptor,
  merged: AiTaskConfigOverride,
  effectiveConfig: ResolvedProviderConfig | null,
  globalSettings: ReturnType<typeof parseAppSettingsRecord>,
  fieldSources: Record<string, AiTaskFieldSource>
): number {
  const recTimeoutMs =
    descriptor.recommendedDefaults?.timeoutMs ??
    (descriptor.recommendedDefaults?.timeoutSec
      ? descriptor.recommendedDefaults.timeoutSec * 1000
      : undefined);
  const globalTimeoutMs = globalSettings.aiRequestTimeoutSec * 1000;
  const timeoutMs =
    typeof merged.timeoutMs === "number"
      ? merged.timeoutMs
      : typeof effectiveConfig?.options.timeoutMs === "number"
        ? effectiveConfig.options.timeoutMs
        : globalTimeoutMs === 0
          ? 0
          : recTimeoutMs
            ? Math.max(globalTimeoutMs, recTimeoutMs)
            : globalTimeoutMs;
  if (!fieldSources.timeoutMs || fieldSources.timeoutMs === "default") {
    fieldSources.timeoutMs =
      typeof effectiveConfig?.options.timeoutMs === "number"
        ? "provider"
        : "global";
  }
  return timeoutMs;
}

function applyExtendedTimeout(
  timeoutMs: number,
  effectiveConfig: ResolvedProviderConfig | null,
  fallbackProviders: ResolvedProviderConfig[]
): ResolvedProviderConfig | null {
  if (timeoutMs !== 0 && timeoutMs <= 300_000) return effectiveConfig;
  const nextConfig =
    effectiveConfig && effectiveConfig.options.timeoutMs !== timeoutMs
      ? {
          ...effectiveConfig,
          options: { ...effectiveConfig.options, timeoutMs },
        }
      : effectiveConfig;
  for (let i = 0; i < fallbackProviders.length; i++) {
    const fb = fallbackProviders[i];
    if (fb.options.timeoutMs == null) {
      fallbackProviders[i] = {
        ...fb,
        options: { ...fb.options, timeoutMs },
      };
    }
  }
  return nextConfig;
}

function buildResolvedPromptTemplate(
  taskId: AiTaskId,
  descriptor: AiTaskDescriptor,
  merged: AiTaskConfigOverride,
  fieldSources: Record<string, AiTaskFieldSource>,
  globalSettings: ReturnType<typeof parseAppSettingsRecord>,
  locale: "vi" | "en"
): ResolvedAiTaskPrompt {
  const baseVars = defaultTemplateVars(globalSettings, locale);
  const promptRaw =
    merged.promptTemplate ??
    (descriptor.promptTemplate ? getDefaultPromptTemplate(taskId, locale) : "");
  const isPromptOverridden = Boolean(merged.promptTemplate);
  const promptSource: AiTaskFieldSource = isPromptOverridden
    ? fieldSources.promptTemplate ?? "global"
    : "default";
  fieldSources.promptTemplate = promptSource;
  return {
    raw: promptRaw,
    isOverridden: isPromptOverridden,
    source: promptSource,
    render: (variables) =>
      promptRaw ? renderPromptTemplate(promptRaw, { ...baseVars, ...(variables ?? {}) }) : "",
  };
}

/**
 * Resolves the complete effective AI provider, model, sampling, reasoning,
 * fallback chain, repair model, prompt template, and feature taskParams for
 * any registered AI task across Global -> Course -> Document -> Explicit layers,
 * and binds AI SDK model middleware (`taskBinding`) onto `config`.
 */
export function resolveAiTaskRuntime(
  taskId: AiTaskId,
  rawContext?: AiTaskContext,
  options?: { skipRepairRecursion?: boolean; skipGovernance?: boolean }
): ResolvedAiTaskRuntime {
  ensureBuiltinAiTasksRegistered();
  const context = normalizeContext(rawContext);
  const descriptor = aiTaskRegistry.get(taskId) ?? getFallbackDescriptor(taskId);
  const layers = readLayeredTaskOverrides(taskId, context);
  const { merged, fieldSources, hasAnyOverride } = mergeTaskRuntimeLayers(
    taskId,
    context,
    layers
  );

  const globalSettings = parseAppSettingsRecord(getRawGlobalSettingsMap());
  const locale = context.locale ?? "vi";
  const { base, providerSource } = resolveBaseProvider(
    context,
    descriptor,
    merged,
    fieldSources
  );

  let effectiveConfig = base
    ? patchEffectiveProviderConfig({
        base,
        descriptor,
        merged,
        fieldSources,
        providerSource,
        explicitModel: context.explicitModel,
      })
    : null;

  const globalFallbackIds = parseAiFallbackChain(resolveSetting("aiFallbackChain").value);
  const combinedFallbackIds = [...(merged.fallbackChain ?? []), ...globalFallbackIds];
  if (!fieldSources.fallbackChain) {
    fieldSources.fallbackChain = globalFallbackIds.length > 0 ? "global" : "default";
  }
  const fallbackProviders =
    descriptor.capabilities.supportsFallback === false
      ? []
      : resolveFallbackChainFromIds(combinedFallbackIds, effectiveConfig?.id);

  const repairConfig = resolveRepairConfig(
    taskId,
    descriptor,
    merged,
    effectiveConfig,
    options
  );
  const privacyEnforced = enforcePrivacyBoundaryForAiTask({
    documentId: context.documentId, courseId: context.courseId, locale,
    config: effectiveConfig, fallbackProviders, repairConfig,
  });
  const govEnforced = enforceAiGovernanceForTask({
    locale, config: privacyEnforced.config, fallbackProviders: privacyEnforced.fallbackProviders,
    repairConfig: privacyEnforced.repairConfig, fastProvider: getActiveFastProvider(privacyEnforced.config?.id),
    skipGovernance: options?.skipGovernance || options?.skipRepairRecursion,
  });
  effectiveConfig = govEnforced.config;
  const scopedFallbackProviders = govEnforced.fallbackProviders;
  const scopedRepairConfig = govEnforced.repairConfig;
  const maxRetries = typeof merged.maxRetries === "number" ? merged.maxRetries : globalSettings.aiMaxRetries;
  if (!fieldSources.maxRetries) fieldSources.maxRetries = "global";
  const timeoutMs = resolveEffectiveTimeoutMs(descriptor, merged, effectiveConfig, globalSettings, fieldSources);
  effectiveConfig = applyExtendedTimeout(timeoutMs, effectiveConfig, scopedFallbackProviders);

  const defaultParams = getTaskDefaultParams(descriptor);
  const taskParams: Record<string, AiTaskParamValue> = {
    ...defaultParams,
    ...(merged.taskParams ?? {}),
  };
  for (const key of Object.keys(defaultParams)) {
    if (!fieldSources[`taskParams.${key}`]) fieldSources[`taskParams.${key}`] = "default";
  }

  const promptTemplate = buildResolvedPromptTemplate(
    taskId,
    descriptor,
    merged,
    fieldSources,
    globalSettings,
    locale
  );
  const source: ResolvedAiTaskRuntime["source"] =
    providerSource === "explicit" || fieldSources.model === "explicit"
      ? "explicit"
      : hasAnyOverride
        ? "task-override"
        : "role-default";

  const runtime: ResolvedAiTaskRuntime = {
    taskId,
    task: descriptor,
    descriptor,
    context,
    config: effectiveConfig,
    source,
    override: merged,
    fieldSources,
    fallbackProviders: scopedFallbackProviders,
    repairConfig: scopedRepairConfig,
    maxRetries,
    timeoutMs,
    includeThoughts: merged.includeThoughts,
    taskParams,
    promptTemplate,
    scope: context.documentId ? "document" : context.courseId ? "course" : "global",
    scopeId: context.documentId || context.courseId || "",
  };

  if (runtime.config) {
    runtime.config = { ...runtime.config, taskBinding: bindTaskModels(runtime) };
  }
  return runtime;
}

export async function runAiTaskWithFallback<T>(
  taskId: AiTaskId,
  context: AiTaskContext,
  executor: (attempt: AiTaskAttempt) => PromiseLike<T>
): Promise<T> {
  const runtime = resolveAiTaskRuntime(taskId, context);
  return executeTask(runtime, executor, context.signal);
}
