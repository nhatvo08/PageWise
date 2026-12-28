import { streamText, type ToolSet } from "ai";
import { estimateRequestCostUsd } from "@/features/settings/server";
import { hasReplyContent } from "./message-parts";
import { isDuplicateActionCard, recoverDsmlFromText } from "./dsml-recovery";
import { runBoundedAutoContinue, ToolOutputOffloadStore } from "./harness";
import {
  formatToolOutputPreview, getToolLabel, summarizeToolOutput,
} from "./stream-event-helpers";
import { createId } from "@/lib/utils";
import type {
  ChatActionCardPart, ChatCodeExecutionPart, ChatMessageMeta, ChatMessagePart,
  ChatStreamEvent, ChatToolInvocationPart, ChatWebSource, WorkspaceUiAction,
} from "./types";
import type { ContextBudgetSnapshot } from "@/core";
import type { StreamRunnerArgs } from "./stream-runner";
import type { StreamProgress } from "./stream-progress";

export interface FinishChatStreamArgs {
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

interface DsmlApplyResult {
  finalText: string;
  recoveredTextToolCalls: number;
  recoveredUnsupportedToolCalls: number;
}

function appendContinuation(
  finalText: string,
  continued: string,
  sep: string,
  progress: StreamProgress,
  appendTimelineText: (delta: string, stepIdx: number) => void,
  pendingPostFinishEvents: ChatStreamEvent[]
): string {
  const appended = `${sep}${continued}`;
  const nextStep = progress.currentStepIndex + 1;
  appendTimelineText(continued, nextStep);
  pendingPostFinishEvents.push(
    { type: "step-start", stepIndex: nextStep },
    { type: "text-delta", text: appended, stepIndex: nextStep }
  );
  return `${finalText.trim()}${appended}`;
}

function appendNoticeToText(finalText: string, notice: string): {
  nextText: string;
  appendedNotice: string;
} {
  const trimmed = finalText.trim();
  const appendedNotice = trimmed ? `\n\n${notice}` : notice;
  return {
    nextText: trimmed ? `${trimmed}\n\n${notice}` : notice,
    appendedNotice,
  };
}

function recordRecoveredOutputs(
  recoveredOutputs: Array<{ callId: string; toolName: string; output: unknown }>,
  input: FinishChatStreamArgs
): void {
  const { actionCards, collectCard, pendingPostFinishEvents, progress } = input;
  for (const rec of recoveredOutputs) {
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
    if (outObj.__pwUiAction && typeof outObj.__pwUiAction === "object") {
      pendingPostFinishEvents.push({
        type: "ui-action",
        action: outObj.__pwUiAction as WorkspaceUiAction,
      });
    }
  }
}

export async function applyDsmlRecovery(
  input: FinishChatStreamArgs,
  initialText: string
): Promise<DsmlApplyResult> {
  if (!initialText.includes("<｜DSML｜")) {
    return {
      finalText: initialText,
      recoveredTextToolCalls: 0,
      recoveredUnsupportedToolCalls: 0,
    };
  }
  const {
    harnessTools, args, toolPartsMap, timelineParts, pendingPostFinishEvents,
    appendTimelineText, progress,
  } = input;

  try {
    const recovered = await recoverDsmlFromText({
      rawText: initialText,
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
    if (!recovered.hadMarkup) {
      return {
        finalText: initialText,
        recoveredTextToolCalls: 0,
        recoveredUnsupportedToolCalls: 0,
      };
    }

    let finalText = recovered.cleanedText;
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

    recordRecoveredOutputs(recovered.recoveredOutputs, input);

    if (recovered.continuationText) {
      const sep = finalText.trim() ? "\n\n" : "";
      finalText = appendContinuation(
        finalText,
        recovered.continuationText,
        sep,
        progress,
        appendTimelineText,
        pendingPostFinishEvents
      );
    }

    return {
      finalText,
      recoveredTextToolCalls: recovered.recoveredToolParts.length,
      recoveredUnsupportedToolCalls: recovered.recoveredUnsupportedCount,
    };
  } catch {
    // Never let malformed provider markup break the chat response.
    return {
      finalText: initialText,
      recoveredTextToolCalls: 0,
      recoveredUnsupportedToolCalls: 0,
    };
  }
}

function getFallbackNotices(locale: "vi" | "en") {
  const isVi = locale === "vi";
  return {
    incompleteNotice: isVi
      ? "Mình đã thực hiện các bước tra cứu nhưng chưa kịp hoàn tất câu trả lời. Hãy nhấn **Thử lại** để tiếp tục."
      : "I gathered the requested context but did not finish the answer. Press **Retry** to continue.",
    lengthNotice: isVi
      ? "Câu trả lời đã chạm giới hạn độ dài nên có thể chưa đầy đủ. Hãy nhấn **Thử lại** hoặc tăng Max Tokens."
      : "The answer reached the output length limit and may be incomplete. Press **Retry** or raise Max Tokens.",
    unsupportedToolNotice: isVi
      ? "Nhà cung cấp AI đã trả về lệnh công cụ ở định dạng không chuẩn nên mình chưa thể tiếp tục bước đó. Hãy nhấn **Thử lại** để thử lại."
      : "The AI provider returned a tool call in an unsupported format, so that step could not continue. Press **Retry** to try again.",
  };
}

async function tryAutoContinueOrNotice(
  input: FinishChatStreamArgs,
  finalText: string,
  reason: "tool-calls" | "length",
  fallbackNotice: string,
  toolSummaryNotes?: string
): Promise<{ finalText: string; appendedNotice: string; incompleteFallback: boolean }> {
  const { args, progress, appendTimelineText, pendingPostFinishEvents } = input;
  const continued = await runBoundedAutoContinue({
    reason,
    model: args.model,
    system: args.system,
    messages: args.messages,
    partialText: finalText,
    toolSummaryNotes,
    maxOutputTokens: args.maxOutputTokens,
    locale: args.locale,
    abortSignal: args.abortSignal,
  });
  if (continued) {
    const sep = finalText.trim() ? (reason === "length" ? "\n" : "\n\n") : "";
    return {
      finalText: appendContinuation(
        finalText,
        continued,
        sep,
        progress,
        appendTimelineText,
        pendingPostFinishEvents
      ),
      appendedNotice: "",
      incompleteFallback: false,
    };
  }
  const { nextText, appendedNotice } = appendNoticeToText(finalText, fallbackNotice);
  return { finalText: nextText, appendedNotice, incompleteFallback: true };
}

export async function resolveIncompleteFallback(
  input: FinishChatStreamArgs,
  dsml: DsmlApplyResult
): Promise<{ finalText: string; incompleteFallback: boolean }> {
  const {
    event, args, toolPartsMap, timelineParts, pendingPostFinishEvents,
    actionCards, appendTimelineText, progress,
  } = input;
  const { recoveredTextToolCalls, recoveredUnsupportedToolCalls } = dsml;
  const notices = getFallbackNotices(args.locale);
  const hasOutput =
    actionCards.length > 0 ||
    progress.artifactFences.size > 0 ||
    hasReplyContent("", timelineParts);

  let finalText = dsml.finalText;
  let incompleteFallback = false;
  let appendedNotice = "";

  if (recoveredUnsupportedToolCalls > 0 && actionCards.length === 0 && !finalText.trim()) {
    appendedNotice = notices.unsupportedToolNotice;
    finalText = notices.unsupportedToolNotice;
    incompleteFallback = true;
  } else if (
    recoveredUnsupportedToolCalls > 0 &&
    actionCards.length === 0 &&
    recoveredTextToolCalls === 0
  ) {
    const res = appendNoticeToText(finalText, notices.unsupportedToolNotice);
    finalText = res.nextText;
    appendedNotice = res.appendedNotice;
    incompleteFallback = true;
  } else if (event.finishReason === "tool-calls" && !hasOutput) {
    const toolNames = Array.from(toolPartsMap.values())
      .map((t) => t.part.toolName)
      .slice(-5)
      .join(", ");
    const res = await tryAutoContinueOrNotice(
      input,
      finalText,
      "tool-calls",
      notices.incompleteNotice,
      toolNames
    );
    finalText = res.finalText;
    appendedNotice = res.appendedNotice;
    incompleteFallback = res.incompleteFallback;
  } else if (
    event.finishReason === "length" &&
    progress.artifactFences.size === 0 &&
    actionCards.length === 0
  ) {
    const res = await tryAutoContinueOrNotice(
      input,
      finalText,
      "length",
      notices.lengthNotice
    );
    finalText = res.finalText;
    appendedNotice = res.appendedNotice;
    incompleteFallback = res.incompleteFallback;
  } else if (
    !finalText.trim() &&
    !hasOutput &&
    (toolPartsMap.size > 0 || recoveredTextToolCalls > 0)
  ) {
    appendedNotice = notices.incompleteNotice;
    finalText = notices.incompleteNotice;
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

  return { finalText, incompleteFallback };
}

export function collectGoogleGroundingMetadata(
  providerMetadata: unknown,
  searchQueries: Set<string>,
  sourcesByUrl: Map<string, ChatWebSource>
): void {
  const googleMeta = (
    providerMetadata as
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
}

export function buildFinishedMeta(input: FinishChatStreamArgs): ChatMessageMeta {
  const { event, startedAt, warnings, initialBudget, offloadStore, progress } = input;
  const usage = (event.totalUsage ?? event.usage) as
    | {
        inputTokens?: number;
        outputTokens?: number;
        totalTokens?: number;
        reasoningTokens?: number;
        cachedInputTokens?: number;
      }
    | undefined;

  const computedTotalTokens =
    usage?.inputTokens !== undefined && usage?.outputTokens !== undefined
      ? usage.inputTokens + usage.outputTokens
      : undefined;
  const estCost =
    usage?.inputTokens !== undefined || usage?.outputTokens !== undefined
      ? estimateRequestCostUsd(
          input.args.providerCfg.model,
          usage?.inputTokens ?? 0,
          usage?.outputTokens ?? 0
        )
      : null;

  return {
    ...progress.latestMeta,
    providerId: input.args.providerCfg.id,
    inputTokens: usage?.inputTokens,
    outputTokens: usage?.outputTokens,
    totalTokens: usage?.totalTokens ?? computedTotalTokens,
    reasoningTokens: usage?.reasoningTokens,
    cachedTokens: usage?.cachedInputTokens,
    estimatedCostUsd: estCost ?? undefined,
    routedTier: input.args.routedTier,
    routedReason: input.args.routedReason,
    durationMs: Date.now() - startedAt,
    ttftMs: progress.firstTokenAt ? progress.firstTokenAt - startedAt : undefined,
    finishReason: event.finishReason,
    warnings: warnings.length > 0 ? warnings : undefined,
    contextBudget: {
      ...initialBudget,
      offloadedOutputs: offloadStore.size,
    },
  };
}
