import type {
  AiSdkProviderOptions,
  ReasoningEffortOption,
} from "./provider-options-schema";

export function isStrictOpenAiReasoningModel(model: string): boolean {
  const m = model.toLowerCase();
  return (
    /\b(o1|o3|o4)(-|\b)/.test(m) ||
    m.includes("gpt-5") ||
    m.includes("gpt-6")
  );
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

export interface ProviderOptionsBuildContext {
  model: string;
  reasoningEffort: ReasoningEffortOption;
  thinkingBudget: number | null;
  hasEffort: boolean;
  hasBudget: boolean;
  wantThoughts: boolean;
}

export function buildOpenAiProviderOptions(
  ctx: ProviderOptionsBuildContext,
  usesCustomOpenAiResponses: boolean
): AiSdkProviderOptions | undefined {
  const m = ctx.model.toLowerCase();
  const isStrictReasoning = isStrictOpenAiReasoningModel(ctx.model);
  const supportsNoneEffort = /gpt-5\.[1-9]|gpt-6/.test(m);
  if (!ctx.hasEffort && !isStrictReasoning && !usesCustomOpenAiResponses) {
    return undefined;
  }
  const mappedEffort =
    ctx.reasoningEffort === "minimal" ? "low" : ctx.reasoningEffort;
  const openaiOpts: Record<string, string | boolean | number> = {};
  if (
    ctx.hasEffort &&
    (mappedEffort !== "none" || supportsNoneEffort) &&
    (isStrictReasoning || usesCustomOpenAiResponses)
  ) {
    openaiOpts.reasoningEffort = mappedEffort;
  }
  if (ctx.wantThoughts && isStrictReasoning && ctx.reasoningEffort !== "none") {
    openaiOpts.reasoningSummary = "auto";
  }
  if (usesCustomOpenAiResponses) {
    // Custom Responses gateways generally cannot chain stored responses.
    openaiOpts.store = false;
  }
  if (Object.keys(openaiOpts).length === 0) return undefined;
  return { openai: openaiOpts };
}

export function buildGoogleProviderOptions(
  ctx: ProviderOptionsBuildContext
): AiSdkProviderOptions | undefined {
  const m = ctx.model.toLowerCase();
  const isGemini3OrNewer = /gemini-[3-9]/.test(m);
  const isGemini25Pro = /gemini-2\.5-pro/.test(m);
  const isGemini25OrNewer =
    /gemini-(2\.5|[3-9])/.test(m) || m.includes("thinking");
  if (!isGemini25OrNewer) return undefined;

  if (ctx.reasoningEffort === "none" || ctx.thinkingBudget === 0) {
    return {
      google: {
        thinkingConfig: isGemini25Pro
          ? { includeThoughts: false }
          : { thinkingBudget: 0, includeThoughts: false },
      },
    };
  }
  if (ctx.hasBudget && ctx.thinkingBudget !== null) {
    return {
      google: {
        thinkingConfig: {
          thinkingBudget: ctx.thinkingBudget,
          ...(ctx.wantThoughts ? { includeThoughts: true } : {}),
        },
      },
    };
  }
  if (ctx.hasEffort) {
    return {
      google: {
        thinkingConfig: isGemini3OrNewer
          ? {
              thinkingLevel: ctx.reasoningEffort,
              ...(ctx.wantThoughts ? { includeThoughts: true } : {}),
            }
          : {
              thinkingBudget: mapEffortToGeminiBudget(ctx.reasoningEffort),
              ...(ctx.wantThoughts ? { includeThoughts: true } : {}),
            },
      },
    };
  }
  if (ctx.wantThoughts) {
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

export function buildAnthropicProviderOptions(
  ctx: ProviderOptionsBuildContext
): AiSdkProviderOptions | undefined {
  if (!ctx.hasEffort && !ctx.hasBudget) return undefined;
  if (ctx.reasoningEffort === "none" || ctx.thinkingBudget === 0) {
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
    ctx.hasBudget && ctx.thinkingBudget !== null
      ? ctx.thinkingBudget
      : mapEffortToAnthropicBudget(ctx.reasoningEffort)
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
