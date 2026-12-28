import type { z } from "zod";
import { ensureChatPluginsRegistered, runChatStream } from "@/features/chat/server";
import { createId } from "@/lib/utils";
import { encodeCrossDocCitationsHeader } from "./course-citation-registry";
import {
  buildCoursePromptAndCallParams,
  persistCourseAssistantMessage,
  registerCourseBackgroundRun,
  resolveCourseExecutionContext,
  retrieveCourseContextAndTools,
  toChatCitations,
} from "./rag-serviceHelpers";
import { courseChatRequestSchema } from "./schemas";

export { generateCourseExam } from "./exam-generation";
export { findRelatedConceptsAcrossDocs } from "./related-concepts";

export async function streamCourseChatReply(
  courseId: string,
  rawInput: z.input<typeof courseChatRequestSchema>,
  abortSignal?: AbortSignal
): Promise<Response> {
  ensureChatPluginsRegistered();

  const ctx = await resolveCourseExecutionContext(courseId, rawInput);
  const retrieval = await retrieveCourseContextAndTools(ctx);
  const built = buildCoursePromptAndCallParams(ctx, retrieval, abortSignal);

  const {
    turn,
    parsed,
    sessionRow,
    runtimeOpts,
    providerCfg,
    targetDocIds,
    prepared,
    citationRegistry,
  } = ctx;
  const { toolBundle } = retrieval;

  // Commit user message right before starting stream
  prepared.commitUserTurn();

  const runId = createId("run");
  let persisted = false;
  const initialCitations = citationRegistry.list();

  try {
    const sourceResponse = runChatStream({
      turn,
      extensions: toolBundle.extensions,
      model: built.model,
      providerCfg,
      system: built.system,
      messages: prepared.historyMessages,
      userRequest: prepared.effectiveMessage,
      callParams: built.callParams as Record<string, unknown>,
      maxOutputTokens: built.requestedMaxTokens,
      tools: toolBundle.tools,
      maxSteps: built.maxSteps,
      abortSignal: built.effectiveSignal,
      streamFormat: parsed.streamFormat ?? "text",
      assistantId: prepared.assistantId,
      sessionId: parsed.sessionId,
      courseId,
      runId,
      surface: "course",
      permissionPolicy: {
        autonomyMode: runtimeOpts.autonomyMode,
        autoApproveSafeWrites: runtimeOpts.autoApproveSafeWrites,
        alwaysAllowTools: runtimeOpts.alwaysAllowTools,
        deniedTools: runtimeOpts.deniedTools,
        disabledDomains: runtimeOpts.disabledDomains,
      },
      pauseOnDangerousTools: true,
      enableSubAgent: built.enableSubAgent,
      routedTier: ctx.routedTier,
      routedReason: ctx.routedReason,
      userMessageId: prepared.userMessageId,
      resolvedSessionTitle: prepared.resolvedSessionTitle,
      initialCitations: toChatCitations(initialCitations.slice(0, 8)),
      retrievedChunks: toChatCitations(initialCitations),
      initialWarnings: toolBundle.warnings,
      compactHeaderCitations: encodeCrossDocCitationsHeader(initialCitations),
      locale: parsed.locale,
      minAbortPersistChars: 1,
      finalizeCitations: (finalText) =>
        toChatCitations(citationRegistry.finalizeForText(finalText)),
      onPersistAssistant: ({ text, parts, meta }) => {
        if (persisted || !sessionRow || !parsed.sessionId) return;
        persisted = true;
        persistCourseAssistantMessage({
          courseId,
          parsed,
          prepared,
          citationRegistry,
          targetDocIds,
          text,
          parts,
          meta,
        });
      },
      onCleanupFailedUser: () => {
        if (!persisted) prepared.cleanupFailedUser();
      },
    });

    if (built.useBackgroundRun && built.runAbortController && parsed.sessionId) {
      return registerCourseBackgroundRun({
        runId,
        sessionId: parsed.sessionId,
        prepared,
        providerCfg,
        runAbortController: built.runAbortController,
        sourceResponse,
        initialCitations,
      });
    }

    return sourceResponse;
  } catch (err) {
    prepared.cleanupFailedUser();
    throw err;
  }
}
