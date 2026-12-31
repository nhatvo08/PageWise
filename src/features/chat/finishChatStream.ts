import { recordAiRequestLog } from "@/features/settings/server";
import { finishRunTrace, recordRunTraceStep } from "./harness";
import { hasReplyContent } from "./message-parts";
import { appendStudioResults } from "./stream-output";
import { draftNoteFromReply } from "./note-fallback";
import { buildFinalParts } from "./stream-event-helpers";
import {
  applyDsmlRecovery,
  buildFinishedMeta,
  collectGoogleGroundingMetadata,
  resolveIncompleteFallback,
  type FinishChatStreamArgs,
} from "./finishChatStreamHelpers";

type CompletionContext = FinishChatStreamArgs & {
  effectiveRunId?: string;
  compactedMidRun?: boolean;
  doomLoopTripped?: boolean;
  pausedForApproval?: boolean;
};

export async function finishChatStream(input: CompletionContext) {
  const {
    event, args, toolPartsMap, timelineParts, pendingPostFinishEvents,
    actionCards, appendTimelineText, filterResponse, searchQueries, sourcesByUrl,
    codeParts, cleanupFailedUser, resolveFinish, progress,
  } = input;

  // `event.text` only contains the final step when tools are used. The
  // live NDJSON stream and onChunk accumulate every step, so persist that
  // full text (falling back for mocks/providers that do not emit chunks).
  const initialText = progress.streamedText.trim()
    ? progress.streamedText
    : event.text || "";

  // Some OpenAI-compatible gateways pass DeepSeek's native DSML envelope
  // through as plain text. Recover both proposal and read tools safely
  // with Zod validation and bounded read-tool continuation.
  const dsml = await applyDsmlRecovery(input, initialText);

  // If the loop stopped on a tool step without a final answer, give the
  // user a clear recovery path instead of persisting a blank bubble.
  const fallbackRes = await resolveIncompleteFallback(input, dsml);
  let finalText = fallbackRes.finalText;

  if (
    !actionCards.length &&
    !fallbackRes.incompleteFallback &&
    toolPartsMap.size === 0 &&
    args.tools?.propose_create_note &&
    args.userRequest &&
    event.finishReason === "stop"
  ) {
    progress.fallback = draftNoteFromReply(
      args.userRequest,
      finalText,
      args.currentUnit
    );
    if (progress.fallback) {
      actionCards.push(progress.fallback);
      timelineParts.push(progress.fallback);
    }
  }

  finalText = appendStudioResults(
    finalText,
    progress,
    appendTimelineText,
    pendingPostFinishEvents
  );
  if (filterResponse && args.turn) {
    const response = await args.turn.run("after_response", finalText);
    finalText = response.blocked || String(response.value);
    for (let i = timelineParts.length - 1; i >= 0; i--) {
      if (timelineParts[i].type === "text") timelineParts.splice(i, 1);
    }
    appendTimelineText(finalText, progress.currentStepIndex);
  }
  progress.finalTextResolved = finalText;

  collectGoogleGroundingMetadata(
    event.providerMetadata,
    searchQueries,
    sourcesByUrl
  );
  progress.latestMeta = buildFinishedMeta(input);

  recordChatCompletion(input);

  const finalCitations = args.finalizeCitations(finalText);
  const finalParts = buildFinalParts({
    timelineParts,
    reasoningText: progress.reasoningText,
    reasoningDurationMs:
      progress.reasoningStartedAt !== null
        ? (progress.reasoningEndedAt ?? Date.now()) - progress.reasoningStartedAt
        : undefined,
    toolParts: Array.from(toolPartsMap.values()).map((x) => x.part),
    codeParts,
    sources: Array.from(sourcesByUrl.values()),
    searchQueries: Array.from(searchQueries),
    actionCards,
  });

  if (hasReplyContent(finalText, finalParts)) {
    args.onPersistAssistant({
      text: finalText,
      citations: finalCitations,
      parts: finalParts,
      meta: progress.latestMeta,
    });
    progress.assistantPersisted = true;
  } else {
    // An empty stop (including a reasoning-only reply) must restore the old branch.
    progress.emptyReply = true;
    cleanupFailedUser();
  }
  resolveFinish?.();
}

function recordChatCompletion(input: CompletionContext) {
  const { event, args, progress, toolPartsMap } = input;
  try {
    const taskName =
      args.surface === "course"
        ? "courseChat"
        : args.surface === "standalone"
          ? "standaloneChat"
          : "readerChat";
    recordAiRequestLog({
      task: taskName,
      providerId: args.providerCfg.id,
      providerName: args.providerCfg.name,
      model: args.providerCfg.model,
      status: progress.streamErrored ? "error" : "ok",
      latencyMs: progress.latestMeta.durationMs ?? 0,
      inputTokens: progress.latestMeta.inputTokens ?? 0,
      outputTokens: progress.latestMeta.outputTokens ?? 0,
      scope: args.sessionId ? "session" : "",
      scopeId: args.sessionId ?? "",
    });
    if (args.sessionId && input.effectiveRunId) {
      for (const { part } of toolPartsMap.values()) {
        recordRunTraceStep({
          runId: input.effectiveRunId,
          stepIndex: part.stepIndex ?? 0,
          kind: "tool",
          name: part.toolName,
          status: part.status === "error" ? "error" : "done",
          durationMs: part.durationMs ?? 0,
          summary: part.summary ?? part.label,
        });
      }
      finishRunTrace({
        runId: input.effectiveRunId,
        status: input.pausedForApproval
          ? "paused"
          : progress.streamErrored
            ? "error"
            : "completed",
        totalSteps: Array.isArray(event.steps) ? event.steps.length : 1,
        inputTokens: progress.latestMeta.inputTokens ?? 0,
        outputTokens: progress.latestMeta.outputTokens ?? 0,
        cacheReadTokens: progress.latestMeta.cachedTokens ?? 0,
        estimatedCostUsd: progress.latestMeta.estimatedCostUsd ?? 0,
        compactionCount: input.compactedMidRun ? 1 : 0,
        doomLoopTrips: input.doomLoopTripped ? 1 : 0,
      });
    }
  } catch {
    // Telemetry must never interrupt chat completion.
  }
}
