import { streamText, type ToolSet } from "ai";
import { hasReplyContent } from "./message-parts";
import { appendStudioResults } from "./stream-output";
import { draftNoteFromReply } from "./note-fallback";
import { isDuplicateActionCard, recoverDsmlFromText } from "./dsml-recovery";
import { runBoundedAutoContinue, ToolOutputOffloadStore } from "./harness";
import {
  buildFinalParts, formatToolOutputPreview, getToolLabel, summarizeToolOutput,
} from "./stream-event-helpers";
import { createId } from "@/lib/utils";
import type {
  ChatActionCardPart, ChatCodeExecutionPart, ChatMessagePart, ChatStreamEvent,
  ChatToolInvocationPart, ChatWebSource, WorkspaceUiAction,
} from "./types";
import type { ContextBudgetSnapshot } from "@/core";
import type { StreamRunnerArgs } from "./stream-runner";
import type { StreamProgress } from "./stream-progress";

interface FinishChatStreamArgs {
  event: Parameters<NonNullable<Parameters<typeof streamText>[0]["onFinish"]>>[0];
  harnessTools: ToolSet | undefined;
  args: StreamRunnerArgs;
  toolPartsMap: Map<string, { part: ChatToolInvocationPart; startedAt: number; rawInput?: unknown; }>;
  timelineParts: ChatMessagePart[];
  pendingPostFinishEvents: ChatStreamEvent[];
  actionCards: ChatActionCardPart[];
  collectCard: (callId: string, output: unknown, stepIdx?: number, addToTimeline?: boolean) => ChatActionCardPart | undefined;
  appendTimelineText: (delta: string, stepIdx: number) => void;
  filterResponse: boolean | undefined;
  searchQueries: Set<string>;
  sourcesByUrl: Map<string, ChatWebSource>;
  startedAt: number;
  warnings: string[];
  initialBudget: ContextBudgetSnapshot;
  offloadStore: ToolOutputOffloadStore;
  codeParts: ChatCodeExecutionPart[];
  cleanupFailedUser: () => void;
  resolveFinish: () => void;
  progress: StreamProgress;
}

export async function finishChatStream({
  event, harnessTools, args, toolPartsMap, timelineParts, pendingPostFinishEvents,
  actionCards, collectCard, appendTimelineText, filterResponse, searchQueries, sourcesByUrl,
  startedAt, warnings, initialBudget, offloadStore, codeParts, cleanupFailedUser,
  resolveFinish, progress,
}: FinishChatStreamArgs) {
  // `event.text` only contains the final step when tools are used. The
  // live NDJSON stream and onChunk accumulate every step, so persist that
  // full text (falling back for mocks/providers that do not emit chunks).
  let finalText = progress.streamedText.trim() ? progress.streamedText : event.text || "";
  let recoveredTextToolCalls = 0;
  let recoveredUnsupportedToolCalls = 0;

  // Some OpenAI-compatible gateways pass DeepSeek's native DSML envelope
  // through as plain text. Recover both proposal and read tools safely
  // with Zod validation and bounded read-tool continuation.
  if (finalText.includes("<｜DSML｜")) {
    try {
      const recovered = await recoverDsmlFromText({
        rawText: finalText,
        tools: harnessTools,
        model: args.model,
        system: args.system,
        messages: args.messages,
        maxOutputTokens: args.maxOutputTokens,
        abortSignal: args.abortSignal,
        locale: args.locale,
        stepIndex: progress.currentStepIndex,
        getToolLabel,
        summarizeToolOutput,
        formatToolPreview: formatToolOutputPreview,
      });
      if (recovered.hadMarkup) {
        finalText = recovered.cleanedText;
        recoveredTextToolCalls = recovered.recoveredToolParts.length;
        recoveredUnsupportedToolCalls = recovered.recoveredUnsupportedCount;

        for (const tPart of recovered.recoveredToolParts) {
          toolPartsMap.set(tPart.id, {
            part: tPart,
            startedAt: Date.now(),
            rawInput: tPart.args,
          });
          timelineParts.push(tPart);
          pendingPostFinishEvents.push(
            {
              type: "tool-call",
              id: tPart.id,
              toolName: tPart.toolName,
              label: tPart.label,
              args: tPart.args,
              stepIndex: tPart.stepIndex,
            },
            {
              type: "tool-result",
              id: tPart.id,
              toolName: tPart.toolName,
              summary: tPart.summary ?? "",
              outputPreview: tPart.outputPreview,
              status: tPart.status === "error" ? "error" : "done",
              durationMs: tPart.durationMs,
              stepIndex: tPart.stepIndex,
            }
          );
        }

        for (const rec of recovered.recoveredOutputs) {
          if (!rec.output || typeof rec.output !== "object") continue;
          const outObj = rec.output as Record<string, unknown>;
          if (
            outObj.__pwActionCard &&
            !isDuplicateActionCard(actionCards, outObj.__pwActionCard)
          ) {
            collectCard(rec.callId, rec.output, progress.currentStepIndex);
          }
          if (
            outObj.__pwViewerNavigate &&
            typeof outObj.__pwViewerNavigate === "object"
          ) {
            const nav = outObj.__pwViewerNavigate as {
              unitIndex: number;
              snippet?: string;
              reason?: string;
            };
            pendingPostFinishEvents.push({
              type: "viewer-navigate",
              unitIndex: nav.unitIndex,
              snippet: nav.snippet,
              reason: nav.reason,
            });
          }
          if (
            outObj.__pwUiAction &&
            typeof outObj.__pwUiAction === "object"
          ) {
            pendingPostFinishEvents.push({
              type: "ui-action",
              action: outObj.__pwUiAction as WorkspaceUiAction,
            });
          }
        }

        if (recovered.continuationText) {
          const sep = finalText.trim() ? "\n\n" : "";
          const appended = `${sep}${recovered.continuationText}`;
          finalText = `${finalText.trim()}${appended}`;
          const nextStep = progress.currentStepIndex + 1;
          appendTimelineText(recovered.continuationText, nextStep);
          pendingPostFinishEvents.push(
            { type: "step-start", stepIndex: nextStep },
            { type: "text-delta", text: appended, stepIndex: nextStep }
          );
        }
      }
    } catch {
      // Never let malformed provider markup break the chat response.
    }
  }

  // If the loop stopped on a tool step without a final answer, give the
  // user a clear recovery path instead of persisting a blank bubble.
  const hasOutput = actionCards.length > 0 || progress.artifactFences.size > 0 || hasReplyContent("", timelineParts);
  let incompleteFallback = false;
  let appendedNotice = "";
  const incompleteNotice =
    args.locale === "vi"
      ? "Mình đã thực hiện các bước tra cứu nhưng chưa kịp hoàn tất câu trả lời. Hãy nhấn **Thử lại** để tiếp tục."
      : "I gathered the requested context but did not finish the answer. Press **Retry** to continue.";
  const lengthNotice =
    args.locale === "vi"
      ? "Câu trả lời đã chạm giới hạn độ dài nên có thể chưa đầy đủ. Hãy nhấn **Thử lại** hoặc tăng Max Tokens."
      : "The answer reached the output length limit and may be incomplete. Press **Retry** or raise Max Tokens.";
  const unsupportedToolNotice =
    args.locale === "vi"
      ? "Nhà cung cấp AI đã trả về lệnh công cụ ở định dạng không chuẩn nên mình chưa thể tiếp tục bước đó. Hãy nhấn **Thử lại** để thử lại."
      : "The AI provider returned a tool call in an unsupported format, so that step could not continue. Press **Retry** to try again.";
  if (
    recoveredUnsupportedToolCalls > 0 &&
    actionCards.length === 0 &&
    !finalText.trim()
  ) {
    appendedNotice = unsupportedToolNotice;
    finalText = unsupportedToolNotice;
    incompleteFallback = true;
  } else if (
    recoveredUnsupportedToolCalls > 0 &&
    actionCards.length === 0 &&
    recoveredTextToolCalls === 0
  ) {
    appendedNotice = finalText.trim()
      ? `\n\n${unsupportedToolNotice}`
      : unsupportedToolNotice;
    finalText = finalText.trim()
      ? `${finalText.trim()}\n\n${unsupportedToolNotice}`
      : unsupportedToolNotice;
    incompleteFallback = true;
  } else if (event.finishReason === "tool-calls" && !hasOutput) {
    const toolNames = Array.from(toolPartsMap.values())
      .map((t) => t.part.toolName)
      .slice(-5)
      .join(", ");
    const continued = await runBoundedAutoContinue({
      reason: "tool-calls",
      model: args.model,
      system: args.system,
      messages: args.messages,
      partialText: finalText,
      toolSummaryNotes: toolNames,
      maxOutputTokens: args.maxOutputTokens,
      locale: args.locale,
      abortSignal: args.abortSignal,
    });
    if (continued) {
      const sep = finalText.trim() ? "\n\n" : "";
      const appended = `${sep}${continued}`;
      finalText = `${finalText.trim()}${appended}`;
      const nextStep = progress.currentStepIndex + 1;
      appendTimelineText(continued, nextStep);
      pendingPostFinishEvents.push(
        { type: "step-start", stepIndex: nextStep },
        { type: "text-delta", text: appended, stepIndex: nextStep }
      );
    } else {
      appendedNotice = finalText.trim()
        ? `\n\n${incompleteNotice}`
        : incompleteNotice;
      finalText = finalText.trim()
        ? `${finalText.trim()}\n\n${incompleteNotice}`
        : incompleteNotice;
      incompleteFallback = true;
    }
  } else if (
    event.finishReason === "length" && progress.artifactFences.size === 0 &&
    actionCards.length === 0
  ) {
    const continued = await runBoundedAutoContinue({
      reason: "length",
      model: args.model,
      system: args.system,
      messages: args.messages,
      partialText: finalText,
      maxOutputTokens: args.maxOutputTokens,
      locale: args.locale,
      abortSignal: args.abortSignal,
    });
    if (continued) {
      const sep = finalText.trim() ? "\n" : "";
      const appended = `${sep}${continued}`;
      finalText = `${finalText.trim()}${appended}`;
      const nextStep = progress.currentStepIndex + 1;
      appendTimelineText(continued, nextStep);
      pendingPostFinishEvents.push(
        { type: "step-start", stepIndex: nextStep },
        { type: "text-delta", text: appended, stepIndex: nextStep }
      );
    } else {
      appendedNotice = finalText.trim()
        ? `\n\n${lengthNotice}`
        : lengthNotice;
      finalText = finalText.trim()
        ? `${finalText.trim()}\n\n${lengthNotice}`
        : lengthNotice;
      incompleteFallback = true;
    }
  } else if (
    !finalText.trim() &&
    !hasOutput &&
    (toolPartsMap.size > 0 || recoveredTextToolCalls > 0)
  ) {
    appendedNotice = incompleteNotice;
    finalText = incompleteNotice;
    incompleteFallback = true;
  }
  if (appendedNotice) {
    appendTimelineText(appendedNotice, progress.currentStepIndex);
    pendingPostFinishEvents.push({
      type: "text-delta",
      text: appendedNotice,
      stepIndex: progress.currentStepIndex,
    });
  }
  if (
    !actionCards.length &&
    !incompleteFallback &&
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
  finalText = appendStudioResults(finalText, progress, appendTimelineText, pendingPostFinishEvents);
  if (filterResponse && args.turn) {
    const response = await args.turn.run("after_response", finalText);
    finalText = response.blocked || String(response.value);
    for (let i = timelineParts.length - 1; i >= 0; i--) {
      if (timelineParts[i].type === "text") timelineParts.splice(i, 1);
    }
    appendTimelineText(finalText, progress.currentStepIndex);
  }
  progress.finalTextResolved = finalText;
  const usage = (event.totalUsage ?? event.usage) as
    | {
        inputTokens?: number;
        outputTokens?: number;
        totalTokens?: number;
        reasoningTokens?: number;
        cachedInputTokens?: number;
      }
    | undefined;

  // Extract Google grounding metadata if present
  const googleMeta = (
    event.providerMetadata as
      | {
          google?: {
            groundingMetadata?: {
              webSearchQueries?: string[];
              groundingChunks?: Array<{
                web?: { uri?: string; title?: string };
              }>;
            };
          };
        }
      | undefined
  )?.google?.groundingMetadata;

  if (googleMeta?.webSearchQueries) {
    for (const q of googleMeta.webSearchQueries) {
      if (q?.trim()) searchQueries.add(q.trim());
    }
  }
  if (googleMeta?.groundingChunks) {
    for (const gc of googleMeta.groundingChunks) {
      const uri = gc.web?.uri;
      if (uri && !sourcesByUrl.has(uri)) {
        sourcesByUrl.set(uri, {
          id: createId("src"),
          url: uri,
          title: gc.web?.title || uri,
        });
      }
    }
  }

  progress.latestMeta = {
    ...progress.latestMeta,
    inputTokens: usage?.inputTokens,
    outputTokens: usage?.outputTokens,
    totalTokens:
      usage?.totalTokens ??
      (usage?.inputTokens !== undefined &&
      usage?.outputTokens !== undefined
        ? usage.inputTokens + usage.outputTokens
        : undefined),
    reasoningTokens: usage?.reasoningTokens,
    cachedTokens: usage?.cachedInputTokens,
    durationMs: Date.now() - startedAt,
    ttftMs: progress.firstTokenAt ? progress.firstTokenAt - startedAt : undefined,
    finishReason: event.finishReason,
    warnings: warnings.length > 0 ? warnings : undefined,
    contextBudget: {
      ...initialBudget,
      offloadedOutputs: offloadStore.size,
    },
  };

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
