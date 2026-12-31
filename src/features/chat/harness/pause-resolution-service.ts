import { eq } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";
import type { AskQuestionAnswers, ExecutionMode } from "@/core";
import type { ChatRuntimeOptions } from "../types";
import { loadAssistantMessageParts, saveAssistantMessageParts } from "./checkpoint-message";
import {
  getRunCheckpoint,
  saveRunCheckpoint,
  type RunCheckpointRecord,
} from "./run-checkpoint-service";

export function resolveRunQuestionAnswer(args: {
  runId: string;
  questionId?: string;
  answers: AskQuestionAnswers;
  dismissed?: boolean;
}): { checkpoint: RunCheckpointRecord; formattedAnswers: string } | null {
  return getSqlite().transaction(() => {
    const checkpoint = getRunCheckpoint(args.runId);
    if (!checkpoint || checkpoint.status !== "paused_for_question") {
      return null;
    }

    const prompt = checkpoint.serializedLoopState.questionPrompt;
    if (args.questionId && prompt && prompt.id !== args.questionId) {
      return null;
    }

    const { parts, exists } = loadAssistantMessageParts(checkpoint);
    if (exists) {
      const target = parts.find(
        (p) =>
          p.type === "ask-question" &&
          p.runId === checkpoint.id &&
          (!args.questionId || p.id === args.questionId)
      );
      if (target && target.type === "ask-question") {
        target.status = args.dismissed ? "dismissed" : "answered";
        target.answers = args.answers;
        saveAssistantMessageParts(checkpoint, parts);
      }
    }

    const lines: string[] = [];
    if (prompt?.questions?.length) {
      for (const q of prompt.questions) {
        const picked = args.answers[q.id] ?? [];
        lines.push(`- ${q.question}: ${picked.length ? picked.join(", ") : "(skipped)"}`);
      }
    } else {
      for (const [k, v] of Object.entries(args.answers)) {
        lines.push(`- ${k}: ${v.join(", ")}`);
      }
    }
    const formattedAnswers = lines.join("\n");

    const updated = saveRunCheckpoint({
      id: checkpoint.id,
      sessionId: checkpoint.sessionId,
      surface: checkpoint.surface,
      assistantMessageId: checkpoint.assistantMessageId,
      status: args.dismissed ? "aborted" : "completed",
      pauseKind: "question",
      stepIndex: checkpoint.stepIndex,
      pendingApproval: null,
      checkpointPayload: {
        ...checkpoint.checkpointPayload,
        questionAnswers: args.answers,
        questionDismissed: Boolean(args.dismissed),
      },
      serializedLoopState: checkpoint.serializedLoopState,
      contextBudget: checkpoint.contextBudget,
    });

    return { checkpoint: updated, formattedAnswers };
  })();
}

export function resolveRunPlanDecision(args: {
  runId: string;
  planId?: string;
  decision: "approve" | "reject" | "revise";
  nextMode?: Exclude<ExecutionMode, "ask" | "plan">;
  feedback?: string;
}): { checkpoint: RunCheckpointRecord; nextMode: ExecutionMode } | null {
  return getSqlite().transaction(() => {
    const checkpoint = getRunCheckpoint(args.runId);
    if (!checkpoint || checkpoint.status !== "paused_for_plan") {
      return null;
    }

    const plan = checkpoint.serializedLoopState.planProposal;
    if (args.planId && plan && plan.id !== args.planId) {
      return null;
    }

    const nextMode: ExecutionMode =
      args.decision === "approve"
        ? args.nextMode ?? "guided"
        : "plan";

    const { parts, exists } = loadAssistantMessageParts(checkpoint);
    if (exists) {
      const target = parts.find(
        (p) =>
          p.type === "plan-proposal" &&
          p.runId === checkpoint.id &&
          (!args.planId || p.id === args.planId)
      );
      if (target && target.type === "plan-proposal") {
        target.plan = {
          ...target.plan,
          status:
            args.decision === "approve"
              ? "approved"
              : args.decision === "reject"
                ? "rejected"
                : "pending",
          approvedMode:
            args.decision === "approve" ? (nextMode as "guided" | "autonomous") : undefined,
          userFeedback: args.feedback,
        };
        saveAssistantMessageParts(checkpoint, parts);
      }
    }

    // Persist upgraded execution mode on the chat session when approved
    if (args.decision === "approve" && checkpoint.surface !== "course") {
      const db = getDb();
      const row = db
        .select({ settingsJson: schema.chatSessions.settingsJson })
        .from(schema.chatSessions)
        .where(eq(schema.chatSessions.id, checkpoint.sessionId))
        .get();
      if (row) {
        const cur = safeJsonParse<ChatRuntimeOptions>(row.settingsJson, {});
        const updatedSettings: ChatRuntimeOptions = {
          ...cur,
          executionMode: nextMode,
          autonomyMode: nextMode === "autonomous" ? "autonomous" : "guided",
          autoApproveSafeWrites: nextMode === "autonomous",
        };
        db.update(schema.chatSessions)
          .set({ settingsJson: JSON.stringify(updatedSettings), updatedAt: Date.now() })
          .where(eq(schema.chatSessions.id, checkpoint.sessionId))
          .run();
      }
    }

    const updated = saveRunCheckpoint({
      id: checkpoint.id,
      sessionId: checkpoint.sessionId,
      surface: checkpoint.surface,
      assistantMessageId: checkpoint.assistantMessageId,
      status: args.decision === "reject" ? "aborted" : "completed",
      pauseKind: "plan_review",
      stepIndex: checkpoint.stepIndex,
      pendingApproval: null,
      checkpointPayload: {
        ...checkpoint.checkpointPayload,
        planDecision: args.decision,
        planFeedback: args.feedback ?? null,
        approvedMode: nextMode,
      },
      serializedLoopState: {
        ...checkpoint.serializedLoopState,
        executionMode: nextMode,
      },
      contextBudget: checkpoint.contextBudget,
    });

    return { checkpoint: updated, nextMode };
  })();
}
