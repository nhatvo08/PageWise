import { streamText } from "ai";
import { translations } from "@/lib/i18n/translations";
import { getAiFailure } from "@/lib/ai/provider-error";
import { DsmlTextStreamFilter } from "./dsml";
import { getToolLabel } from "./stream-event-helpers";
import { createId } from "@/lib/utils";
import type {
  ChatActionCardPart, ChatCodeExecutionPart, ChatMessagePart, ChatStreamEvent,
  ChatToolInvocationPart, ChatWebSource,
} from "./types";
import type { ContextBudgetSnapshot } from "@/core";
import type { StreamRunnerArgs } from "./stream-runner";
import type { StreamProgress, StreamPart } from "./stream-progress";
import { processToolResult } from "./processToolResult";

interface ConsumeChatStreamArgs {
  controller: ReadableStreamDefaultController<Uint8Array<ArrayBufferLike>>;
  encoder: TextEncoder;
  filterResponse: boolean | undefined;
  appendTimelineText: (delta: string, stepIdx: number) => void;
  args: StreamRunnerArgs;
  initialBudget: ContextBudgetSnapshot;
  warnings: string[];
  result: ReturnType<typeof streamText>;
  appendTimelineReasoning: (delta: string, stepIdx: number) => void;
  toolPartsMap: Map<string, { part: ChatToolInvocationPart; startedAt: number; rawInput?: unknown; }>;
  timelineParts: ChatMessagePart[];
  codeParts: ChatCodeExecutionPart[];
  collectCard: (callId: string, output: unknown, stepIdx?: number, addToTimeline?: boolean) => ChatActionCardPart | undefined;
  emittedCardIds: Set<string>;
  sourcesByUrl: Map<string, ChatWebSource>;
  emittedSourceUrls: Set<string>;
  searchQueries: Set<string>;
  finishPromise: Promise<void>;
  cleanupFailedUser: () => void;
  pendingPostFinishEvents: ChatStreamEvent[];
  actionCards: ChatActionCardPart[];
  progress: StreamProgress;
}

export async function consumeChatStream({
  controller, encoder, filterResponse, appendTimelineText, args, initialBudget, warnings,
  result, appendTimelineReasoning, toolPartsMap, timelineParts, codeParts, collectCard,
  emittedCardIds, sourcesByUrl, emittedSourceUrls, searchQueries, finishPromise,
  cleanupFailedUser, pendingPostFinishEvents, actionCards, progress,
}: ConsumeChatStreamArgs) {
  const emit = (ev: ChatStreamEvent) => {
    try {
      controller.enqueue(encoder.encode(`${JSON.stringify(ev)}\n`));
    } catch {
      // stream already closed
    }
  };
  const textFilter = new DsmlTextStreamFilter();
  let streamSawToolSinceLastText = false;
  let emittedText = "";
  const emitFilteredText = (text: string) => {
    if (filterResponse) return;
    if (!text) return;
    if (
      streamSawToolSinceLastText &&
      emittedText.trim().length > 0 &&
      !emittedText.endsWith("\n") &&
      !text.startsWith("\n")
    ) {
      emittedText += "\n\n";
      appendTimelineText("\n\n", progress.currentStepIndex);
      emit({
        type: "text-delta",
        text: "\n\n",
        stepIndex: progress.currentStepIndex,
      });
    }
    streamSawToolSinceLastText = false;
    emittedText += text;
    appendTimelineText(text, progress.currentStepIndex);
    emit({
      type: "text-delta",
      text,
      stepIndex: progress.currentStepIndex,
    });
  };

  emit({
    type: "meta",
    messageId: args.assistantId,
    userMessageId: args.userMessageId,
    sessionTitle: args.resolvedSessionTitle || undefined,
    model: args.providerCfg.model,
    providerName: args.providerCfg.name,
  });

  emit({ type: "context-budget", budget: initialBudget });

  for (const w of warnings) {
    emit({ type: "warning", message: w });
  }

  if (args.initialCitations.length > 0) {
    emit({ type: "citations", citations: args.initialCitations });
  }

  try {
    let sawAnyStartStep = false;
    for await (const rawPart of result.fullStream) {
      const part = rawPart as unknown as StreamPart;
      switch (part.type) {
        case "start-step": {
          if (sawAnyStartStep) {
            progress.currentStepIndex += 1;
            emit({ type: "step-start", stepIndex: progress.currentStepIndex });
          }
          sawAnyStartStep = true;
          break;
        }
        case "reasoning-delta": {
          const delta = part.text ?? part.delta ?? "";
          if (delta) {
            appendTimelineReasoning(delta, progress.currentStepIndex);
            emit({
              type: "reasoning-delta",
              text: delta,
              stepIndex: progress.currentStepIndex,
            });
          }
          break;
        }
        case "text-delta": {
          const delta = part.text ?? part.delta ?? "";
          if (delta) {
            textFilter.push(delta, emitFilteredText);
          }
          break;
        }
        case "tool-call": {
          textFilter.flush(emitFilteredText);
          streamSawToolSinceLastText = true;
          const id = String(part.toolCallId || createId("tc"));
          if (toolPartsMap.has(id)) break;
          const toolName = String(part.toolName || "tool");
          const label = getToolLabel(toolName, args.locale);
          const toolArgs =
            part.input && typeof part.input === "object"
              ? (part.input as Record<string, unknown>)
              : undefined;
          const entry: ChatToolInvocationPart = {
            type: "tool-invocation",
            id,
            toolName,
            label,
            args: toolName === "write_artifact" || toolName === "create_artifact_file"
              ? Object.fromEntries(Object.entries(toolArgs ?? {}).filter(([key]) =>
                  ["id", "title", "fileName", "format", "artifactId", "language"].includes(key)))
              : toolArgs,
            status: "running",
            stepIndex: progress.currentStepIndex,
          };
          toolPartsMap.set(id, {
            part: entry,
            startedAt: Date.now(),
            rawInput: part.input,
          });
          timelineParts.push(entry);
          emit({
            type: "tool-call",
            id,
            toolName,
            label,
            args: entry.args,
            stepIndex: progress.currentStepIndex,
          });
          break;
        }
        case "tool-error":
        case "tool-result": {
          streamSawToolSinceLastText = true;
          processToolResult({
            part, toolPartsMap, args, timelineParts, emit, codeParts, collectCard,
            emittedCardIds, sourcesByUrl, emittedSourceUrls, searchQueries, progress,
          });
          break;
        }
        case "source": {
          if (part.sourceType === "url" && typeof part.url === "string") {
            const src: ChatWebSource = {
              id: String(part.id || createId("src")),
              url: part.url,
              title:
                typeof part.title === "string" && part.title
                  ? part.title
                  : part.url,
            };
            if (!sourcesByUrl.has(src.url)) {
              sourcesByUrl.set(src.url, src);
              emittedSourceUrls.add(src.url);
              emit({ type: "source", source: src });
            }
          }
          break;
        }
        case "error": {
          progress.streamErrored = true;
          const errMsg = getAiFailure(part.error, args.locale)?.message ??
            (part.error instanceof Error
              ? part.error.message
              : String(part.error || "Stream error"));
          emit({ type: "error", message: errMsg });
          break;
        }
        default:
          break;
      }
    }

    // Emit any normal text still buffered by the DSML detector.
    textFilter.flush(emitFilteredText);

    // Never emit `done` before onFinish has persisted the final assistant
    // message (and completed any DSML recovery continuation); the client
    // immediately re-reads the session on completion.
    if (!progress.streamErrored) await Promise.race([
      finishPromise,
      new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 25_000);
        if (typeof timer.unref === "function") timer.unref();
      }),
    ]);
    if (progress.streamErrored && !progress.assistantPersisted) cleanupFailedUser();
    if (progress.emptyReply && !progress.streamErrored && !progress.timedOut) {
      emit({ type: "error", message: translations[args.locale].chatEmptyReply });
    }
    if (progress.timedOut) {
      emit({
        type: "error",
        message:
          args.locale === "vi"
            ? "Yêu cầu AI đã quá thời gian chờ. Hãy thử lại, tăng hoặc tắt giới hạn thời gian chờ trong Cài đặt."
            : "The AI request timed out. Retry, increase, or disable the timeout in Settings.",
      });
    }
    // Publish any post-finish recovered DSML tool traces, continuation text,
    // or fallback notices so the live stream matches persisted DB state.
    if (filterResponse && progress.finalTextResolved) emit({ type: "text-delta", text: progress.finalTextResolved, stepIndex: progress.currentStepIndex });
    for (const ev of pendingPostFinishEvents) {
      if (filterResponse && ev.type === "text-delta") continue;
      emit(ev);
    }
    // Recovered DSML cards and the text-only note fallback are created in
    // onFinish, so publish any cards that were not part of the live tool
    // stream before the client closes this response.
    for (const card of actionCards) {
      if (emittedCardIds.has(card.id)) continue;
      emit({ type: "action-card", part: card });
      emittedCardIds.add(card.id);
    }

    // Compute final citations using DSML-cleaned & finalized text
    try {
      const finalCitations = args.finalizeCitations(
        progress.finalTextResolved || progress.streamedText
      );
      if (args.retrievedChunks) {
        progress.latestMeta = {
          ...progress.latestMeta, citedChunks: finalCitations, retrievedChunks: args.retrievedChunks,
        };
      }
      if (finalCitations.length > 0 || args.initialCitations.length > 0) {
        emit({ type: "citations", citations: finalCitations });
      }
    } catch {
      // ignore
    }

    // Emit only grounding sources discovered in onFinish (avoid duplicates)
    for (const src of sourcesByUrl.values()) {
      if (emittedSourceUrls.has(src.url)) continue;
      emittedSourceUrls.add(src.url);
      emit({ type: "source", source: src });
    }

    emit({ type: "usage", meta: progress.latestMeta });
    emit({ type: "done", messageId: args.assistantId, meta: progress.latestMeta });
  } catch (err) {
    await Promise.race([
      finishPromise,
      new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 1_500);
        if (typeof timer.unref === "function") timer.unref();
      }),
    ]);
    if (!progress.assistantPersisted) cleanupFailedUser();
    const abortReason = args.abortSignal?.reason as
      | { name?: string }
      | undefined;
    if (
      (err as Error)?.name === "AbortError" &&
      abortReason?.name === "TimeoutError"
    ) {
      emit({
        type: "error",
        message:
          args.locale === "vi"
            ? "Yêu cầu AI đã quá thời gian chờ. Hãy thử lại, tăng hoặc tắt giới hạn thời gian chờ trong Cài đặt."
            : "The AI request timed out. Retry, increase, or disable the timeout in Settings.",
      });
    } else if ((err as Error)?.name !== "AbortError") {
      emit({
        type: "error",
        message: getAiFailure(err, args.locale)?.message ??
          (err instanceof Error ? err.message : "Stream interrupted"),
      });
    }
  } finally {
    try {
      controller.close();
    } catch {
      // already closed
    }
  }
}
