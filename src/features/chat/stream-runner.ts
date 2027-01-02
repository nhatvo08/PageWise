import { streamText, type LanguageModel, type ModelMessage, type ToolSet } from "ai";
import type { PreparedTurn, buildExtensionRuntime } from "@/features/chat-extensions/server";
import { configureWorkflow, workflowStream } from "./workflow-stream";
import {
  finishRunTrace,
  parseGoalSlashCommand,
  repairStudioCall,
  startRunTrace,
  type OffloadedToolEntry,
} from "./harness";
import { translations } from "@/lib/i18n/translations";
import { getAiFailure } from "@/lib/ai/provider-error";
import { resolveExecutionMode, type ChatSurface, type ToolPermissionPolicy } from "@/core";
import { createId } from "@/lib/utils";
import type { ResolvedProviderConfig } from "@/lib/ai/provider-factory";
import type { ChatCitation, ChatMessageMeta, ChatMessagePart } from "./types";
import { prepareStreamHarness } from "./prepareStreamHarness";
import { finishChatStream } from "./finishChatStream";
import {
  registerSteerableRun,
  unregisterSteerableRun,
} from "./steering-queue";
import {
  appendTimelinePart,
  buildNdjsonStreamResponse,
  buildTextStreamResponse,
  collectStreamActionCard,
  createStreamRuntimeState,
  handleStreamAbort,
  handleStreamChunk,
} from "./stream-runnerHelpers";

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
  projectId?: string | null;
  documentId?: string;
  courseId?: string;
  runId?: string;
  surface?: ChatSurface;
  permissionPolicy?: ToolPermissionPolicy;
  pauseOnDangerousTools?: boolean;
  enableSubAgent?: boolean;
  initialOffloadedEntries?: OffloadedToolEntry[];
  initialDynamicActiveTools?: string[];
  routedTier?: "fast" | "balanced" | "deep";
  routedReason?: string;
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
  const effectiveRunId = args.runId || createId("run");
  const state = createStreamRuntimeState(args);
  const { hasTools, harnessTools, harnessController, offloadStore } =
    prepareStreamHarness({
      args,
      effectiveRunId,
      initialBudget: state.initialBudget,
      timelineParts: state.timelineParts,
      pendingPostFinishEvents: state.pendingPostFinishEvents,
      emitLiveEvent: state.emitLiveEvent,
    });
  registerSteerableRun({
    runId: effectiveRunId,
    sessionId: args.sessionId,
    steerable: hasTools && harnessController.maxSteps > 1,
  });
  if (args.sessionId) {
    startRunTrace({
      id: effectiveRunId,
      sessionId: args.sessionId,
      surface: args.surface ?? "standalone",
      assistantMessageId: args.assistantId,
      executionMode: resolveExecutionMode(args.permissionPolicy),
      goalConfig: args.userRequest ? parseGoalSlashCommand(args.userRequest) : null,
    });
  }
  const isPlainTextStream = args.streamFormat === "text";

  const startStream = () => streamText({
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
    onChunk: ({ chunk }) => handleStreamChunk(state, chunk, isPlainTextStream),
    onError: ({ error }) => {
      unregisterSteerableRun(effectiveRunId);
      state.progress.streamErrored = true;
      const errMsg =
        getAiFailure(error, args.locale)?.message ??
        translations[args.locale].chatInterrupted;
      if (args.sessionId) {
        finishRunTrace({ runId: effectiveRunId, status: "error", errorMessage: errMsg });
      }
      console.warn("[PageWise Chat Stream Error]", errMsg);
    },
    onAbort: ({ steps }) => {
      unregisterSteerableRun(effectiveRunId);
      if (args.sessionId) {
        finishRunTrace({ runId: effectiveRunId, status: "aborted", totalSteps: steps.length });
      }
      handleStreamAbort(state, args, Boolean(filterResponse), steps);
    },
    onFinish: async (event) => {
      unregisterSteerableRun(effectiveRunId);
      await finishChatStream({
        effectiveRunId,
        compactedMidRun: Boolean(harnessController.state.compactedMidRun),
        doomLoopTripped: Boolean(harnessController.state.doomLoopTripped),
        pausedForApproval: Boolean(harnessController.state.pausedForApproval),
        event,
        harnessTools,
        args,
        toolPartsMap: state.toolPartsMap,
        timelineParts: state.timelineParts,
        pendingPostFinishEvents: state.pendingPostFinishEvents,
        actionCards: state.actionCards,
        collectCard: (callId, output, stepIdx, addToTimeline) =>
          collectStreamActionCard(state, callId, output, stepIdx, addToTimeline),
        appendTimelineText: (delta, stepIdx) =>
          appendTimelinePart(state.timelineParts, "text", delta, stepIdx),
        filterResponse,
        searchQueries: state.searchQueries,
        sourcesByUrl: state.sourcesByUrl,
        startedAt: state.startedAt,
        warnings: state.warnings,
        initialBudget: state.initialBudget,
        offloadStore,
        codeParts: state.codeParts,
        cleanupFailedUser: state.cleanupFailedUser,
        resolveFinish: state.resolveFinish,
        progress: state.progress,
      });
    },
  });

  try {
    const result = startStream();
    // Accessing the SDK getter creates a new stream branch on every read.
    const fullStream = args.streamFormat === "events" ? result.fullStream : undefined;
    return fullStream
      ? buildNdjsonStreamResponse(fullStream, state, args, Boolean(filterResponse))
      : buildTextStreamResponse(result, state, args, Boolean(filterResponse));
  } catch (error) {
    unregisterSteerableRun(effectiveRunId);
    if (args.sessionId) {
      finishRunTrace({
        runId: effectiveRunId, status: "error",
        errorMessage: getAiFailure(error, args.locale)?.message ?? translations[args.locale].chatInterrupted,
      });
    }
    throw error;
  }
}
