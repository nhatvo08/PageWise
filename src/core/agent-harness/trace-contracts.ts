import type { ChatSurface } from "../chat-engine";
import type { ExecutionMode } from "./execution-contracts";

/**
 * Pure client-safe contracts for Milestone 4:
 * - Durable Run & Step Traces (Observability & Cost Waterfall)
 * - `/goal` Verification Loop Budgets & Verdicts
 * - Adaptive Mission Control Workbench Tab IDs
 */

export type RunTraceStepKind =
  | "llm"
  | "tool"
  | "subagent"
  | "compact"
  | "hook"
  | "verify";

export type RunTraceStatus =
  | "running"
  | "completed"
  | "paused"
  | "error"
  | "aborted";

export type MissionControlTabId =
  | "plan"
  | "changes"
  | "subagents"
  | "trace"
  | "artifacts"
  | "sandbox";

export interface GoalLoopConfig {
  goal: string;
  acceptanceCriteria?: string;
  /** Hard iteration cap (clamped 1..8). */
  maxIterations: number;
  /** Hard wall-clock cap in ms (clamped 10s..30m). */
  maxWallMs: number;
  /** Hard cumulative token cap (clamped 4k..500k). */
  maxTotalTokens: number;
}

export interface GoalLoopVerdict {
  passed: boolean;
  iteration: number;
  reason: string;
  feedback?: string;
  budgetExhausted?: boolean;
  exhaustionReason?: "max_iterations" | "max_wall_ms" | "max_tokens" | "aborted";
}

export interface RunTraceStepRecord {
  id: string;
  runId: string;
  stepIndex: number;
  kind: RunTraceStepKind;
  name: string;
  status: "running" | "done" | "error";
  startedAt: number;
  durationMs: number;
  inputTokens: number;
  outputTokens: number;
  summary: string;
  payload?: Record<string, unknown>;
}

export interface RunTraceRecord {
  id: string;
  sessionId: string;
  surface: ChatSurface;
  assistantMessageId: string;
  executionMode: ExecutionMode;
  status: RunTraceStatus;
  startedAt: number;
  finishedAt?: number | null;
  totalSteps: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  estimatedCostUsd: number;
  compactionCount: number;
  doomLoopTrips: number;
  goalConfig?: GoalLoopConfig | null;
  errorMessage?: string | null;
  steps?: RunTraceStepRecord[];
}
