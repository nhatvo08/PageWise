import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import type {
  CustomSubagentPreset,
  SubagentDiffStatus,
  SubagentExecutionMode,
  SubagentFileDiff,
  SubagentRunRecord,
  SubagentRunStatus,
  SubagentTranscriptMessage,
  SubAgentToolTrace,
} from "@/core";

interface BgRegistry {
  controllers: Map<string, AbortController>;
}

declare global {
  var __pwSubagentBgRegistry: BgRegistry | undefined;
}

function getBgRegistry(): BgRegistry {
  return (globalThis.__pwSubagentBgRegistry ??= {
    controllers: new Map(),
  });
}

export function registerBackgroundSubagent(
  subagentId: string,
  controller: AbortController
): void {
  getBgRegistry().controllers.set(subagentId, controller);
}

export function unregisterBackgroundSubagent(subagentId: string): void {
  getBgRegistry().controllers.delete(subagentId);
}

export function abortBackgroundSubagent(subagentId: string): boolean {
  const ctrl = getBgRegistry().controllers.get(subagentId);
  if (ctrl) {
    ctrl.abort();
    getBgRegistry().controllers.delete(subagentId);
  }
  const existing = getSubagentRun(subagentId);
  if (!existing || existing.status !== "running") return Boolean(ctrl);
  updateSubagentRun(subagentId, {
    status: "aborted",
    error: "Aborted by user",
  });
  return true;
}

function rowToRun(
  row: typeof schema.chatSubagentRuns.$inferSelect
): SubagentRunRecord {
  return {
    id: row.id,
    parentSessionId: row.parentSessionId,
    parentRunId: row.parentRunId ?? null,
    agentType: row.agentType,
    role: row.role,
    mode: (row.mode as SubagentExecutionMode) || "sync",
    status: (row.status as SubagentRunStatus) || "running",
    summary: row.summary,
    messages: safeJsonParse<SubagentTranscriptMessage[]>(row.messagesJson, []),
    toolCalls: safeJsonParse<SubAgentToolTrace[]>(row.toolCallsJson, []),
    sandboxBranchId: row.sandboxBranchId ?? null,
    proposedDiffs: safeJsonParse<SubagentFileDiff[]>(row.proposedDiffsJson, []),
    diffStatus: (row.diffStatus as SubagentDiffStatus) || "none",
    durationMs: row.durationMs,
    inputTokens: row.inputTokens,
    outputTokens: row.outputTokens,
    error: row.errorMessage ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function createSubagentRun(input: {
  id?: string;
  parentSessionId: string;
  parentRunId?: string | null;
  agentType: string;
  role: string;
  mode: SubagentExecutionMode;
  initialTask: string;
  sandboxBranchId?: string | null;
}): SubagentRunRecord {
  const now = Date.now();
  const id = input.id || createId("sub");
  const messages: SubagentTranscriptMessage[] = [
    { role: "user", text: input.initialTask, createdAt: now },
  ];
  const row = {
    id,
    parentSessionId: input.parentSessionId,
    parentRunId: input.parentRunId ?? null,
    agentType: input.agentType,
    role: input.role,
    mode: input.mode,
    status: "running" as const,
    summary: input.initialTask.slice(0, 160),
    messagesJson: JSON.stringify(messages),
    toolCallsJson: "[]",
    sandboxBranchId: input.sandboxBranchId ?? null,
    proposedDiffsJson: "[]",
    diffStatus: "none" as const,
    durationMs: 0,
    inputTokens: 0,
    outputTokens: 0,
    errorMessage: null,
    createdAt: now,
    updatedAt: now,
  };
  getDb().insert(schema.chatSubagentRuns).values(row).run();
  return rowToRun(row);
}

export function updateSubagentRun(
  id: string,
  patch: Partial<{
    status: SubagentRunStatus;
    summary: string;
    messages: SubagentTranscriptMessage[];
    toolCalls: SubAgentToolTrace[];
    sandboxBranchId: string | null;
    proposedDiffs: SubagentFileDiff[];
    diffStatus: SubagentDiffStatus;
    durationMs: number;
    inputTokens: number;
    outputTokens: number;
    error: string | null;
  }>
): SubagentRunRecord | null {
  const db = getDb();
  const existing = db
    .select()
    .from(schema.chatSubagentRuns)
    .where(eq(schema.chatSubagentRuns.id, id))
    .get();
  if (!existing) return null;

  const now = Date.now();
  const updates = {
    status: patch.status ?? existing.status,
    summary: patch.summary ?? existing.summary,
    messagesJson:
      patch.messages !== undefined
        ? JSON.stringify(patch.messages)
        : existing.messagesJson,
    toolCallsJson:
      patch.toolCalls !== undefined
        ? JSON.stringify(patch.toolCalls)
        : existing.toolCallsJson,
    sandboxBranchId:
      patch.sandboxBranchId !== undefined
        ? patch.sandboxBranchId
        : existing.sandboxBranchId,
    proposedDiffsJson:
      patch.proposedDiffs !== undefined
        ? JSON.stringify(patch.proposedDiffs)
        : existing.proposedDiffsJson,
    diffStatus: patch.diffStatus ?? existing.diffStatus,
    durationMs: patch.durationMs ?? existing.durationMs,
    inputTokens: patch.inputTokens ?? existing.inputTokens,
    outputTokens: patch.outputTokens ?? existing.outputTokens,
    errorMessage: patch.error !== undefined ? patch.error : existing.errorMessage,
    updatedAt: now,
  };

  db.update(schema.chatSubagentRuns)
    .set(updates)
    .where(eq(schema.chatSubagentRuns.id, id))
    .run();

  return rowToRun({ ...existing, ...updates });
}

export function getSubagentRun(id: string): SubagentRunRecord | null {
  const row = getDb()
    .select()
    .from(schema.chatSubagentRuns)
    .where(eq(schema.chatSubagentRuns.id, id))
    .get();
  return row ? rowToRun(row) : null;
}

export function listSubagentRunsForSession(
  sessionId: string,
  limit = 30
): SubagentRunRecord[] {
  const rows = getDb()
    .select()
    .from(schema.chatSubagentRuns)
    .where(eq(schema.chatSubagentRuns.parentSessionId, sessionId))
    .orderBy(desc(schema.chatSubagentRuns.updatedAt))
    .limit(limit)
    .all();
  return rows.map(rowToRun);
}

function rowToPreset(
  row: typeof schema.chatCustomSubagents.$inferSelect
): CustomSubagentPreset {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    systemPrompt: row.systemPrompt,
    allowSandboxWrite: row.allowSandboxWrite === 1,
    maxSteps: row.maxSteps,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function listCustomSubagents(): CustomSubagentPreset[] {
  const rows = getDb()
    .select()
    .from(schema.chatCustomSubagents)
    .orderBy(desc(schema.chatCustomSubagents.updatedAt))
    .all();
  return rows.map(rowToPreset);
}

export function getCustomSubagentBySlug(slug: string): CustomSubagentPreset | null {
  const clean = slug.trim().toLowerCase();
  const row = getDb()
    .select()
    .from(schema.chatCustomSubagents)
    .where(eq(schema.chatCustomSubagents.slug, clean))
    .get();
  return row ? rowToPreset(row) : null;
}

export function upsertCustomSubagent(input: {
  id?: string;
  slug: string;
  name: string;
  description?: string;
  systemPrompt: string;
  allowSandboxWrite?: boolean;
  maxSteps?: number;
}): CustomSubagentPreset {
  const db = getDb();
  const now = Date.now();
  const slug = input.slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const name = input.name.trim().slice(0, 80);
  const description = (input.description ?? "").trim().slice(0, 300);
  const systemPrompt = input.systemPrompt.trim().slice(0, 6_000);
  const allowSandboxWrite = input.allowSandboxWrite ? 1 : 0;
  const maxSteps = Math.max(2, Math.min(16, Math.round(input.maxSteps ?? 8)));

  if (input.id) {
    const existing = db
      .select()
      .from(schema.chatCustomSubagents)
      .where(eq(schema.chatCustomSubagents.id, input.id))
      .get();
    if (existing) {
      db.update(schema.chatCustomSubagents)
        .set({ slug, name, description, systemPrompt, allowSandboxWrite, maxSteps, updatedAt: now })
        .where(eq(schema.chatCustomSubagents.id, input.id))
        .run();
      return rowToPreset({
        ...existing,
        slug,
        name,
        description,
        systemPrompt,
        allowSandboxWrite,
        maxSteps,
        updatedAt: now,
      });
    }
  }

  const row = {
    id: createId("csub"),
    slug: slug || `agent-${now.toString(36)}`,
    name,
    description,
    systemPrompt,
    allowSandboxWrite,
    maxSteps,
    createdAt: now,
    updatedAt: now,
  };
  db.insert(schema.chatCustomSubagents).values(row).run();
  return rowToPreset(row);
}

export function deleteCustomSubagent(id: string): boolean {
  const db = getDb();
  const existing = db
    .select({ id: schema.chatCustomSubagents.id })
    .from(schema.chatCustomSubagents)
    .where(eq(schema.chatCustomSubagents.id, id))
    .get();
  if (!existing) return false;
  db.delete(schema.chatCustomSubagents)
    .where(eq(schema.chatCustomSubagents.id, id))
    .run();
  return true;
}
