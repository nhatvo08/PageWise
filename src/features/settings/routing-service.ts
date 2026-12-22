import {
  getActiveChatProvider,
  getActiveFastProvider,
  getActiveVisionProvider,
  getProviderById,
  type ResolvedProviderConfig,
} from "@/lib/ai/provider-factory";
import {
  AI_TASK_CATALOG,
  parseAiFallbackChain,
  parseAiTaskRouting,
  type AiTaskId,
  type AiTaskRoutingEntry,
} from "./ai-routing-types";
import {
  getDefaultPromptTemplate,
  parsePromptTemplateOverrides,
  renderPromptTemplate,
  type PromptTemplateTaskId,
} from "./prompt-template-types";
import { resolveSetting } from "./hub-service";

export interface TaskProviderResolution {
  config: ResolvedProviderConfig | null;
  source: "task-override" | "role-default";
  override?: AiTaskRoutingEntry;
}

/**
 * Resolves the effective AI provider config for a specific PageWise task.
 * Precedence: layered `aiTaskRouting[task]` (doc > course > global) -> core role default.
 */
export function resolveTaskProviderConfig(
  task: AiTaskId,
  context?: { courseId?: string; documentId?: string }
): TaskProviderResolution {
  const descriptor = AI_TASK_CATALOG.find((t) => t.id === task);
  const defaultRole = descriptor?.defaultRole ?? "chat";

  const routingSetting = resolveSetting("aiTaskRouting", context);
  const routingMap = parseAiTaskRouting(routingSetting.value);
  const override = routingMap[task];

  const getRoleFallback = (): ResolvedProviderConfig | null => {
    if (defaultRole === "fast") return getActiveFastProvider();
    if (defaultRole === "vision") return getActiveVisionProvider();
    return getActiveChatProvider();
  };

  let base: ResolvedProviderConfig | null = null;
  let source: "task-override" | "role-default" = "role-default";

  if (override?.providerId) {
    const specific = getProviderById(override.providerId);
    if (specific && !specific.decryptError) {
      base = specific;
      source = "task-override";
    }
  }
  if (!base) {
    base = getRoleFallback();
  }
  if (!base) {
    return { config: null, source, override };
  }

  const patched: ResolvedProviderConfig = {
    ...base,
    ...(override?.model ? { model: override.model } : {}),
    ...(typeof override?.temperature === "number"
      ? { temperature: override.temperature }
      : {}),
    ...(typeof override?.maxTokens === "number"
      ? { maxTokens: override.maxTokens }
      : {}),
  };

  if (
    override?.model ||
    typeof override?.temperature === "number" ||
    typeof override?.maxTokens === "number"
  ) {
    source = "task-override";
  }

  return { config: patched, source, override };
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
 * Structured JSON output schemas are enforced separately by each generator so user edits
 * cannot break output parsing.
 */
export function resolvePromptTemplateForTask(
  taskId: PromptTemplateTaskId,
  variables: Partial<Record<string, string>>,
  locale: "vi" | "en",
  context?: { courseId?: string; documentId?: string }
): { prompt: string; isOverridden: boolean; source: string } {
  const setting = resolveSetting("promptTemplateOverrides", context);
  const overrides = parsePromptTemplateOverrides(setting.value);
  const custom = overrides[taskId];
  const template = custom || getDefaultPromptTemplate(taskId, locale);
  return {
    prompt: renderPromptTemplate(template, variables),
    isOverridden: Boolean(custom),
    source: custom ? setting.source : "default",
  };
}
