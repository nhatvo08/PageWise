import type { streamText } from "ai";
import { hasReplyContent } from "./message-parts";
import { encodeChatTitle } from "./service-helpers";
import { extractDsmlToolCalls } from "./dsml";
import { computeContextBudget } from "./harness";
import { buildFinalParts } from "./stream-event-helpers";
import { createId } from "@/lib/utils";
import type { ContextBudgetSnapshot } from "@/core";
import type {
  ChatActionCardPart,
  ChatCodeExecutionPart,
  ChatMessagePart,
  ChatStreamEvent,
  ChatToolInvocationPart,
  ChatWebSource,
} from "./types";
import type { StreamProgress } from "./stream-progress";
import type { StreamRunnerArgs } from "./stream-runner";
import { consumeChatStream } from "./consumeChatStream";
import { appendStudioResults, plainTextBody } from "./stream-output";

export interface LiveEventSink {
  emit: ((ev: ChatStreamEvent) => void) | null;
  buffer: ChatStreamEvent[];
}

interface StreamRuntimeState {
  startedAt: number;
  cleanupFailedUser: () => void;
  finishPromise: Promise<void>;
  resolveFinish: () => void;
  onChunkSawToolSinceLastText: boolean;
  timelineParts: ChatMessagePart[];
  pendingPostFinishEvents: ChatStreamEvent[];
  liveEventSink: LiveEventSink;
  emitLiveEvent: (ev: ChatStreamEvent) => void;
  toolPartsMap: Map<
    string,
    { part: ChatToolInvocationPart; startedAt: number; rawInput?: unknown }
  >;
  codeParts: ChatCodeExecutionPart[];
  sourcesByUrl: Map<string, ChatWebSource>;
  emittedSourceUrls: Set<string>;
  searchQueries: Set<string>;
  actionCards: ChatActionCardPart[];
  cardsByCall: Map<string, ChatActionCardPart>;
  emittedCardIds: Set<string>;
  warnings: string[];
  initialBudget: ContextBudgetSnapshot;
  progress: StreamProgress;
}

export function createStreamRuntimeState(
  args: StreamRunnerArgs
): StreamRuntimeState {
  const startedAt = Date.now();
  let cleanupCalled = false;
  let resolveFinish!: () => void;
  const finishPromise = new Promise<void>((resolve) => {
    resolveFinish = resolve;
  });
  const warnings = [...args.initialWarnings];
  const initialBudget = computeContextBudget({
    contextWindow: args.providerCfg.options?.contextWindow,
    systemText: args.system,
    messages: args.messages,
  });

  const progress: StreamProgress = {
    artifactFences: new Map(),
    firstTokenAt: null,
    reasoningStartedAt: null,
    reasoningEndedAt: null,
    streamErrored: false,
    emptyReply: false,
    assistantPersisted: false,
    timedOut: false,
    streamedText: "",
    reasoningText: "",
    finalTextResolved: "",
    currentStepIndex: 0,
    fallback: null,
    latestMeta: {
      model: args.providerCfg.model,
      providerName: args.providerCfg.name,
      providerType: args.providerCfg.providerType,
      warnings: warnings.length > 0 ? warnings : undefined,
      contextBudget: initialBudget,
    },
  };

  const cleanupFailedUser = () => {
    if (cleanupCalled) return;
    cleanupCalled = true;
    progress.assistantPersisted = false;
    args.onCleanupFailedUser();
  };

  const liveEventSink: LiveEventSink = { emit: null, buffer: [] };
  const emitLiveEvent = (ev: ChatStreamEvent) => {
    if (liveEventSink.emit) {
      liveEventSink.emit(ev);
    } else {
      liveEventSink.buffer.push(ev);
    }
  };

  return {
    startedAt,
    cleanupFailedUser,
    finishPromise,
    resolveFinish,
    onChunkSawToolSinceLastText: false,
    timelineParts: [],
    pendingPostFinishEvents: [],
    liveEventSink,
    emitLiveEvent,
    toolPartsMap: new Map(),
    codeParts: [],
    sourcesByUrl: new Map(),
    emittedSourceUrls: new Set(),
    searchQueries: new Set(),
    actionCards: [],
    cardsByCall: new Map(),
    emittedCardIds: new Set(),
    warnings,
    initialBudget,
    progress,
  };
}

export function appendTimelinePart(
  timelineParts: ChatMessagePart[],
  type: "reasoning" | "text",
  delta: string,
  stepIdx: number
): void {
  const last = timelineParts[timelineParts.length - 1];
  if (last && last.type === type && (last.stepIndex ?? 0) === stepIdx) {
    last.text += delta;
  } else {
    timelineParts.push({ type, text: delta, stepIndex: stepIdx });
  }
}

export function collectStreamActionCard(
  state: StreamRuntimeState,
  callId: string,
  output: unknown,
  stepIdx = state.progress.currentStepIndex,
  addToTimeline = true
): ChatActionCardPart | undefined {
  if (!output || typeof output !== "object" || !("__pwActionCard" in output)) {
    return undefined;
  }
  const data = output.__pwActionCard;
  if (!data || typeof data !== "object") return undefined;
  const existing = state.cardsByCall.get(callId);
  if (existing) {
    if (addToTimeline) {
      existing.stepIndex = stepIdx;
      if (
        !state.timelineParts.some(
          (p) => p.type === "action-card" && p.id === existing.id
        )
      ) {
        state.timelineParts.push(existing);
      }
    }
    return existing;
  }
  const card: ChatActionCardPart = {
    type: "action-card",
    id: createId("act"),
    status: "pending",
    data: data as ChatActionCardPart["data"],
    stepIndex: stepIdx,
  };
  state.cardsByCall.set(callId, card);
  state.actionCards.push(card);
  if (addToTimeline) {
    state.timelineParts.push(card);
  }
  return card;
}

export function handleStreamChunk(
  state: StreamRuntimeState,
  rawChunk: unknown,
  isPlainTextStream: boolean
): void {
  const chunk = rawChunk as {
    type: string;
    text?: string;
    delta?: string;
    preliminary?: boolean;
    output?: unknown;
    toolName?: string;
    toolCallId?: string;
  };
  const { progress } = state;

  if (chunk.type === "tool-call" || chunk.type === "tool-error") {
    state.onChunkSawToolSinceLastText = true;
    return;
  }

  if (chunk.type === "tool-result") {
    state.onChunkSawToolSinceLastText = true;
    // Register the card immediately in actionCards/cardsByCall so onFinish
    // never triggers the text-only fallback, but defer timelineParts push
    // to fullStream in NDJSON mode so ordering & stepIndex stay exact.
    if (!chunk.preliminary) {
      const out = chunk.output;
      if (
        chunk.toolName === "write_artifact" &&
        out &&
        typeof out === "object" &&
        "ok" in out &&
        out.ok === true &&
        "id" in out &&
        typeof out.id === "string" &&
        "__pwArtifact" in out &&
        typeof out.__pwArtifact === "string"
      ) {
        progress.artifactFences.set(out.id, out.__pwArtifact);
      }
      if (isPlainTextStream && out && typeof out === "object" && "__pwGeneratedFile" in out) {
        state.timelineParts.push(out.__pwGeneratedFile as ChatMessagePart);
      }
      if (chunk.toolCallId) {
        collectStreamActionCard(
          state,
          chunk.toolCallId,
          chunk.output,
          progress.currentStepIndex,
          isPlainTextStream
        );
      }
    }
    return;
  }

  if (chunk.type === "text-delta") {
    const delta = chunk.text ?? chunk.delta ?? "";
    if (!delta) return;
    if (progress.firstTokenAt === null) progress.firstTokenAt = Date.now();
    if (progress.reasoningStartedAt !== null && progress.reasoningEndedAt === null) {
      progress.reasoningEndedAt = Date.now();
    }
    if (
      state.onChunkSawToolSinceLastText &&
      progress.streamedText.trim().length > 0 &&
      !progress.streamedText.endsWith("\n") &&
      !delta.startsWith("\n")
    ) {
      progress.streamedText += "\n\n";
    }
    state.onChunkSawToolSinceLastText = false;
    progress.streamedText += delta;
    return;
  }

  if (chunk.type === "reasoning-delta") {
    const delta = chunk.text ?? chunk.delta ?? "";
    if (!delta) return;
    if (progress.reasoningStartedAt === null) progress.reasoningStartedAt = Date.now();
    progress.reasoningText += delta;
  }
}

export function handleStreamAbort(
  state: StreamRuntimeState,
  args: StreamRunnerArgs,
  filterResponse: boolean | undefined,
  steps: ReadonlyArray<{ text?: string }>
): void {
  const { progress, timelineParts, pendingPostFinishEvents, actionCards } = state;
  const timedOutAbort =
    (args.abortSignal?.reason as { name?: string } | undefined)?.name ===
    "TimeoutError";
  if (timedOutAbort) progress.timedOut = true;
  const rawPartial =
    progress.streamedText.trim() ||
    steps
      .map((s) => s.text || "")
      .join("")
      .trim();
  // Strip leaked DeepSeek DSML markup if the stream aborted mid-tool-tag.
  const cleaned = rawPartial.includes("<｜DSML｜")
    ? extractDsmlToolCalls(rawPartial).cleanedText.trim()
    : rawPartial;
  // Do not expose an unfiltered draft on interrupted after_response turns.
  const partial = filterResponse
    ? ""
    : appendStudioResults(
        cleaned,
        progress,
        (delta, stepIdx) => appendTimelinePart(timelineParts, "text", delta, stepIdx),
        pendingPostFinishEvents
      );
  progress.finalTextResolved = partial;
  const minChars = args.minAbortPersistChars ?? 16;
  if (
    partial.length >= minChars ||
    actionCards.length ||
    hasReplyContent("", timelineParts)
  ) {
    const finalCitations = args.finalizeCitations(partial);
    progress.latestMeta = {
      ...progress.latestMeta,
      durationMs: Date.now() - state.startedAt,
      ttftMs: progress.firstTokenAt ? progress.firstTokenAt - state.startedAt : undefined,
      finishReason: timedOutAbort ? "error" : "aborted",
    };
    args.onPersistAssistant({
      text: partial,
      citations: finalCitations,
      parts: buildFinalParts({
        timelineParts,
        reasoningText: progress.reasoningText,
        reasoningDurationMs:
          progress.reasoningStartedAt !== null
            ? (progress.reasoningEndedAt ?? Date.now()) - progress.reasoningStartedAt
            : undefined,
        toolParts: Array.from(state.toolPartsMap.values()).map((x) => x.part),
        codeParts: state.codeParts,
        sources: Array.from(state.sourcesByUrl.values()),
        searchQueries: Array.from(state.searchQueries),
        actionCards,
      }),
      meta: progress.latestMeta,
    });
    progress.assistantPersisted = true;
  } else {
    // Early abort/timeout with nothing worth persisting: clean up the
    // pending user turn so no orphaned user message or deactivated branch remains.
    state.cleanupFailedUser();
  }
  state.resolveFinish?.();
}

export function buildTextStreamResponse(
  result: ReturnType<typeof streamText>,
  state: StreamRuntimeState,
  args: StreamRunnerArgs,
  hasFilterResponse: boolean
): Response {
  const response = result.toTextStreamResponse();
  response.headers.set("X-Pagewise-Message-Id", args.assistantId);
  response.headers.set("X-Pagewise-Citations", args.compactHeaderCitations);
  if (args.resolvedSessionTitle) {
    response.headers.set(
      "X-Pagewise-Session-Title",
      encodeChatTitle(args.resolvedSessionTitle)
    );
  }
  if (!response.body) return response;
  const guarded = plainTextBody(
    response.body,
    state.finishPromise,
    state.progress,
    state.pendingPostFinishEvents,
    hasFilterResponse,
    state.cleanupFailedUser
  );
  return new Response(guarded, {
    status: response.status,
    headers: response.headers,
  });
}

export function buildNdjsonStreamResponse(
  fullStream: ReturnType<typeof streamText>["fullStream"],
  state: StreamRuntimeState,
  args: StreamRunnerArgs,
  filterResponse: boolean | undefined
): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      await consumeChatStream({
        controller,
        encoder,
        filterResponse,
        appendTimelineText: (delta, stepIdx) =>
          appendTimelinePart(state.timelineParts, "text", delta, stepIdx),
        args,
        initialBudget: state.initialBudget,
        warnings: state.warnings,
        fullStream,
        appendTimelineReasoning: (delta, stepIdx) =>
          appendTimelinePart(state.timelineParts, "reasoning", delta, stepIdx),
        toolPartsMap: state.toolPartsMap,
        timelineParts: state.timelineParts,
        codeParts: state.codeParts,
        collectCard: (callId, output, stepIdx, addToTimeline) =>
          collectStreamActionCard(state, callId, output, stepIdx, addToTimeline),
        emittedCardIds: state.emittedCardIds,
        sourcesByUrl: state.sourcesByUrl,
        emittedSourceUrls: state.emittedSourceUrls,
        searchQueries: state.searchQueries,
        finishPromise: state.finishPromise,
        cleanupFailedUser: state.cleanupFailedUser,
        pendingPostFinishEvents: state.pendingPostFinishEvents,
        liveEventSink: state.liveEventSink,
        actionCards: state.actionCards,
        progress: state.progress,
      });
    },
  });

  const headers = new Headers({
    "Content-Type": "application/x-ndjson; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    "X-Pagewise-Message-Id": args.assistantId,
    "X-Pagewise-Citations": args.compactHeaderCitations,
  });
  if (args.resolvedSessionTitle) {
    headers.set(
      "X-Pagewise-Session-Title",
      encodeChatTitle(args.resolvedSessionTitle)
    );
  }
  return new Response(stream, { status: 200, headers });
}
