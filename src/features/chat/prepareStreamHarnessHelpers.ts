import type { ModelMessage } from "ai";
import {
  evaluateToolPermission,
  resolveExecutionMode,
  resolveToolRiskLevel,
  type AskQuestionPrompt,
  type ContextBudgetSnapshot,
  type InteractivePlanProposal,
  type PendingApprovalItem,
} from "@/core";
import { createId } from "@/lib/utils";
import {
  buildApprovalDiffPreview,
  captureTurnCheckpoint,
  DIRECT_MUTATION_REVIEW_TOOLS,
  saveRunCheckpoint,
  type HarnessLoopController,
  type SerializedHarnessLoopState,
  type ToolOutputOffloadStore,
} from "./harness";
import { getToolLabel } from "./stream-event-helpers";
import type { ChatMessagePart, ChatStreamEvent } from "./types";
import type { StreamRunnerArgs } from "./stream-runner";

export interface HarnessPauseContext {
  args: StreamRunnerArgs;
  effectiveRunId: string;
  initialBudget: ContextBudgetSnapshot;
  harnessController: HarnessLoopController;
  offloadStore: ToolOutputOffloadStore;
  timelineParts: ChatMessagePart[];
  pendingPostFinishEvents: ChatStreamEvent[];
  emitLiveEvent: (ev: ChatStreamEvent) => void;
}

export function buildSerializedLoopState(
  ctx: HarnessPauseContext,
  extra?: Partial<SerializedHarnessLoopState>
): SerializedHarnessLoopState {
  const latestMsgs: ModelMessage[] =
    ctx.harnessController.getLatestMessages?.() ?? ctx.args.messages;
  return {
    system: ctx.args.system,
    messages: latestMsgs,
    maxSteps: ctx.harnessController.maxSteps,
    activatedDomains: ctx.harnessController.state.activatedDomains,
    dynamicActiveTools: ctx.harnessController.state.dynamicActiveTools,
    offloadedEntries: ctx.offloadStore.exportEntries(),
    executionMode: resolveExecutionMode(ctx.args.permissionPolicy),
    ...extra,
  };
}

export function maybeCapturePreMutationCheckpoint(
  ctx: HarnessPauseContext,
  toolName: string,
  input: unknown
): void {
  const { args, emitLiveEvent } = ctx;
  if (!args.sessionId || !args.userMessageId || args.surface === "course") return;
  const risk = resolveToolRiskLevel(toolName);
  const isMutating =
    risk !== "safe" ||
    /^(?:sandbox_write_|sandbox_edit_|sandbox_delete_|write_artifact$|create_artifact_file$)/.test(
      toolName
    );
  if (!isMutating) return;

  const rec = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const noteIds: string[] = [];
  if (typeof rec.noteId === "string" && rec.noteId) noteIds.push(rec.noteId);
  if (typeof rec.id === "string" && toolName.includes("note")) noteIds.push(rec.id);
  const targetLabel =
    typeof rec.relativePath === "string"
      ? `sandbox:${rec.relativePath}`
      : typeof rec.artifactKey === "string"
        ? `artifact:${rec.artifactKey}`
        : typeof rec.title === "string" && toolName.includes("note")
          ? `note:${rec.title}`
          : toolName;

  try {
    const summary = captureTurnCheckpoint({
      sessionId: args.sessionId,
      projectId: args.projectId ?? null,
      userMessageId: args.userMessageId,
      assistantMessageId: args.assistantId,
      touchedTarget: targetLabel,
      noteIds: noteIds.length ? noteIds : undefined,
      captureSandbox: true,
    });
    emitLiveEvent({ type: "turn-checkpoint", checkpoint: summary });
  } catch {
    // Non-fatal: checkpoint capture must never break tool execution
  }
}

export async function evaluateHarnessPermissionGate(
  ctx: HarnessPauseContext,
  call: {
    toolName: string;
    toolCallId: string;
    input: unknown;
    stepIndex: number;
    confirm?: string;
  }
): Promise<{ allow: boolean; overrideOutput?: unknown }> {
  const { args, harnessController, initialBudget, timelineParts, pendingPostFinishEvents } = ctx;
  const { toolName, toolCallId, input, stepIndex, confirm } = call;

  const { decision, riskLevel } = evaluateToolPermission(
    toolName,
    args.permissionPolicy,
    undefined,
    input
  );
  const deny = (error: string) => ({ allow: false, overrideOutput: { ok: false, error } });

  if (decision === "deny") {
    return deny(
      args.locale === "vi"
        ? `Công cụ "${toolName}" không được phép trong chế độ hoặc quy tắc phiên này.`
        : `Tool "${toolName}" is denied by the active execution mode or permission rule.`
    );
  }

  const needsConfirmation =
    confirm && !args.permissionPolicy?.alwaysAllowTools?.includes(toolName);
  const dangerous =
    args.pauseOnDangerousTools && decision === "ask" && riskLevel === "dangerous";
  const guidedDirectMutation =
    args.pauseOnDangerousTools &&
    decision === "ask" &&
    riskLevel === "review" &&
    DIRECT_MUTATION_REVIEW_TOOLS.has(toolName);

  if (!needsConfirmation && !dangerous && !guidedDirectMutation) {
    maybeCapturePreMutationCheckpoint(ctx, toolName, input);
    return { allow: true };
  }

  if (!args.sessionId || !args.pauseOnDangerousTools) {
    return deny(
      confirm ||
        (args.locale === "vi"
          ? "Cần phiên để phê duyệt."
          : "Approval requires an active session.")
    );
  }

  const state = harnessController.state;
  const runId = state.pendingApprovals.length
    ? createId("run")
    : args.runId || createId("run");
  const diffPreview = buildApprovalDiffPreview({
    toolName,
    input,
    sessionId: args.sessionId,
    projectId: args.projectId ?? null,
    locale: args.locale,
  });
  const approval: PendingApprovalItem = {
    id: createId("apr"),
    toolCallId,
    toolName,
    stepIndex,
    riskLevel,
    label: confirm || diffPreview?.title || getToolLabel(toolName, args.locale),
    args: input && typeof input === "object" ? (input as Record<string, unknown>) : undefined,
    diffPreview,
  };

  try {
    saveRunCheckpoint({
      id: runId,
      sessionId: args.sessionId,
      surface: args.surface ?? "reader",
      assistantMessageId: args.assistantId,
      status: "paused_for_approval",
      pauseKind: "approval",
      stepIndex,
      pendingApproval: approval,
      checkpointPayload: {
        toolName,
        toolInput: input && typeof input === "object" ? input : {},
        locale: args.locale,
        projectId: args.projectId ?? null,
        documentId: args.documentId,
        courseId: args.courseId,
        providerId: args.providerCfg.id,
      },
      serializedLoopState: buildSerializedLoopState(ctx, { toolCallId, toolName }),
      contextBudget: initialBudget,
    });
  } catch {
    return deny(
      args.locale === "vi"
        ? "Không lưu được yêu cầu phê duyệt."
        : "Could not save the approval request."
    );
  }

  state.pausedForApproval = true;
  state.pendingApprovals.push(approval);
  timelineParts.push({
    type: "approval-prompt",
    id: approval.id,
    runId,
    approval,
    status: "pending",
    stepIndex,
  });
  pendingPostFinishEvents.push({ type: "approval-required", runId, approval });
  return { allow: false };
}

export function pauseRunForQuestion(
  ctx: HarnessPauseContext,
  prompt: AskQuestionPrompt
): void {
  const { args, effectiveRunId, harnessController, initialBudget, timelineParts, pendingPostFinishEvents } = ctx;
  if (!args.sessionId) return;
  const runId = args.runId || effectiveRunId;
  const normalizedPrompt: AskQuestionPrompt = { ...prompt, runId };
  const stepIndex = harnessController.state.stepIndex;

  saveRunCheckpoint({
    id: runId,
    sessionId: args.sessionId,
    surface: args.surface ?? "standalone",
    assistantMessageId: args.assistantId,
    status: "paused_for_question",
    pauseKind: "question",
    stepIndex,
    pendingApproval: null,
    checkpointPayload: {
      locale: args.locale,
      projectId: args.projectId ?? null,
      documentId: args.documentId,
      courseId: args.courseId,
      providerId: args.providerCfg.id,
    },
    serializedLoopState: buildSerializedLoopState(ctx, {
      questionPrompt: normalizedPrompt,
      toolName: "ask_user_question",
    }),
    contextBudget: initialBudget,
  });

  harnessController.state.pausedForApproval = true;
  timelineParts.push({
    type: "ask-question",
    id: normalizedPrompt.id,
    runId,
    prompt: normalizedPrompt,
    status: "pending",
    stepIndex,
  });
  pendingPostFinishEvents.push({
    type: "question-required",
    runId,
    prompt: normalizedPrompt,
  });
}

export function pauseRunForPlanReview(
  ctx: HarnessPauseContext,
  plan: InteractivePlanProposal
): void {
  const { args, effectiveRunId, harnessController, initialBudget, timelineParts, pendingPostFinishEvents } = ctx;
  if (!args.sessionId) return;
  const runId = args.runId || effectiveRunId;
  const normalizedPlan: InteractivePlanProposal = { ...plan, runId };
  const stepIndex = harnessController.state.stepIndex;

  saveRunCheckpoint({
    id: runId,
    sessionId: args.sessionId,
    surface: args.surface ?? "standalone",
    assistantMessageId: args.assistantId,
    status: "paused_for_plan",
    pauseKind: "plan_review",
    stepIndex,
    pendingApproval: null,
    checkpointPayload: {
      locale: args.locale,
      projectId: args.projectId ?? null,
      documentId: args.documentId,
      courseId: args.courseId,
      providerId: args.providerCfg.id,
    },
    serializedLoopState: buildSerializedLoopState(ctx, {
      planProposal: normalizedPlan,
      toolName: "submit_execution_plan",
    }),
    contextBudget: initialBudget,
  });

  harnessController.state.pausedForApproval = true;
  timelineParts.push({
    type: "plan-proposal",
    id: normalizedPlan.id,
    runId,
    plan: normalizedPlan,
    stepIndex,
  });
  pendingPostFinishEvents.push({
    type: "plan-proposal",
    runId,
    plan: normalizedPlan,
  });
}
