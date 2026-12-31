import { and, eq } from "drizzle-orm";
import type { ModelMessage, ToolSet } from "ai";
import { getDb, schema } from "@/db";
import { createLanguageModelFromConfig } from "@/lib/ai/provider-factory";
import { resolveAiTaskRuntime } from "@/features/settings/server";
import { safeJsonParse } from "@/lib/utils";
import type { ExecutionMode } from "@/core";
import type { ChatCitation, ChatMessageMeta, ChatMessagePart, ChatRuntimeOptions } from "../types";
import { runChatStream } from "../stream-runner";
import { buildSkillAgentTools } from "../skills-tools";
import { buildWorkspaceSandboxTool } from "../workspace-sandbox-tool";
import { resolveActivePermissionRules } from "./permission-rules";
import {
  buildFullWorkspaceDomainTools,
  buildWorkspaceHarnessPromptHint,
} from "./workspace-orchestrator";
import { buildExecutionModePromptHint } from "./plan-mode-guard";
import type { RunCheckpointRecord } from "./run-checkpoint-service";

export interface StatefulResumeArgs {
  checkpoint: RunCheckpointRecord;
  continuationNote: string;
  executionMode?: ExecutionMode;
  abortSignal?: AbortSignal;
}

/**
 * Merges continuation text & parts onto the EXACT existing assistant message row
 * so resuming a paused run never pollutes the conversation with synthetic user bubbles.
 */
function mergeAssistantContinuationMessage(args: {
  checkpoint: RunCheckpointRecord;
  newText: string;
  newCitations: ChatCitation[];
  newParts: ChatMessagePart[];
  newMeta: ChatMessageMeta;
}): void {
  const db = getDb();
  const isCourse = args.checkpoint.surface === "course";
  const existing = isCourse
    ? db
        .select()
        .from(schema.courseChatMessages)
        .where(
          and(
            eq(schema.courseChatMessages.sessionId, args.checkpoint.sessionId),
            eq(schema.courseChatMessages.id, args.checkpoint.assistantMessageId)
          )
        )
        .get()
    : db
        .select()
        .from(schema.chatMessages)
        .where(
          and(
            eq(schema.chatMessages.sessionId, args.checkpoint.sessionId),
            eq(schema.chatMessages.id, args.checkpoint.assistantMessageId)
          )
        )
        .get();

  if (!existing) return;

  const prevParts = safeJsonParse<ChatMessagePart[]>(existing.partsJson, []);
  const prevCitations = safeJsonParse<ChatCitation[]>(existing.citationsJson, []);
  const prevMeta = safeJsonParse<ChatMessageMeta>(existing.metaJson, {});

  const mergedText = [existing.content.trim(), args.newText.trim()]
    .filter(Boolean)
    .join("\n\n");
  const existingPartIds = new Set(
    prevParts
      .map((p) => ("id" in p && typeof p.id === "string" ? `${p.type}:${p.id}` : null))
      .filter((k): k is string => Boolean(k))
  );
  const dedupedNewParts = args.newParts.filter((p) => {
    if ("id" in p && typeof p.id === "string") {
      return !existingPartIds.has(`${p.type}:${p.id}`);
    }
    return true;
  });
  const mergedParts = [...prevParts, ...dedupedNewParts];
  const mergedCitations = [...prevCitations, ...args.newCitations];
  const mergedMeta: ChatMessageMeta = {
    ...prevMeta,
    ...args.newMeta,
    inputTokens: (prevMeta.inputTokens ?? 0) + (args.newMeta.inputTokens ?? 0),
    outputTokens: (prevMeta.outputTokens ?? 0) + (args.newMeta.outputTokens ?? 0),
    totalTokens: (prevMeta.totalTokens ?? 0) + (args.newMeta.totalTokens ?? 0),
    durationMs: (prevMeta.durationMs ?? 0) + (args.newMeta.durationMs ?? 0),
  };

  if (isCourse) {
    db.update(schema.courseChatMessages)
      .set({
        content: mergedText,
        citationsJson: JSON.stringify(mergedCitations),
        partsJson: JSON.stringify(mergedParts),
        metaJson: JSON.stringify(mergedMeta),
      })
      .where(eq(schema.courseChatMessages.id, existing.id))
      .run();
  } else {
    db.update(schema.chatMessages)
      .set({
        content: mergedText,
        citationsJson: JSON.stringify(mergedCitations),
        partsJson: JSON.stringify(mergedParts),
        metaJson: JSON.stringify(mergedMeta),
      })
      .where(eq(schema.chatMessages.id, existing.id))
      .run();
  }
}

export function canRunStatefulResume(checkpoint: RunCheckpointRecord): boolean {
  return (
    Array.isArray(checkpoint.serializedLoopState?.messages) &&
    checkpoint.serializedLoopState.messages.length > 0
  );
}

/**
 * Continues a paused agent loop in-place from its serialized loop snapshot:
 * - Rehydrates exact `ModelMessage[]`, `ToolOutputOffloadStore`, `dynamicActiveTools`, and remaining step budget
 * - Injects the user's approval result, question answer, or plan decision into the in-memory loop ONLY
 * - Streams live NDJSON continuation events and merges final parts onto the same `assistantMessageId`
 */
export function resumeStatefulChatRun(args: StatefulResumeArgs): Response | null {
  const { checkpoint, continuationNote, abortSignal } = args;
  const loopState = checkpoint.serializedLoopState;
  if (!canRunStatefulResume(checkpoint)) {
    return null;
  }

  const payload = checkpoint.checkpointPayload ?? {};
  const locale = payload.locale === "en" ? "en" : "vi";
  const projectId = typeof payload.projectId === "string" ? payload.projectId : null;
  const documentId = typeof payload.documentId === "string" ? payload.documentId : undefined;
  const courseId = typeof payload.courseId === "string" ? payload.courseId : undefined;
  const providerId = typeof payload.providerId === "string" ? payload.providerId : undefined;

  const taskId =
    checkpoint.surface === "course"
      ? "courseChat"
      : checkpoint.surface === "standalone"
        ? "standaloneChat"
        : "readerChat";
  const aiTask = resolveAiTaskRuntime(taskId, {
    explicitProviderId: providerId,
    documentId,
    courseId,
    locale,
  });
  const providerCfg = aiTask.config;
  if (!providerCfg) return null;

  const model = createLanguageModelFromConfig(providerCfg);
  const executionMode: ExecutionMode =
    args.executionMode ?? loopState.executionMode ?? "guided";

  // Read latest session runtime options for permission policy
  let sessionOpts: ChatRuntimeOptions = {};
  let sessionTitle = "";
  if (checkpoint.surface !== "course") {
    const row = getDb()
      .select({
        title: schema.chatSessions.title,
        settingsJson: schema.chatSessions.settingsJson,
      })
      .from(schema.chatSessions)
      .where(eq(schema.chatSessions.id, checkpoint.sessionId))
      .get();
    if (row) {
      sessionTitle = row.title;
      sessionOpts = safeJsonParse<ChatRuntimeOptions>(row.settingsJson, {});
    }
  }

  const tools: ToolSet = {
    ...buildFullWorkspaceDomainTools({
      locale,
      documentId,
      courseId,
      providerId: providerCfg.id,
      allowWrites: executionMode === "guided" || executionMode === "autonomous",
      disabledDomains: sessionOpts.disabledDomains,
    }),
    ...buildSkillAgentTools({
      projectId,
      locale,
    }),
    ...buildWorkspaceSandboxTool({
      sessionId: checkpoint.sessionId,
      projectId,
      locale,
    }),
  };

  const remainingSteps = Math.max(
    4,
    (loopState.maxSteps ?? 16) - Math.max(0, checkpoint.stepIndex)
  );

  const originalUserText = (() => {
    const firstUser = (loopState.messages ?? []).find((m) => m.role === "user");
    if (!firstUser) return "";
    if (typeof firstUser.content === "string") return firstUser.content;
    return "";
  })();

  const continuationMessages: ModelMessage[] = [
    ...(loopState.messages ?? []),
    {
      role: "user",
      content: continuationNote,
    },
  ];

  const modeHint = buildExecutionModePromptHint(executionMode, locale);
  const harnessHint = buildWorkspaceHarnessPromptHint({
    locale,
    autonomyMode: executionMode === "autonomous" ? "autonomous" : "guided",
    activatedDomains: loopState.activatedDomains ?? [],
    totalToolCount: Object.keys(tools).length,
  });
  const baseSystem = [loopState.system || "", modeHint, harnessHint]
    .filter(Boolean)
    .join("\n\n");

  const activeRules = resolveActivePermissionRules({
    projectId,
    sessionId: checkpoint.sessionId,
  });

  return runChatStream({
    model,
    providerCfg,
    system: baseSystem || undefined,
    messages: continuationMessages,
    userRequest: originalUserText || continuationNote,
    callParams: {},
    maxOutputTokens: Math.max(1024, providerCfg.maxTokens || 4096),
    tools,
    maxSteps: remainingSteps,
    abortSignal,
    streamFormat: "events",
    assistantId: checkpoint.assistantMessageId,
    sessionId: checkpoint.sessionId,
    projectId,
    documentId,
    courseId,
    surface: checkpoint.surface,
    permissionPolicy: {
      executionMode,
      autonomyMode: executionMode === "autonomous" ? "autonomous" : "guided",
      autoApproveSafeWrites: executionMode === "autonomous",
      alwaysAllowTools: sessionOpts.alwaysAllowTools,
      deniedTools: sessionOpts.deniedTools,
      disabledDomains: sessionOpts.disabledDomains,
      permissionRules: activeRules,
    },
    pauseOnDangerousTools: true,
    enableSubAgent: true,
    initialOffloadedEntries: loopState.offloadedEntries,
    initialDynamicActiveTools: loopState.dynamicActiveTools,
    resolvedSessionTitle: sessionTitle,
    initialCitations: [],
    initialWarnings: [],
    compactHeaderCitations: "[]",
    locale,
    finalizeCitations: () => [],
    onPersistAssistant: ({ text, citations, parts, meta }) => {
      mergeAssistantContinuationMessage({
        checkpoint,
        newText: text,
        newCitations: citations,
        newParts: parts,
        newMeta: meta,
      });
    },
    onCleanupFailedUser: () => {
      // Never delete the original user turn when a continuation fails
    },
  });
}
