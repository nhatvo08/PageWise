import { and, asc, desc, eq, lte } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import {
  gatherStudySnapshot,
  generateBriefingContent,
} from "./briefing-builder";
import {
  computeNextRunAt,
  createScheduledWorkflowSchema,
  updateScheduledWorkflowSchema,
  type ScheduledWorkflowDTO,
  type ScheduledWorkflowKind,
} from "./scheduler-types";

export {
  computeNextRunAt,
  createScheduledWorkflowSchema,
  updateScheduledWorkflowSchema,
  type ScheduledWorkflowDTO,
  type ScheduledWorkflowKind,
} from "./scheduler-types";

declare global {
  var __pwInAppSchedulerTimer: ReturnType<typeof setInterval> | undefined;
  var __pwInAppSchedulerRunning: boolean | undefined;
}

function serializeWorkflow(
  row: typeof schema.chatScheduledWorkflows.$inferSelect
): ScheduledWorkflowDTO {
  return {
    id: row.id,
    name: row.name,
    kind: (row.kind as ScheduledWorkflowKind) || "daily_briefing",
    workflowSlug: row.workflowSlug,
    customPrompt: row.customPrompt,
    scheduleExpr: row.scheduleExpr,
    timezone: row.timezone,
    locale: row.locale === "en" ? "en" : "vi",
    targetProjectId: row.targetProjectId ?? null,
    providerId: row.providerId ?? null,
    enabled: row.enabled === 1,
    lastRunAt: row.lastRunAt ?? null,
    nextRunAt: row.nextRunAt,
    lastStatus: (row.lastStatus as "idle" | "ok" | "error") || "idle",
    lastSessionId: row.lastSessionId ?? null,
    lastError: row.lastError,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function listScheduledWorkflows(): ScheduledWorkflowDTO[] {
  const db = getDb();
  const rows = db
    .select()
    .from(schema.chatScheduledWorkflows)
    .orderBy(desc(schema.chatScheduledWorkflows.createdAt))
    .all();
  return rows.map(serializeWorkflow);
}

export function createScheduledWorkflow(
  rawInput: unknown,
  nowMs = Date.now()
): ScheduledWorkflowDTO {
  const parsed = createScheduledWorkflowSchema.parse(rawInput);
  const db = getDb();
  const id = createId("sched");
  const nextRunAt = computeNextRunAt(parsed.scheduleExpr, nowMs);

  const row = {
    id,
    name: parsed.name,
    kind: parsed.kind,
    workflowSlug: parsed.workflowSlug,
    customPrompt: parsed.customPrompt,
    scheduleExpr: parsed.scheduleExpr,
    timezone: parsed.timezone,
    locale: parsed.locale,
    targetProjectId: parsed.targetProjectId ?? null,
    providerId: parsed.providerId ?? null,
    enabled: parsed.enabled ? 1 : 0,
    lastRunAt: null,
    nextRunAt,
    lastStatus: "idle",
    lastSessionId: null,
    lastError: "",
    createdAt: nowMs,
    updatedAt: nowMs,
  };

  db.insert(schema.chatScheduledWorkflows).values(row).run();
  return serializeWorkflow(row);
}

export function updateScheduledWorkflow(
  rawInput: unknown,
  nowMs = Date.now()
): ScheduledWorkflowDTO {
  const parsed = updateScheduledWorkflowSchema.parse(rawInput);
  const db = getDb();
  const existing = db
    .select()
    .from(schema.chatScheduledWorkflows)
    .where(eq(schema.chatScheduledWorkflows.id, parsed.id))
    .get();
  if (!existing) {
    throw new ApiError(404, "Scheduled workflow not found");
  }

  const nextScheduleExpr = parsed.scheduleExpr ?? existing.scheduleExpr;
  const nextRunAt =
    parsed.scheduleExpr !== undefined || (parsed.enabled === true && existing.enabled === 0)
      ? computeNextRunAt(nextScheduleExpr, nowMs)
      : existing.nextRunAt;

  db.update(schema.chatScheduledWorkflows)
    .set({
      ...(parsed.name !== undefined ? { name: parsed.name } : {}),
      ...(parsed.kind !== undefined ? { kind: parsed.kind } : {}),
      ...(parsed.workflowSlug !== undefined ? { workflowSlug: parsed.workflowSlug } : {}),
      ...(parsed.customPrompt !== undefined ? { customPrompt: parsed.customPrompt } : {}),
      ...(parsed.scheduleExpr !== undefined ? { scheduleExpr: nextScheduleExpr } : {}),
      ...(parsed.locale !== undefined ? { locale: parsed.locale } : {}),
      ...(parsed.targetProjectId !== undefined
        ? { targetProjectId: parsed.targetProjectId ?? null }
        : {}),
      ...(parsed.providerId !== undefined ? { providerId: parsed.providerId ?? null } : {}),
      ...(parsed.enabled !== undefined ? { enabled: parsed.enabled ? 1 : 0 } : {}),
      nextRunAt,
      updatedAt: nowMs,
    })
    .where(eq(schema.chatScheduledWorkflows.id, parsed.id))
    .run();

  const updated = db
    .select()
    .from(schema.chatScheduledWorkflows)
    .where(eq(schema.chatScheduledWorkflows.id, parsed.id))
    .get();
  if (!updated) {
    throw new ApiError(404, "Scheduled workflow not found");
  }
  return serializeWorkflow(updated);
}

export function deleteScheduledWorkflow(id: string): { deleted: boolean } {
  const db = getDb();
  const res = db
    .delete(schema.chatScheduledWorkflows)
    .where(eq(schema.chatScheduledWorkflows.id, id))
    .run();
  return { deleted: res.changes > 0 };
}

export async function executeScheduledWorkflow(
  workflowId: string,
  opts?: { nowMs?: number; skipAi?: boolean }
): Promise<{ sessionId: string; workflow: ScheduledWorkflowDTO }> {
  const db = getDb();
  const sqlite = getSqlite();
  const now = opts?.nowMs ?? Date.now();

  const row = db
    .select()
    .from(schema.chatScheduledWorkflows)
    .where(eq(schema.chatScheduledWorkflows.id, workflowId))
    .get();
  if (!row) {
    throw new ApiError(404, "Scheduled workflow not found");
  }
  const wf = serializeWorkflow(row);
  const dateLabel = new Date(now).toISOString().slice(0, 10);
  const snap = gatherStudySnapshot(now);

  try {
    const { userPrompt, assistantMarkdown, model } = await generateBriefingContent(
      wf,
      snap,
      dateLabel,
      Boolean(opts?.skipAi)
    );

    const sessionId = createId("chat");
    const userMsgId = createId("msg");
    const assistantMsgId = createId("msg");
    const nextRunAt = computeNextRunAt(wf.scheduleExpr, now);
    const sessionTitle = `[Briefing] ${wf.name} (${dateLabel})`.slice(0, 120);

    sqlite.transaction(() => {
      db.insert(schema.chatSessions)
        .values({
          id: sessionId,
          documentId: null,
          kind: "standalone",
          projectId: wf.targetProjectId ?? null,
          assistantId: "general",
          providerId: wf.providerId ?? null,
          isPinned: 0,
          title: sessionTitle,
          mode: "standard",
          customSystemPrompt: "",
          settingsJson: JSON.stringify({
            isBriefing: true,
            hasUnreadBriefing: true,
            scheduledWorkflowId: wf.id,
          }),
          rollingSummary: "",
          summaryThroughMessageId: null,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      db.insert(schema.chatMessages)
        .values([
          {
            id: userMsgId,
            sessionId,
            role: "user",
            content: userPrompt,
            parentMessageId: null,
            branchIndex: 0,
            isActiveBranch: 1,
            createdAt: now,
          },
          {
            id: assistantMsgId,
            sessionId,
            role: "assistant",
            content: assistantMarkdown,
            partsJson: JSON.stringify([
              { type: "text", text: assistantMarkdown, stepIndex: 0 },
            ]),
            metaJson: JSON.stringify({
              model: model ?? "pagewise-briefing",
              finishReason: "stop",
            }),
            parentMessageId: userMsgId,
            branchIndex: 0,
            isActiveBranch: 1,
            createdAt: now + 1,
          },
        ])
        .run();

      db.update(schema.chatScheduledWorkflows)
        .set({
          lastRunAt: now,
          nextRunAt,
          lastStatus: "ok",
          lastSessionId: sessionId,
          lastError: "",
          updatedAt: now,
        })
        .where(eq(schema.chatScheduledWorkflows.id, wf.id))
        .run();
    })();

    const updated = db
      .select()
      .from(schema.chatScheduledWorkflows)
      .where(eq(schema.chatScheduledWorkflows.id, wf.id))
      .get();
    return {
      sessionId,
      workflow: updated ? serializeWorkflow(updated) : wf,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message.slice(0, 300) : "Briefing failed";
    db.update(schema.chatScheduledWorkflows)
      .set({
        lastRunAt: now,
        nextRunAt: computeNextRunAt(wf.scheduleExpr, now),
        lastStatus: "error",
        lastError: errMsg,
        updatedAt: now,
      })
      .where(eq(schema.chatScheduledWorkflows.id, wf.id))
      .run();
    throw err;
  }
}

/**
 * Catch-up engine: executes at most 1 missed occurrence per due schedule
 * (never spams multiple briefings after days offline) and advances nextRunAt.
 */
export async function runDueScheduledWorkflows(opts?: {
  nowMs?: number;
  maxRuns?: number;
  skipAi?: boolean;
}): Promise<{ ran: Array<{ workflowId: string; sessionId: string }>; errors: number }> {
  const now = opts?.nowMs ?? Date.now();
  const maxRuns = Math.max(1, Math.min(5, opts?.maxRuns ?? 3));
  const db = getDb();

  const dueRows = db
    .select()
    .from(schema.chatScheduledWorkflows)
    .where(
      and(
        eq(schema.chatScheduledWorkflows.enabled, 1),
        lte(schema.chatScheduledWorkflows.nextRunAt, now)
      )
    )
    .orderBy(asc(schema.chatScheduledWorkflows.nextRunAt))
    .limit(maxRuns)
    .all();

  const ran: Array<{ workflowId: string; sessionId: string }> = [];
  let errors = 0;

  for (const row of dueRows) {
    try {
      const res = await executeScheduledWorkflow(row.id, {
        nowMs: now,
        skipAi: opts?.skipAi,
      });
      ran.push({ workflowId: row.id, sessionId: res.sessionId });
    } catch {
      errors += 1;
    }
  }

  return { ran, errors };
}

export function ensureInAppSchedulerStarted(): void {
  if (process.env.NODE_ENV === "test") return;
  if (globalThis.__pwInAppSchedulerTimer) return;

  const timer = setInterval(() => {
    if (globalThis.__pwInAppSchedulerRunning) return;
    globalThis.__pwInAppSchedulerRunning = true;
    void runDueScheduledWorkflows()
      .catch(() => {})
      .finally(() => {
        globalThis.__pwInAppSchedulerRunning = false;
      });
  }, 60_000);
  if (typeof timer.unref === "function") {
    timer.unref();
  }
  globalThis.__pwInAppSchedulerTimer = timer;
}
