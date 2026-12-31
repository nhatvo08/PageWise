import { and, desc, eq } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";
import type {
  AskQuestionPrompt,
  ChatSurface,
  ContextBudgetSnapshot,
  ExecutionMode,
  InteractivePlanProposal,
  PendingApprovalItem,
  PermissionRuleScope,
  RunPauseKind,
  ToolPermissionPolicy,
  WorkspaceDomainId,
} from "@/core";
import type { ModelMessage } from "ai";
import type { ChatMessagePart, ChatRuntimeOptions } from "../types";
import type { OffloadedToolEntry } from "./context-engine";
import { upsertPermissionRule } from "./permission-rules";

export type RunCheckpointStatus =
  | "running"
  | "paused_for_approval"
  | "paused_for_question"
  | "paused_for_plan"
  | "awaiting_client_tool"
  | "completed"
  | "failed"
  | "aborted";

export interface SerializedHarnessLoopState {
  system?: string;
  messages?: ModelMessage[];
  maxSteps?: number;
  activatedDomains?: WorkspaceDomainId[];
  dynamicActiveTools?: string[];
  offloadedEntries?: OffloadedToolEntry[];
  executionMode?: ExecutionMode;
  planProposal?: InteractivePlanProposal | null;
  questionPrompt?: AskQuestionPrompt | null;
  toolCallId?: string;
  toolName?: string;
}

export interface RunCheckpointRecord {
  id: string;
  sessionId: string;
  surface: ChatSurface;
  assistantMessageId: string;
  status: RunCheckpointStatus;
  pauseKind: RunPauseKind;
  stepIndex: number;
  pendingApproval: PendingApprovalItem | null;
  checkpointPayload: Record<string, unknown>;
  serializedLoopState: SerializedHarnessLoopState;
  contextBudget: ContextBudgetSnapshot | null;
  createdAt: number;
  updatedAt: number;
}

export function saveRunCheckpoint(input: {
  id: string;
  sessionId: string;
  surface?: ChatSurface;
  assistantMessageId: string;
  status: RunCheckpointStatus;
  pauseKind?: RunPauseKind;
  stepIndex?: number;
  pendingApproval?: PendingApprovalItem | null;
  checkpointPayload?: Record<string, unknown>;
  serializedLoopState?: SerializedHarnessLoopState;
  contextBudget?: ContextBudgetSnapshot | null;
}): RunCheckpointRecord {
  const db = getDb();
  const now = Date.now();
  const existing = db
    .select()
    .from(schema.chatRunCheckpoints)
    .where(eq(schema.chatRunCheckpoints.id, input.id))
    .get();

  const surface = input.surface ?? (existing?.surface as ChatSurface) ?? "reader";
  const pauseKind: RunPauseKind =
    input.pauseKind ?? (existing?.pauseKind as RunPauseKind) ?? "approval";
  const stepIndex = input.stepIndex ?? existing?.stepIndex ?? 0;
  const pendingApprovalJson = JSON.stringify(input.pendingApproval ?? null);
  const checkpointPayloadJson = JSON.stringify(input.checkpointPayload ?? {});
  const serializedLoopStateJson = JSON.stringify(
    input.serializedLoopState ??
      (existing
        ? safeJsonParse<SerializedHarnessLoopState>(existing.serializedLoopStateJson, {})
        : {})
  );
  const contextBudgetJson = JSON.stringify(input.contextBudget ?? null);

  if (existing) {
    db.update(schema.chatRunCheckpoints)
      .set({
        status: input.status,
        pauseKind,
        stepIndex,
        pendingApprovalJson,
        checkpointPayloadJson,
        serializedLoopStateJson,
        contextBudgetJson,
        updatedAt: now,
      })
      .where(eq(schema.chatRunCheckpoints.id, input.id))
      .run();
  } else {
    db.insert(schema.chatRunCheckpoints)
      .values({
        id: input.id,
        sessionId: input.sessionId,
        surface,
        assistantMessageId: input.assistantMessageId,
        status: input.status,
        pauseKind,
        stepIndex,
        pendingApprovalJson,
        checkpointPayloadJson,
        serializedLoopStateJson,
        contextBudgetJson,
        createdAt: now,
        updatedAt: now,
      })
      .run();
  }

  return {
    id: input.id,
    sessionId: input.sessionId,
    surface,
    assistantMessageId: input.assistantMessageId,
    status: input.status,
    pauseKind,
    stepIndex,
    pendingApproval: input.pendingApproval ?? null,
    checkpointPayload: input.checkpointPayload ?? {},
    serializedLoopState:
      input.serializedLoopState ??
      (existing
        ? safeJsonParse<SerializedHarnessLoopState>(existing.serializedLoopStateJson, {})
        : {}),
    contextBudget: input.contextBudget ?? null,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
}

function hydrateCheckpointRow(
  row: typeof schema.chatRunCheckpoints.$inferSelect
): RunCheckpointRecord {
  return {
    id: row.id,
    sessionId: row.sessionId,
    surface: (row.surface as ChatSurface) || "reader",
    assistantMessageId: row.assistantMessageId,
    status: (row.status as RunCheckpointStatus) || "running",
    pauseKind: (row.pauseKind as RunPauseKind) || "approval",
    stepIndex: row.stepIndex,
    pendingApproval: safeJsonParse<PendingApprovalItem | null>(
      row.pendingApprovalJson,
      null
    ),
    checkpointPayload: safeJsonParse<Record<string, unknown>>(
      row.checkpointPayloadJson,
      {}
    ),
    serializedLoopState: safeJsonParse<SerializedHarnessLoopState>(
      row.serializedLoopStateJson,
      {}
    ),
    contextBudget: safeJsonParse<ContextBudgetSnapshot | null>(
      row.contextBudgetJson,
      null
    ),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function getRunCheckpoint(runId: string): RunCheckpointRecord | null {
  const db = getDb();
  const row = db
    .select()
    .from(schema.chatRunCheckpoints)
    .where(eq(schema.chatRunCheckpoints.id, runId))
    .get();
  return row ? hydrateCheckpointRow(row) : null;
}

export function listPendingApprovalsForSession(
  sessionId: string
): RunCheckpointRecord[] {
  const db = getDb();
  const rows = db
    .select()
    .from(schema.chatRunCheckpoints)
    .where(
      and(
        eq(schema.chatRunCheckpoints.sessionId, sessionId),
        eq(schema.chatRunCheckpoints.status, "paused_for_approval")
      )
    )
    .orderBy(desc(schema.chatRunCheckpoints.updatedAt))
    .all();
  return rows.map(hydrateCheckpointRow);
}

/**
 * Persists a session-level "always allow tool" rule into `chat_sessions.settings_json`
 * so subsequent steps and turns auto-approve that tool cleanly.
 */
function addSessionAlwaysAllowTool(
  sessionId: string,
  toolName: string,
  surface: ChatSurface = "reader"
): ToolPermissionPolicy {
  const db = getDb();
  const isCourse = surface === "course";
  const sessionRow = isCourse
    ? db
        .select({ settingsJson: schema.courseChatSessions.settingsJson })
        .from(schema.courseChatSessions)
        .where(eq(schema.courseChatSessions.id, sessionId))
        .get()
    : db
        .select({ settingsJson: schema.chatSessions.settingsJson })
        .from(schema.chatSessions)
        .where(eq(schema.chatSessions.id, sessionId))
        .get();

  const current = safeJsonParse<ChatRuntimeOptions>(
    sessionRow?.settingsJson,
    {}
  );
  const existing = Array.isArray(current.alwaysAllowTools)
    ? current.alwaysAllowTools
    : [];
  const nextAllow = existing.includes(toolName)
    ? existing
    : [...existing, toolName];

  const updated: ChatRuntimeOptions = {
    ...current,
    alwaysAllowTools: nextAllow,
  };

  if (sessionRow) {
    if (isCourse) {
      db.update(schema.courseChatSessions)
        .set({
          settingsJson: JSON.stringify(updated),
          updatedAt: Date.now(),
        })
        .where(eq(schema.courseChatSessions.id, sessionId))
        .run();
    } else {
      db.update(schema.chatSessions)
        .set({
          settingsJson: JSON.stringify(updated),
          updatedAt: Date.now(),
        })
        .where(eq(schema.chatSessions.id, sessionId))
        .run();
    }
  }

  return {
    autoApproveSafeWrites: updated.autoApproveSafeWrites,
    alwaysAllowTools: nextAllow,
    deniedTools: updated.deniedTools,
  };
}

interface ApprovalDecision {
  runId: string;
  approvalId?: string;
  decision: "approve" | "reject" | "approve_always";
  reason?: string;
  savePatternRule?: {
    scope: PermissionRuleScope;
    toolPattern: string;
    argPattern?: string;
  };
}

export function resolveRunApprovalDecision(args: ApprovalDecision) {
  return getSqlite().transaction(() => applyDecision(args))();
}

function applyDecision(args: ApprovalDecision): {
  checkpoint: RunCheckpointRecord;
  policy?: ToolPermissionPolicy;
} | null {
  const checkpoint = getRunCheckpoint(args.runId);
  if (!checkpoint || checkpoint.status !== "paused_for_approval") {
    return null;
  }

  if (args.approvalId && checkpoint.pendingApproval?.id !== args.approvalId) return null;
  const db = getDb();
  const isCourse = checkpoint.surface === "course";
  const message = isCourse
    ? db
        .select({ partsJson: schema.courseChatMessages.partsJson })
        .from(schema.courseChatMessages)
        .where(
          and(
            eq(schema.courseChatMessages.sessionId, checkpoint.sessionId),
            eq(schema.courseChatMessages.id, checkpoint.assistantMessageId),
            eq(schema.courseChatMessages.role, "assistant")
          )
        )
        .get()
    : db
        .select({ partsJson: schema.chatMessages.partsJson })
        .from(schema.chatMessages)
        .where(
          and(
            eq(schema.chatMessages.sessionId, checkpoint.sessionId),
            eq(schema.chatMessages.id, checkpoint.assistantMessageId),
            eq(schema.chatMessages.role, "assistant")
          )
        )
        .get();
  if (message) {
    const parts = safeJsonParse<ChatMessagePart[]>(message.partsJson, []);
    const prompt = parts.find((part) =>
      part.type === "approval-prompt" && part.runId === checkpoint.id &&
      part.id === checkpoint.pendingApproval?.id
    );
    if (prompt?.type !== "approval-prompt" || prompt.status !== "pending") return null;
    prompt.status = args.decision === "reject" ? "rejected" : "approved";
    if (isCourse) {
      db.update(schema.courseChatMessages)
        .set({ partsJson: JSON.stringify(parts) })
        .where(eq(schema.courseChatMessages.id, checkpoint.assistantMessageId))
        .run();
    } else {
      db.update(schema.chatMessages)
        .set({ partsJson: JSON.stringify(parts) })
        .where(eq(schema.chatMessages.id, checkpoint.assistantMessageId))
        .run();
    }
  } else if (args.approvalId) {
    // A card submitted by the UI must still belong to a saved assistant message.
    return null;
  }

  let policy: ToolPermissionPolicy | undefined;
  if (args.decision === "approve_always" && checkpoint.pendingApproval?.toolName) {
    policy = addSessionAlwaysAllowTool(
      checkpoint.sessionId,
      checkpoint.pendingApproval.toolName,
      checkpoint.surface
    );
  }
  if (args.decision !== "reject" && args.savePatternRule?.toolPattern) {
    const projectId =
      typeof checkpoint.checkpointPayload?.projectId === "string"
        ? checkpoint.checkpointPayload.projectId
        : null;
    upsertPermissionRule({
      scope: args.savePatternRule.scope,
      projectId,
      sessionId: checkpoint.sessionId,
      toolPattern: args.savePatternRule.toolPattern,
      argPattern: args.savePatternRule.argPattern ?? "",
      decision: "allow",
      note: `Approved from run ${checkpoint.id}`,
    });
  }

  const nextStatus: RunCheckpointStatus =
    args.decision === "reject" ? "aborted" : "completed";

  const updated = saveRunCheckpoint({
    id: checkpoint.id,
    sessionId: checkpoint.sessionId,
    surface: checkpoint.surface,
    assistantMessageId: checkpoint.assistantMessageId,
    status: nextStatus,
    stepIndex: checkpoint.stepIndex,
    pendingApproval: null,
    checkpointPayload: {
      ...checkpoint.checkpointPayload,
      lastDecision: args.decision,
      lastDecisionReason: args.reason ?? null,
      resolvedToolCall: checkpoint.pendingApproval,
    },
    contextBudget: checkpoint.contextBudget,
  });

  return { checkpoint: updated, policy };
}
