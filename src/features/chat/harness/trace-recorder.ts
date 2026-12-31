import { asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import type {
  ChatSurface,
  ExecutionMode,
  GoalLoopConfig,
  RunTraceRecord,
  RunTraceStatus,
  RunTraceStepKind,
  RunTraceStepRecord,
} from "@/core";

const MAX_TRACES_PER_SESSION = 25;

function rowToStep(
  row: typeof schema.chatRunTraceSteps.$inferSelect
): RunTraceStepRecord {
  return {
    id: row.id,
    runId: row.runId,
    stepIndex: row.stepIndex,
    kind: (row.kind as RunTraceStepKind) || "tool",
    name: row.name,
    status: (row.status as "running" | "done" | "error") || "done",
    startedAt: row.startedAt,
    durationMs: row.durationMs,
    inputTokens: row.inputTokens,
    outputTokens: row.outputTokens,
    summary: row.summary,
    payload: safeJsonParse<Record<string, unknown>>(row.payloadJson, {}),
  };
}

function rowToTrace(
  row: typeof schema.chatRunTraces.$inferSelect,
  steps?: RunTraceStepRecord[]
): RunTraceRecord {
  return {
    id: row.id,
    sessionId: row.sessionId,
    surface: (row.surface as ChatSurface) || "standalone",
    assistantMessageId: row.assistantMessageId,
    executionMode: (row.executionMode as ExecutionMode) || "guided",
    status: (row.status as RunTraceStatus) || "running",
    startedAt: row.startedAt,
    finishedAt: row.finishedAt ?? null,
    totalSteps: row.totalSteps,
    inputTokens: row.inputTokens,
    outputTokens: row.outputTokens,
    cacheReadTokens: row.cacheReadTokens,
    estimatedCostUsd: Number((row.estimatedCostUsd / 1_000_000).toFixed(6)),
    compactionCount: row.compactionCount,
    doomLoopTrips: row.doomLoopTrips,
    goalConfig: safeJsonParse<GoalLoopConfig | null>(row.goalConfigJson, null),
    errorMessage: row.errorMessage ?? null,
    steps,
  };
}

export function startRunTrace(input: {
  id: string;
  sessionId: string;
  surface: ChatSurface;
  assistantMessageId: string;
  executionMode: ExecutionMode;
  goalConfig?: GoalLoopConfig | null;
}): RunTraceRecord {
  const now = Date.now();
  const row = {
    id: input.id,
    sessionId: input.sessionId,
    surface: input.surface,
    assistantMessageId: input.assistantMessageId,
    executionMode: input.executionMode,
    status: "running" as const,
    startedAt: now,
    finishedAt: null,
    totalSteps: 0,
    inputTokens: 0,
    outputTokens: 0,
    cacheReadTokens: 0,
    estimatedCostUsd: 0,
    compactionCount: 0,
    doomLoopTrips: 0,
    goalConfigJson: JSON.stringify(input.goalConfig ?? null),
    errorMessage: null,
  };

  try {
    const db = getDb();
    db.insert(schema.chatRunTraces).values(row).onConflictDoNothing().run();
  } catch {
    // Telemetry must never break chat execution
  }
  return rowToTrace(row, []);
}

export function recordRunTraceStep(input: {
  runId: string;
  stepIndex: number;
  kind: RunTraceStepKind;
  name: string;
  status?: "running" | "done" | "error";
  startedAt?: number;
  durationMs?: number;
  inputTokens?: number;
  outputTokens?: number;
  summary?: string;
  payload?: Record<string, unknown>;
}): RunTraceStepRecord {
  const row = {
    id: createId("step"),
    runId: input.runId,
    stepIndex: Math.max(0, Math.floor(input.stepIndex)),
    kind: input.kind,
    name: input.name.slice(0, 120),
    status: input.status ?? "done",
    startedAt: input.startedAt ?? Date.now(),
    durationMs: Math.max(0, Math.round(input.durationMs ?? 0)),
    inputTokens: Math.max(0, Math.round(input.inputTokens ?? 0)),
    outputTokens: Math.max(0, Math.round(input.outputTokens ?? 0)),
    summary: (input.summary ?? "").slice(0, 400),
    payloadJson: JSON.stringify(input.payload ?? {}).slice(0, 4_000),
  };

  try {
    getDb().insert(schema.chatRunTraceSteps).values(row).run();
  } catch {
    // non-fatal
  }
  return rowToStep(row);
}

export function finishRunTrace(input: {
  runId: string;
  status: RunTraceStatus;
  totalSteps?: number;
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  estimatedCostUsd?: number;
  compactionCount?: number;
  doomLoopTrips?: number;
  errorMessage?: string | null;
}): void {
  try {
    const microUsd = Math.max(
      0,
      Math.round((input.estimatedCostUsd ?? 0) * 1_000_000)
    );
    getDb()
      .update(schema.chatRunTraces)
      .set({
        status: input.status,
        finishedAt: Date.now(),
        totalSteps: Math.max(0, Math.round(input.totalSteps ?? 0)),
        inputTokens: Math.max(0, Math.round(input.inputTokens ?? 0)),
        outputTokens: Math.max(0, Math.round(input.outputTokens ?? 0)),
        cacheReadTokens: Math.max(0, Math.round(input.cacheReadTokens ?? 0)),
        estimatedCostUsd: microUsd,
        compactionCount: Math.max(0, Math.round(input.compactionCount ?? 0)),
        doomLoopTrips: Math.max(0, Math.round(input.doomLoopTrips ?? 0)),
        errorMessage: input.errorMessage ? input.errorMessage.slice(0, 500) : null,
      })
      .where(eq(schema.chatRunTraces.id, input.runId))
      .run();
  } catch {
    // non-fatal
  }
}

export function getRunTraceById(runId: string): RunTraceRecord | null {
  const db = getDb();
  const row = db
    .select()
    .from(schema.chatRunTraces)
    .where(eq(schema.chatRunTraces.id, runId))
    .get();
  if (!row) return null;
  const steps = db
    .select()
    .from(schema.chatRunTraceSteps)
    .where(eq(schema.chatRunTraceSteps.runId, runId))
    .orderBy(asc(schema.chatRunTraceSteps.stepIndex), asc(schema.chatRunTraceSteps.startedAt))
    .all()
    .map(rowToStep);
  return rowToTrace(row, steps);
}

export function listRunTracesForSession(
  sessionId: string,
  limit = 15
): RunTraceRecord[] {
  const db = getDb();
  const rows = db
    .select()
    .from(schema.chatRunTraces)
    .where(eq(schema.chatRunTraces.sessionId, sessionId))
    .orderBy(desc(schema.chatRunTraces.startedAt))
    .limit(Math.min(limit, MAX_TRACES_PER_SESSION))
    .all();

  return rows.map((row) => {
    const steps = db
      .select()
      .from(schema.chatRunTraceSteps)
      .where(eq(schema.chatRunTraceSteps.runId, row.id))
      .orderBy(asc(schema.chatRunTraceSteps.stepIndex), asc(schema.chatRunTraceSteps.startedAt))
      .all()
      .map(rowToStep);
    return rowToTrace(row, steps);
  });
}
