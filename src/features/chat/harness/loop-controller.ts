import { stepCountIs, type ModelMessage, type StopCondition, type ToolSet } from "ai";
import {
  harnessMiddlewareRegistry,
  type HarnessLoopState,
  type HarnessMiddleware,
  type WorkspaceDomainId,
} from "@/core";
import { DoomLoopGuard, type DoomLoopGuardOptions } from "./doom-loop-guard";
import { computeContextBudget } from "./context-engine";
import {
  drainRunSteering,
  setSteerableRunPhase,
  type SteeringEntry,
} from "../steering-queue";

export interface HarnessLoopControllerOptions {
  maxSteps?: number;
  hasTools: boolean;
  locale: "vi" | "en";
  runId?: string;
  contextWindow?: number | null;
  /** Initial active tool subset for dynamic tool discovery (when undefined, all tools remain active). */
  initialActiveTools?: string[];
  initialActivatedDomains?: WorkspaceDomainId[];
  doomLoop?: DoomLoopGuardOptions;
  extraMiddlewares?: HarnessMiddleware[];
  onSteeringApplied?: (entries: SteeringEntry[], stepNumber: number) => void;
}

export interface HarnessLoopController {
  readonly maxSteps: number;
  readonly doomLoopGuard: DoomLoopGuard;
  readonly state: HarnessLoopState;
  readonly middlewares: HarnessMiddleware[];
  /** Dynamically unlocks additional tool names (and optional domain IDs) for subsequent steps. */
  activateTools: (toolNames: string[], domains?: WorkspaceDomainId[]) => void;
  /** Composite AI SDK `stopWhen` conditions. */
  buildStopConditions: () => StopCondition<ToolSet>[];
  /**
   * AI SDK `prepareStep` hook:
   * - Updates `state.stepIndex`
   * - Runs `beforeStep` middlewares
   * - Injects any pending mid-run user steering instructions into `messages`
   * - On the final allowed step (`stepNumber >= maxSteps - 1`), disables tools
   *   (`activeTools: []`) so the model is guaranteed to synthesize a final text
   *   answer instead of ending abruptly with `finishReason: "tool-calls"`.
   * - If `doomLoopTripped` is already set, also disables tools so the model
   *   wraps up gracefully with what it gathered.
   */
  prepareStep: (args: {
    stepNumber: number;
    messages?: ModelMessage[];
  }) => Promise<{
    activeTools?: string[];
    messages?: ModelMessage[];
  } | undefined>;
  /** Notify middlewares when a step completes. */
  onStepFinish: (finishReason?: string) => Promise<void>;
}

/**
 * Computes a sensible dynamic step budget:
 * - No tools -> 1 step
 * - With tools -> respects single-step calls, otherwise reserves a final answer step.
 */
export function resolveDynamicStepBudget(
  hasTools: boolean,
  requestedMaxSteps?: number
): number {
  if (!hasTools) return 1;
  const base = requestedMaxSteps ?? 12;
  return Number.isFinite(base) ? Math.max(1, Math.min(24, Math.floor(base))) : 12;
}

function compactMidRunMessages(
  messages: ModelMessage[],
  locale: "vi" | "en"
): ModelMessage[] {
  if (messages.length <= 8) return messages;
  const head = messages.slice(0, 2);
  const middle = messages.slice(2, -6);
  const tail = messages.slice(-6);
  const summaryLines = middle
    .map((m) => {
      const txt =
        typeof m.content === "string"
          ? m.content.slice(0, 200)
          : Array.isArray(m.content)
            ? m.content
                .map((p) => {
                  if (!p || typeof p !== "object") return "";
                  const rec = p as Record<string, unknown>;
                  if (rec.type === "text" && typeof rec.text === "string") return rec.text.slice(0, 160);
                  if (rec.type === "tool-call" && typeof rec.toolName === "string") return `[call ${rec.toolName}]`;
                  if (rec.type === "tool-result" && typeof rec.toolName === "string") return `[result ${rec.toolName}]`;
                  return "";
                })
                .filter(Boolean)
                .join(" ")
                .slice(0, 240)
            : "";
      return txt ? `- ${m.role}: ${txt}` : "";
    })
    .filter(Boolean)
    .slice(0, 16)
    .join("\n");

  const header =
    locale === "vi"
      ? "[Tóm tắt nén ngữ cảnh giữa vòng chạy để bảo vệ cửa sổ context]:"
      : "[Mid-run compacted context summary to protect context window]:";
  const digestMsg: ModelMessage = {
    role: "user",
    content: `${header}\n${summaryLines || "(earlier tool steps completed)"}`,
  };
  return [...head, digestMsg, ...tail];
}

export function createHarnessLoopController(
  opts: HarnessLoopControllerOptions
): HarnessLoopController {
  const maxSteps = resolveDynamicStepBudget(opts.hasTools, opts.maxSteps);
  const doomLoopGuard = new DoomLoopGuard(opts.doomLoop);

  const middlewares: HarnessMiddleware[] = [
    ...harnessMiddlewareRegistry.list(),
    ...(opts.extraMiddlewares ?? []),
  ].sort((a, b) => (a.order ?? 100) - (b.order ?? 100));

  const dynamicActiveSet = opts.initialActiveTools
    ? new Set<string>(opts.initialActiveTools)
    : null;
  const activatedDomainSet = new Set<WorkspaceDomainId>(
    opts.initialActivatedDomains ?? []
  );

  const state: HarnessLoopState = {
    stepIndex: 0,
    maxSteps,
    consecutiveErrors: 0,
    doomLoopTripped: false,
    pausedForApproval: false,
    pendingApprovals: [],
    toolHistory: [],
    activatedDomains: Array.from(activatedDomainSet),
    dynamicActiveTools: dynamicActiveSet ? Array.from(dynamicActiveSet) : undefined,
    compactedMidRun: false,
  };

  const activateTools = (toolNames: string[], domains?: WorkspaceDomainId[]) => {
    if (dynamicActiveSet) {
      for (const name of toolNames) {
        if (name) dynamicActiveSet.add(name);
      }
      state.dynamicActiveTools = Array.from(dynamicActiveSet);
    }
    if (domains) {
      for (const d of domains) activatedDomainSet.add(d);
      state.activatedDomains = Array.from(activatedDomainSet);
    }
  };

  const buildStopConditions = (): StopCondition<ToolSet>[] => {
    const pauseStop: StopCondition<ToolSet> = () => state.pausedForApproval;
    return [stepCountIs(maxSteps), pauseStop];
  };

  const prepareStep = async ({
    stepNumber,
    messages,
  }: {
    stepNumber: number;
    messages?: ModelMessage[];
  }): Promise<{ activeTools?: string[]; messages?: ModelMessage[] } | undefined> => {
    state.stepIndex = stepNumber;
    for (const mw of middlewares) {
      if (mw.beforeStep) {
        await mw.beforeStep({
          stepIndex: stepNumber,
          maxSteps,
          state,
        });
      }
    }

    let nextMessages: ModelMessage[] | undefined;
    if (Array.isArray(messages) && stepNumber >= 3 && messages.length > 8) {
      const budget = computeContextBudget({
        contextWindow: opts.contextWindow,
        messages,
      });
      state.budgetSnapshot = budget;
      if (budget.utilizationRatio >= 0.72) {
        nextMessages = compactMidRunMessages(messages, opts.locale);
        state.compactedMidRun = true;
      }
    }

    const steeringEntries = drainRunSteering(opts.runId);
    if (steeringEntries.length > 0 && Array.isArray(messages)) {
      const combined = steeringEntries.map((e) => e.text).join("\n\n");
      const prefix =
        opts.locale === "vi"
          ? "[Chỉ dẫn bổ sung giữa chừng từ người dùng — hãy điều chỉnh các bước tiếp theo theo hướng này]:\n"
          : "[Mid-run steering instruction from the user — adjust your remaining steps accordingly]:\n";
      nextMessages = [
        ...(nextMessages ?? messages),
        { role: "user", content: `${prefix}${combined}` },
      ];
      opts.onSteeringApplied?.(steeringEntries, stepNumber);
    }

    // Reserve the final step (or post-doom-loop step) for final answer synthesis
    // so the user never receives an empty tool-only turn.
    const disableTools =
      opts.hasTools &&
      (state.doomLoopTripped || (maxSteps > 1 && stepNumber >= maxSteps - 1));
    if (disableTools) {
      setSteerableRunPhase(opts.runId, "final");
    }

    const activeTools = disableTools
      ? []
      : dynamicActiveSet
        ? Array.from(dynamicActiveSet)
        : undefined;

    if (activeTools !== undefined || nextMessages) {
      return {
        ...(activeTools !== undefined ? { activeTools } : {}),
        ...(nextMessages ? { messages: nextMessages } : {}),
      };
    }

    return undefined;
  };

  const onStepFinish = async (finishReason?: string): Promise<void> => {
    for (const mw of middlewares) {
      if (mw.onStepFinish) {
        await mw.onStepFinish({
          stepIndex: state.stepIndex,
          finishReason,
          state,
        });
      }
    }
  };

  return {
    maxSteps,
    doomLoopGuard,
    state,
    middlewares,
    activateTools,
    buildStopConditions,
    prepareStep,
    onStepFinish,
  };
}
