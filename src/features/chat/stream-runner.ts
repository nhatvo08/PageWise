import { streamText, type LanguageModel, type ModelMessage, type ToolSet } from "ai";
import type { PreparedTurn, buildExtensionRuntime } from "@/features/chat-extensions/server";
import { configureWorkflow, workflowStream } from "./workflow-stream";
import { hasReplyContent } from "./message-parts";
import { extractDsmlToolCalls } from "./dsml";
import { computeContextBudget, repairStudioCall } from "./harness";
import { buildFinalParts } from "./stream-event-helpers";
import { createId } from "@/lib/utils";
import { getAiFailure } from "@/lib/ai/provider-error";
import { type ChatSurface, type ToolPermissionPolicy } from "@/core";
import type { ResolvedProviderConfig } from "@/lib/ai/provider-factory";
import type {
  ChatActionCardPart, ChatCitation, ChatCodeExecutionPart, ChatMessageMeta, ChatMessagePart,
  ChatStreamEvent, ChatToolInvocationPart, ChatWebSource,
} from "./types";
import type { StreamProgress } from "./stream-progress";
import { prepareStreamHarness } from "./prepareStreamHarness";
import { finishChatStream } from "./finishChatStream";
import { consumeChatStream } from "./consumeChatStream";
import { appendStudioResults, plainTextBody } from "./stream-output";

export interface StreamRunnerArgs {
  turn?: PreparedTurn;
  extensions?: ReturnType<typeof buildExtensionRuntime>;
  model: LanguageModel;
  providerCfg: ResolvedProviderConfig;
  system: string | undefined;
  messages: ModelMessage[];
  callParams: Record<string, unknown>;
  maxOutputTokens: number;
  tools?: ToolSet;
  maxSteps?: number;
  abortSignal?: AbortSignal;
  streamFormat: "text" | "events";
  assistantId: string;
  sessionId?: string;
  runId?: string;
  surface?: ChatSurface;
  permissionPolicy?: ToolPermissionPolicy;
  pauseOnDangerousTools?: boolean;
  enableSubAgent?: boolean;
  userMessageId?: string;
  userRequest?: string;
  currentUnit?: number;
  resolvedSessionTitle: string;
  initialCitations: ChatCitation[];
  retrievedChunks?: ChatCitation[];
  initialWarnings: string[];
  compactHeaderCitations: string;
  locale: "vi" | "en";
  minAbortPersistChars?: number;
  finalizeCitations: (finalText: string) => ChatCitation[];
  onPersistAssistant: (payload: {
    text: string;
    citations: ChatCitation[];
    parts: ChatMessagePart[];
    meta: ChatMessageMeta;
  }) => void;
  onCleanupFailedUser: () => void;
}

export function runChatStream(args: StreamRunnerArgs): Response {
  configureWorkflow(args);
  const workflow = workflowStream(args);
  if (workflow) return workflow;
  const filterResponse = args.turn?.filterResponse;
  const startedAt = Date.now();
  let cleanupCalled = false;
  const cleanupFailedUser = () => {
    if (cleanupCalled) return;
    cleanupCalled = true;
    progress.assistantPersisted = false;
    args.onCleanupFailedUser();
  };
  let resolveFinish!: () => void;
  const finishPromise = new Promise<void>((resolve) => {
    resolveFinish = resolve;
  });

  let onChunkSawToolSinceLastText = false;
  const timelineParts: ChatMessagePart[] = [];
  const pendingPostFinishEvents: ChatStreamEvent[] = [];
  const toolPartsMap = new Map<
    string,
    { part: ChatToolInvocationPart; startedAt: number; rawInput?: unknown }
  >();
  const codeParts: ChatCodeExecutionPart[] = [];
  const sourcesByUrl = new Map<string, ChatWebSource>();
  const emittedSourceUrls = new Set<string>();
  const searchQueries = new Set<string>();
  const actionCards: ChatActionCardPart[] = [];
  const cardsByCall = new Map<string, ChatActionCardPart>();
  const emittedCardIds = new Set<string>();

  function appendTimelineReasoning(delta: string, stepIdx: number) {
    const last = timelineParts[timelineParts.length - 1];
    if (last && last.type === "reasoning" && (last.stepIndex ?? 0) === stepIdx) {
      last.text += delta;
    } else {
      timelineParts.push({ type: "reasoning", text: delta, stepIndex: stepIdx });
    }
  }

  function appendTimelineText(delta: string, stepIdx: number) {
    const last = timelineParts[timelineParts.length - 1];
    if (last && last.type === "text" && (last.stepIndex ?? 0) === stepIdx) {
      last.text += delta;
    } else {
      timelineParts.push({ type: "text", text: delta, stepIndex: stepIdx });
    }
  }

  function collectCard(
    callId: string,
    output: unknown,
    stepIdx = progress.currentStepIndex,
    addToTimeline = true
  ) {
    if (!output || typeof output !== "object" || !("__pwActionCard" in output)) return;
    const data = output.__pwActionCard;
    if (!data || typeof data !== "object") return;
    const existing = cardsByCall.get(callId);
    if (existing) {
      if (addToTimeline) {
        existing.stepIndex = stepIdx;
        if (!timelineParts.some((p) => p.type === "action-card" && p.id === existing.id)) {
          timelineParts.push(existing);
        }
      }
      return existing;
    }
    const card: ChatActionCardPart = {
      type: "action-card", id: createId("act"), status: "pending",
      data: data as ChatActionCardPart["data"],
      stepIndex: stepIdx,
    };
    cardsByCall.set(callId, card);
    actionCards.push(card);
    if (addToTimeline) {
      timelineParts.push(card);
    }
    return card;
  }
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

  const { hasTools, harnessTools, harnessController, offloadStore } = prepareStreamHarness({ args, initialBudget, timelineParts, pendingPostFinishEvents });
  const isPlainTextStream = args.streamFormat === "text";

  const result = streamText({
    maxRetries: 0,
    model: args.model,
    system: args.system,
    messages: args.messages,
    ...(args.callParams as Record<string, unknown>),
    ...(hasTools && harnessTools
      ? {
          tools: harnessTools,
          repairToolCall: repairStudioCall,
          stopWhen: harnessController.buildStopConditions(),
          prepareStep: harnessController.prepareStep,
        }
      : {}),
    maxOutputTokens: args.maxOutputTokens,
    abortSignal: args.abortSignal,
    onStepFinish: async (stepEvent) => {
      await harnessController.onStepFinish(stepEvent.finishReason);
    },
    onChunk: ({ chunk }) => {
      const c = chunk as unknown as {
        type: string;
        text?: string;
        delta?: string;
      };
      if (chunk.type === "tool-call") {
        onChunkSawToolSinceLastText = true;
      } else if (chunk.type === "tool-result") {
        onChunkSawToolSinceLastText = true;
        // Register the card immediately in actionCards/cardsByCall so onFinish
        // never triggers the text-only fallback, but defer timelineParts push
        // to fullStream in NDJSON mode so ordering & stepIndex stay exact.
        if (!chunk.preliminary) {
          const out = chunk.output;
          if (chunk.toolName === "write_artifact" && out && typeof out === "object" &&
              "ok" in out && out.ok === true && "id" in out && typeof out.id === "string" &&
              "__pwArtifact" in out && typeof out.__pwArtifact === "string") {
            progress.artifactFences.set(out.id, out.__pwArtifact);
          }
          if (isPlainTextStream && out && typeof out === "object" && "__pwGeneratedFile" in out) {
            timelineParts.push(out.__pwGeneratedFile as ChatMessagePart);
          }
          collectCard(chunk.toolCallId, chunk.output, progress.currentStepIndex, isPlainTextStream);
        }
      } else if (c.type === "tool-error") {
        onChunkSawToolSinceLastText = true;
      } else if (chunk.type === "text-delta") {
        const delta = c.text ?? c.delta ?? "";
        if (!delta) return;
        if (progress.firstTokenAt === null) progress.firstTokenAt = Date.now();
        if (progress.reasoningStartedAt !== null && progress.reasoningEndedAt === null) {
          progress.reasoningEndedAt = Date.now();
        }
        if (
          onChunkSawToolSinceLastText &&
          progress.streamedText.trim().length > 0 &&
          !progress.streamedText.endsWith("\n") &&
          !delta.startsWith("\n")
        ) {
          progress.streamedText += "\n\n";
        }
        onChunkSawToolSinceLastText = false;
        progress.streamedText += delta;
      } else if (chunk.type === "reasoning-delta") {
        const delta = c.text ?? c.delta ?? "";
        if (!delta) return;
        if (progress.reasoningStartedAt === null) progress.reasoningStartedAt = Date.now();
        progress.reasoningText += delta;
      }
    },
    onError: ({ error }) => {
      progress.streamErrored = true;
      console.warn(
        "[PageWise Chat Stream Error]",
        getAiFailure(error, args.locale)?.message ?? (error instanceof Error ? error.message : error)
      );
    },
    onAbort: ({ steps }) => {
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
      const partial = filterResponse ? "" :
        appendStudioResults(cleaned, progress, appendTimelineText, pendingPostFinishEvents);
      progress.finalTextResolved = partial;
      const minChars = args.minAbortPersistChars ?? 16;
      if (partial.length >= minChars || actionCards.length || hasReplyContent("", timelineParts)) {
        const finalCitations = args.finalizeCitations(partial);
        progress.latestMeta = {
          ...progress.latestMeta,
          durationMs: Date.now() - startedAt,
          ttftMs: progress.firstTokenAt ? progress.firstTokenAt - startedAt : undefined,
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
            toolParts: Array.from(toolPartsMap.values()).map((x) => x.part),
            codeParts,
            sources: Array.from(sourcesByUrl.values()),
            searchQueries: Array.from(searchQueries),
            actionCards,
          }),
          meta: progress.latestMeta,
        });
        progress.assistantPersisted = true;
      } else {
        // Early abort/timeout with nothing worth persisting: clean up the
        // pending user turn so no orphaned user message or deactivated branch remains.
        cleanupFailedUser();
      }
      resolveFinish?.();
    },
    onFinish: async (event) => {
      await finishChatStream({
        event, harnessTools, args, toolPartsMap, timelineParts, pendingPostFinishEvents,
        actionCards, collectCard, appendTimelineText, filterResponse, searchQueries,
        sourcesByUrl, startedAt, warnings, initialBudget, offloadStore, codeParts,
        cleanupFailedUser, resolveFinish, progress,
      });
    },
  });

  // Backward-compatible plain text stream (default when streamFormat="text" or legacy mocks without fullStream)
  if (args.streamFormat === "text" || !("fullStream" in result) || !result.fullStream) {
    const response = result.toTextStreamResponse();
    response.headers.set("X-Pagewise-Message-Id", args.assistantId);
    response.headers.set("X-Pagewise-Citations", args.compactHeaderCitations);
    if (args.resolvedSessionTitle) {
      response.headers.set(
        "X-Pagewise-Session-Title",
        encodeURIComponent(args.resolvedSessionTitle.slice(0, 120))
      );
    }
    if (!response.body) return response;
    const guarded = plainTextBody(response.body, finishPromise, progress,
      pendingPostFinishEvents, Boolean(filterResponse), cleanupFailedUser);
    return new Response(guarded, {
      status: response.status,
      headers: response.headers,
    });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      await consumeChatStream({
        controller, encoder, filterResponse, appendTimelineText, args, initialBudget,
        warnings, result, appendTimelineReasoning, toolPartsMap, timelineParts, codeParts,
        collectCard, emittedCardIds, sourcesByUrl, emittedSourceUrls, searchQueries,
        finishPromise, cleanupFailedUser, pendingPostFinishEvents, actionCards, progress,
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
      encodeURIComponent(args.resolvedSessionTitle.slice(0, 120))
    );
  }
  return new Response(stream, { status: 200, headers });
}
