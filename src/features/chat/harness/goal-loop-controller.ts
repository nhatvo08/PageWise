import type { GoalLoopConfig, GoalLoopVerdict } from "@/core";

const DEFAULT_MAX_ITERATIONS = 4;
const HARD_MAX_ITERATIONS = 8;
const DEFAULT_MAX_WALL_MS = 10 * 60_000;
const HARD_MAX_WALL_MS = 30 * 60_000;
const DEFAULT_MAX_TOTAL_TOKENS = 250_000;
const HARD_MAX_TOTAL_TOKENS = 500_000;

export function normalizeGoalLoopConfig(
  input: Partial<GoalLoopConfig> & { goal: string }
): GoalLoopConfig {
  const maxIterations = Number.isFinite(input.maxIterations)
    ? Math.max(1, Math.min(HARD_MAX_ITERATIONS, Math.floor(input.maxIterations!)))
    : DEFAULT_MAX_ITERATIONS;
  const maxWallMs = Number.isFinite(input.maxWallMs)
    ? Math.max(10_000, Math.min(HARD_MAX_WALL_MS, Math.floor(input.maxWallMs!)))
    : DEFAULT_MAX_WALL_MS;
  const maxTotalTokens = Number.isFinite(input.maxTotalTokens)
    ? Math.max(4_000, Math.min(HARD_MAX_TOTAL_TOKENS, Math.floor(input.maxTotalTokens!)))
    : DEFAULT_MAX_TOTAL_TOKENS;

  return {
    goal: input.goal.trim().slice(0, 2_000),
    acceptanceCriteria: input.acceptanceCriteria?.trim().slice(0, 1_500) || undefined,
    maxIterations,
    maxWallMs,
    maxTotalTokens,
  };
}

/**
 * Parses `/goal <objective> [--criteria <...>] [--max-iter <N>]` into a normalized GoalLoopConfig.
 */
export function parseGoalSlashCommand(raw: string): GoalLoopConfig | null {
  const trimmed = raw.trim();
  if (!/^\/goal(?:\s+|$)/i.test(trimmed)) return null;
  let body = trimmed.replace(/^\/goal\s*/i, "").trim();
  if (!body) return null;

  let maxIterations: number | undefined;
  const iterMatch = /--max-iter(?:ations)?\s+(\d+)/i.exec(body);
  if (iterMatch) {
    maxIterations = Number(iterMatch[1]);
    body = body.replace(iterMatch[0], "").trim();
  }

  let acceptanceCriteria: string | undefined;
  const critMatch = /--criteria\s+(.+)$/i.exec(body);
  if (critMatch) {
    acceptanceCriteria = critMatch[1].trim();
    body = body.slice(0, critMatch.index).trim();
  }

  if (!body) return null;
  return normalizeGoalLoopConfig({
    goal: body,
    acceptanceCriteria,
    maxIterations,
  });
}

/**
 * Deterministic hard budget guard for `/goal` verification loops.
 * Enforces maxIterations, maxWallMs, maxTotalTokens, and abort signals
 * so autonomous loops can NEVER run away unbounded.
 */
export class GoalLoopBudgetGuard {
  readonly config: GoalLoopConfig;
  readonly startedAt: number;
  private iterationsUsed = 0;
  private tokensUsed = 0;

  constructor(config: GoalLoopConfig, startedAt = Date.now()) {
    this.config = normalizeGoalLoopConfig(config);
    this.startedAt = startedAt;
  }

  get currentIteration(): number {
    return this.iterationsUsed;
  }

  get totalTokens(): number {
    return this.tokensUsed;
  }

  recordIteration(tokensDelta = 0): void {
    this.iterationsUsed += 1;
    this.tokensUsed += Math.max(0, Math.round(tokensDelta));
  }

  checkCanStartNext(args?: {
    now?: number;
    aborted?: boolean;
  }): {
    allowed: boolean;
    exhaustionReason?: GoalLoopVerdict["exhaustionReason"];
  } {
    if (args?.aborted) {
      return { allowed: false, exhaustionReason: "aborted" };
    }
    if (this.iterationsUsed >= this.config.maxIterations) {
      return { allowed: false, exhaustionReason: "max_iterations" };
    }
    const elapsed = (args?.now ?? Date.now()) - this.startedAt;
    if (elapsed >= this.config.maxWallMs) {
      return { allowed: false, exhaustionReason: "max_wall_ms" };
    }
    if (this.tokensUsed >= this.config.maxTotalTokens) {
      return { allowed: false, exhaustionReason: "max_tokens" };
    }
    return { allowed: true };
  }
}

export interface RunGoalLoopArgs {
  config: GoalLoopConfig;
  abortSignal?: AbortSignal;
  executeAttempt: (ctx: {
    iteration: number;
    previousFeedback?: string;
  }) => Promise<{ output: string; tokensUsed?: number }>;
  verifyAttempt: (ctx: {
    iteration: number;
    output: string;
    config: GoalLoopConfig;
  }) => Promise<{ passed: boolean; reason: string; feedback?: string }>;
}

/**
 * Executes a bounded Goal -> Verify -> Self-Correct loop.
 * Terminates deterministically as soon as verification passes or any budget cap triggers.
 */
export async function runGoalVerificationLoop(
  args: RunGoalLoopArgs
): Promise<{
  finalOutput: string;
  verdicts: GoalLoopVerdict[];
  finalVerdict: GoalLoopVerdict;
  totalTokens: number;
}> {
  const guard = new GoalLoopBudgetGuard(args.config);
  const verdicts: GoalLoopVerdict[] = [];
  let finalOutput = "";
  let previousFeedback: string | undefined;

  while (true) {
    const check = guard.checkCanStartNext({ aborted: args.abortSignal?.aborted });
    if (!check.allowed) {
      const exhausted: GoalLoopVerdict = {
        passed: false,
        iteration: guard.currentIteration,
        reason: `Stopped by goal loop budget (${check.exhaustionReason}).`,
        budgetExhausted: true,
        exhaustionReason: check.exhaustionReason,
      };
      verdicts.push(exhausted);
      return {
        finalOutput,
        verdicts,
        finalVerdict: exhausted,
        totalTokens: guard.totalTokens,
      };
    }

    const nextIter = guard.currentIteration + 1;
    const attempt = await args.executeAttempt({
      iteration: nextIter,
      previousFeedback,
    });
    finalOutput = attempt.output;
    guard.recordIteration(attempt.tokensUsed ?? 0);

    const verify = await args.verifyAttempt({
      iteration: nextIter,
      output: attempt.output,
      config: guard.config,
    });
    const verdict: GoalLoopVerdict = {
      passed: verify.passed,
      iteration: nextIter,
      reason: verify.reason,
      feedback: verify.feedback,
    };
    verdicts.push(verdict);

    if (verify.passed) {
      return {
        finalOutput,
        verdicts,
        finalVerdict: verdict,
        totalTokens: guard.totalTokens,
      };
    }
    previousFeedback = verify.feedback || verify.reason;
  }
}
