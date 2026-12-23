import {
  getProviderById,
  type ResolvedProviderConfig,
} from "@/lib/ai/provider-factory";
import {
  parseAiFallbackChain,
  type AiTaskConfigOverride,
  type AiTaskId,
} from "./ai-routing-types";
import { resolveAiTaskRuntime } from "./ai-task-runtime";
import type { PromptTemplateTaskId } from "./prompt-template-types";
import { resolveSetting } from "./hub-service";

export interface TaskProviderResolution {
  config: ResolvedProviderConfig | null;
  source: "task-override" | "role-default";
  override?: AiTaskConfigOverride;
}

/**
 * Resolves the effective AI provider config for a specific PageWise task.
 * Precedence: deep-merged `aiTaskRouting[task]` (doc > course > global) -> core role default.
 */
export function resolveTaskProviderConfig(
  task: AiTaskId,
  context?: { courseId?: string; documentId?: string }
): TaskProviderResolution {
  const runtime = resolveAiTaskRuntime(task, context);
  return {
    config: runtime.config,
    source: runtime.source === "role-default" ? "role-default" : "task-override",
    override: Object.keys(runtime.override).length > 0 ? runtime.override : undefined,
  };
}

/**
 * Returns the ordered list of backup providers configured in `aiFallbackChain`,
 * skipping decrypt-errored rows and an optional already-tried provider ID.
 */
export function getFallbackProviderChain(
  excludeProviderId?: string | null
): ResolvedProviderConfig[] {
  const setting = resolveSetting("aiFallbackChain");
  const chainIds = parseAiFallbackChain(setting.value);
  const out: ResolvedProviderConfig[] = [];
  for (const id of chainIds) {
    if (excludeProviderId && id === excludeProviderId) continue;
    const cfg = getProviderById(id);
    if (!cfg || cfg.decryptError) continue;
    if (excludeProviderId && cfg.id === excludeProviderId) continue;
    out.push(cfg);
  }
  return out;
}

/**
 * Resolves a generator prompt template across layers and interpolates dynamic variables.
 * Checks per-task `aiTaskRouting[taskId].promptTemplate` first, then legacy
 * `promptTemplateOverrides[taskId]`, then built-in default template.
 */
export function resolvePromptTemplateForTask(
  taskId: PromptTemplateTaskId,
  variables: Partial<Record<string, string>>,
  locale: "vi" | "en",
  context?: { courseId?: string; documentId?: string }
): { prompt: string; isOverridden: boolean; source: string } {
  const runtime = resolveAiTaskRuntime(taskId, {
    courseId: context?.courseId,
    documentId: context?.documentId,
    locale,
  });
  return {
    prompt: runtime.promptTemplate.render(variables),
    isOverridden: runtime.promptTemplate.isOverridden,
    source: runtime.promptTemplate.source,
  };
}
