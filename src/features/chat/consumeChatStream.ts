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
  liveEventSink?: { emit: ((ev: ChatStreamEvent) => void) | null; buffer: ChatStreamEvent[] };
  actionCards: ChatActionCardPart[];
  progress: StreamProgress;
}

type EmitFn = (ev: ChatStreamEvent) => void;

interface StreamPartContext {
  emit: EmitFn;
  textFilter: DsmlTextStreamFilter;
  emitFilteredText: (text: string) => void;
  markToolSeen: () => void;
  sawAnyStartStep: boolean;
  input: ConsumeChatStreamArgs;
}

const ARTIFACT_TOOL_ARG_KEYS = new Set([
  "id",
  "title",
  "fileName",
  "format",
  "artifactId",
  "language",
]);

function getTimeoutMessage(locale: "vi" | "en"): string {
  return locale === "vi"
    ? "Yêu cầu AI đã quá thời gian chờ. Hãy thử lại, tăng hoặc tắt giới hạn thời gian chờ trong Cài đặt."
    : "The AI request timed out. Retry, increase, or disable the timeout in Settings.";
}

function waitWithTimeout(promise: Promise<void>, timeoutMs: number): Promise<void> {
  return Promise.race([
    promise,
    new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, timeoutMs);
      if (typeof timer.unref === "function") timer.unref();
    }),
  ]);
}

function createTextEmitter(
  filterResponse: boolean | undefined,
  appendTimelineText: (delta: string, stepIdx: number) => void,
  progress: StreamProgress,
  emit: EmitFn
) {
  let sawToolSinceLastText = false;
  let emittedText = "";

  const emitFilteredText = (text: string) => {
    if (filterResponse || !text) return;
    if (
      sawToolSinceLastText &&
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
    sawToolSinceLastText = false;
    emittedText += text;
    appendTimelineText(text, progress.currentStepIndex);
    emit({
      type: "text-delta",
      text,
      stepIndex: progress.currentStepIndex,
    });
  };

  return {
    emitFilteredText,
    markToolSeen: () => {
      sawToolSinceLastText = true;
    },
  };
}

function handleToolCallPart(part: StreamPart, ctx: StreamPartContext): void {
  const { args, toolPartsMap, timelineParts, progress } = ctx.input;
  ctx.textFilter.flush(ctx.emitFilteredText);
  ctx.markToolSeen();
  const id = String(part.toolCallId || createId("tc"));
  if (toolPartsMap.has(id)) return;
  const toolName = String(part.toolName || "tool");
  const label = getToolLabel(toolName, args.locale);
  const toolArgs =
    part.input && typeof part.input === "object"
      ? (part.input as Record<string, unknown>)
      : undefined;
  const isArtifactTool =
    toolName === "write_artifact" || toolName === "create_artifact_file";
  const filteredArgs = isArtifactTool
    ? Object.fromEntries(
        Object.entries(toolArgs ?? {}).filter(([key]) => ARTIFACT_TOOL_ARG_KEYS.has(key))
      )
    : toolArgs;
  const entry: ChatToolInvocationPart = {
    type: "tool-invocation",
    id,
    toolName,
    label,
    args: filteredArgs,
    status: "running",
    stepIndex: progress.currentStepIndex,
  };
  toolPartsMap.set(id, {
    part: entry,
    startedAt: Date.now(),
    rawInput: part.input,
  });
  timelineParts.push(entry);
  ctx.emit({
    type: "tool-call",
    id,
    toolName,
    label,
    args: entry.args,
    stepIndex: progress.currentStepIndex,
  });
}

function handleSourcePart(part: StreamPart, ctx: StreamPartContext): void {
  if (part.sourceType !== "url" || typeof part.url !== "string") return;
  const { sourcesByUrl, emittedSourceUrls } = ctx.input;
  const src: ChatWebSource = {
    id: String(part.id || createId("src")),
    url: part.url,
    title: typeof part.title === "string" && part.title ? part.title : part.url,
  };
  if (!sourcesByUrl.has(src.url)) {
    sourcesByUrl.set(src.url, src);
    emittedSourceUrls.add(src.url);
    ctx.emit({ type: "source", source: src });
  }
}

function handleStreamPart(part: StreamPart, ctx: StreamPartContext): void {
  const {
    args, appendTimelineReasoning, toolPartsMap, timelineParts, codeParts,
    collectCard, emittedCardIds, sourcesByUrl, emittedSourceUrls, searchQueries, progress,
  } = ctx.input;

  switch (part.type) {
    case "start-step": {
      if (ctx.sawAnyStartStep) {
        progress.currentStepIndex += 1;
        ctx.emit({ type: "step-start", stepIndex: progress.currentStepIndex });
      }
      ctx.sawAnyStartStep = true;
      break;
    }
    case "reasoning-delta": {
      const delta = part.text ?? part.delta ?? "";
      if (delta) {
        appendTimelineReasoning(delta, progress.currentStepIndex);
        ctx.emit({
          type: "reasoning-delta",
          text: delta,
          stepIndex: progress.currentStepIndex,
        });
      }
      break;
    }
    case "text-delta": {
      const delta = part.text ?? part.delta ?? "";
      if (delta) ctx.textFilter.push(delta, ctx.emitFilteredText);
      break;
    }
    case "tool-call":
      handleToolCallPart(part, ctx);
      break;
    case "tool-error":
    case "tool-result":
      ctx.markToolSeen();
      processToolResult({
        part, toolPartsMap, args, timelineParts, emit: ctx.emit, codeParts, collectCard,
        emittedCardIds, sourcesByUrl, emittedSourceUrls, searchQueries, progress,
      });
      break;
    case "source":
      handleSourcePart(part, ctx);
      break;
    case "error": {
      progress.streamErrored = true;
      const errMsg =
        getAiFailure(part.error, args.locale)?.message ??
        (part.error instanceof Error
          ? part.error.message
          : String(part.error || "Stream error"));
      ctx.emit({ type: "error", message: errMsg });
      break;
    }
    default:
      break;
  }
}

function emitFinalCitations(args: StreamRunnerArgs, progress: StreamProgress, emit: EmitFn): void {
  try {
    const finalCitations = args.finalizeCitations(
      progress.finalTextResolved || progress.streamedText
    );
    if (args.retrievedChunks) {
      progress.latestMeta = {
        ...progress.latestMeta,
        citedChunks: finalCitations,
        retrievedChunks: args.retrievedChunks,
      };
    }
    if (finalCitations.length > 0 || args.initialCitations.length > 0) {
      emit({ type: "citations", citations: finalCitations });
    }
  } catch {
    // ignore
  }
}

async function emitPostFinishEvents(input: ConsumeChatStreamArgs, emit: EmitFn): Promise<void> {
  const {
    args, progress, finishPromise, cleanupFailedUser, filterResponse,
    pendingPostFinishEvents, actionCards, emittedCardIds, sourcesByUrl, emittedSourceUrls,
  } = input;

  // Never emit `done` before onFinish has persisted the final assistant
  // message (and completed any DSML recovery continuation); the client
  // immediately re-reads the session on completion.
  if (!progress.streamErrored) {
    await waitWithTimeout(finishPromise, 25_000);
  }
  if (progress.streamErrored && !progress.assistantPersisted) cleanupFailedUser();
  if (progress.emptyReply && !progress.streamErrored && !progress.timedOut) {
    emit({ type: "error", message: translations[args.locale].chatEmptyReply });
  }
  if (progress.timedOut) {
    emit({ type: "error", message: getTimeoutMessage(args.locale) });
  }
  if (filterResponse && progress.finalTextResolved) {
    emit({
      type: "text-delta",
      text: progress.finalTextResolved,
      stepIndex: progress.currentStepIndex,
    });
  }
  for (const ev of pendingPostFinishEvents) {
    if (filterResponse && ev.type === "text-delta") continue;
    emit(ev);
  }
  for (const card of actionCards) {
    if (emittedCardIds.has(card.id)) continue;
    emit({ type: "action-card", part: card });
    emittedCardIds.add(card.id);
  }

  emitFinalCitations(args, progress, emit);

  for (const src of sourcesByUrl.values()) {
    if (emittedSourceUrls.has(src.url)) continue;
    emittedSourceUrls.add(src.url);
    emit({ type: "source", source: src });
  }

  emit({ type: "usage", meta: progress.latestMeta });
  emit({ type: "done", messageId: args.assistantId, meta: progress.latestMeta });
}

async function handleStreamError(
  err: unknown,
  input: ConsumeChatStreamArgs,
  emit: EmitFn
): Promise<void> {
  await waitWithTimeout(input.finishPromise, 1_500);
  if (!input.progress.assistantPersisted) input.cleanupFailedUser();
  const abortReason = input.args.abortSignal?.reason as { name?: string } | undefined;
  const errName = (err as Error)?.name;
  if (errName === "AbortError" && abortReason?.name === "TimeoutError") {
    emit({ type: "error", message: getTimeoutMessage(input.args.locale) });
  } else if (errName !== "AbortError") {
    emit({
      type: "error",
      message:
        getAiFailure(err, input.args.locale)?.message ??
        (err instanceof Error ? err.message : "Stream interrupted"),
    });
  }
}

export async function consumeChatStream(input: ConsumeChatStreamArgs) {
  const {
    controller, encoder, filterResponse, appendTimelineText, args, initialBudget,
    warnings, result, progress,
  } = input;
  const emit: EmitFn = (ev) => {
    try {
      controller.enqueue(encoder.encode(`${JSON.stringify(ev)}\n`));
    } catch {
      // stream already closed
    }
  };
  const textFilter = new DsmlTextStreamFilter();
  const { emitFilteredText, markToolSeen } = createTextEmitter(
    filterResponse,
    appendTimelineText,
    progress,
    emit
  );

  emit({
    type: "meta",
    messageId: args.assistantId,
    userMessageId: args.userMessageId,
    sessionTitle: args.resolvedSessionTitle || undefined,
    model: args.providerCfg.model,
    providerName: args.providerCfg.name,
  });
  emit({ type: "context-budget", budget: initialBudget });
  for (const w of warnings) emit({ type: "warning", message: w });
  if (args.initialCitations.length > 0) {
    emit({ type: "citations", citations: args.initialCitations });
  }
  if (input.liveEventSink) {
    input.liveEventSink.emit = emit;
    if (input.liveEventSink.buffer.length > 0) {
      const buffered = input.liveEventSink.buffer.splice(0, input.liveEventSink.buffer.length);
      for (const ev of buffered) emit(ev);
    }
  }

  const partCtx: StreamPartContext = {
    emit,
    textFilter,
    emitFilteredText,
    markToolSeen,
    sawAnyStartStep: false,
    input,
  };

  try {
    for await (const rawPart of result.fullStream) {
      handleStreamPart(rawPart as unknown as StreamPart, partCtx);
    }
    textFilter.flush(emitFilteredText);
    await emitPostFinishEvents(input, emit);
  } catch (err) {
    await handleStreamError(err, input, emit);
  } finally {
    if (input.liveEventSink) {
      input.liveEventSink.emit = null;
    }
    try {
      controller.close();
    } catch {
      // already closed
    }
  }
}
