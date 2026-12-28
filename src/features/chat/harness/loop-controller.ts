import { stepCountIs, type ModelMessage, type StopCondition, type ToolSet } from "ai";
import {
  harnessMiddlewareRegistry,
  type HarnessLoopState,
  type HarnessMiddleware,
} from "@/core";
import { DoomLoopGuard, type DoomLoopGuardOptions } from "./doom-loop-guard";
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
  doomLoop?: DoomLoopGuardOptions;
  extraMiddlewares?: HarnessMiddleware[];
  onSteeringApplied?: (entries: SteeringEntry[], stepNumber: number) => void;
}

export interface HarnessLoopController {
  readonly maxSteps: number;
  readonly doomLoopGuard: DoomLoopGuard;
  readonly state: HarnessLoopState;
  readonly middlewares: HarnessMiddleware[];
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

export function createHarnessLoopController(
  opts: HarnessLoopControllerOptions
): HarnessLoopController {
  const maxSteps = resolveDynamicStepBudget(opts.hasTools, opts.maxSteps);
  const doomLoopGuard = new DoomLoopGuard(opts.doomLoop);

  const middlewares: HarnessMiddleware[] = [
    ...harnessMiddlewareRegistry.list(),
    ...(opts.extraMiddlewares ?? []),
  ].sort((a, b) => (a.order ?? 100) - (b.order ?? 100));

  const state: HarnessLoopState = {
    stepIndex: 0,
    maxSteps,
    consecutiveErrors: 0,
    doomLoopTripped: false,
    pausedForApproval: false,
    pendingApprovals: [],
    toolHistory: [],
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

    const steeringEntries = drainRunSteering(opts.runId);
    let nextMessages: ModelMessage[] | undefined;
    if (steeringEntries.length > 0 && Array.isArray(messages)) {
      const combined = steeringEntries.map((e) => e.text).join("\n\n");
      const prefix =
        opts.locale === "vi"
          ? "[Chỉ dẫn bổ sung giữa chừng từ người dùng — hãy điều chỉnh các bước tiếp theo theo hướng này]:\n"
          : "[Mid-run steering instruction from the user — adjust your remaining steps accordingly]:\n";
      nextMessages = [
        ...messages,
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

    if (disableTools || nextMessages) {
      return {
        ...(disableTools ? { activeTools: [] } : {}),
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
    buildStopConditions,
    prepareStep,
    onStepFinish,
  };
}
