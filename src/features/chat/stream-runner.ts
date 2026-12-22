import {
  streamText,
  type LanguageModel,
  type ModelMessage,
  type ToolSet,
} from "ai";
import { translations } from "@/lib/i18n/translations";
import { hasReplyContent } from "./message-parts";
import { draftNoteFromReply } from "./note-fallback";
import { DsmlTextStreamFilter, extractDsmlToolCalls } from "./dsml";
import { isDuplicateActionCard, recoverDsmlFromText } from "./dsml-recovery";
import {
  buildReadToolOutputTool,
  buildSubAgentTool,
  computeContextBudget,
  createHarnessLoopController,
  runBoundedAutoContinue,
  saveRunCheckpoint,
  ToolOutputOffloadStore,
  wrapToolsWithHarness,
} from "./harness";
import {
  buildFinalParts,
  formatToolOutputPreview,
  getToolLabel,
  summarizeToolOutput,
  tryExtractCodeExecution,
} from "./stream-event-helpers";
import { createId } from "@/lib/utils";
import {
  evaluateToolPermission,
  type ChatSurface,
  type PendingApprovalItem,
  type ToolPermissionPolicy,
} from "@/core";
import type { ResolvedProviderConfig } from "@/lib/ai/provider-factory";
import type {
  ChatActionCardPart,
  ChatCitation,
  ChatCodeExecutionPart,
  ChatGeneratedFilePart,
  ChatMessageMeta,
  ChatMessagePart,
  ChatStreamEvent,
  ChatTaskPlanPart,
  ChatToolInvocationPart,
  ChatWebSource,
  WorkspaceUiAction,
} from "./types";

export interface StreamRunnerArgs {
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
  const startedAt = Date.now();
  let firstTokenAt: number | null = null;
  let reasoningStartedAt: number | null = null;
  let reasoningEndedAt: number | null = null;
  let streamErrored = false;
  let emptyReply = false;
  let assistantPersisted = false;
  let cleanupCalled = false;
  let timedOut = false;
  const cleanupFailedUser = () => {
    if (cleanupCalled) return;
    cleanupCalled = true;
    assistantPersisted = false;
    args.onCleanupFailedUser();
  };
  let resolveFinish!: () => void;
  const finishPromise = new Promise<void>((resolve) => {
    resolveFinish = resolve;
  });

  let streamedText = "";
  let reasoningText = "";
  let finalTextResolved = "";
  let currentStepIndex = 0;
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
    stepIdx = currentStepIndex,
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
  let fallback: ChatActionCardPart | null = null;
  const warnings = [...args.initialWarnings];

  const initialBudget = computeContextBudget({
    contextWindow: args.providerCfg.options?.contextWindow,
    systemText: args.system,
    messages: args.messages,
  });

  let latestMeta: ChatMessageMeta = {
    model: args.providerCfg.model,
    providerName: args.providerCfg.name,
    providerType: args.providerCfg.providerType,
    warnings: warnings.length > 0 ? warnings : undefined,
    contextBudget: initialBudget,
  };

  const hasTools = Boolean(args.tools && Object.keys(args.tools).length > 0);
  const offloadStore = new ToolOutputOffloadStore();
  const harnessController = createHarnessLoopController({
    maxSteps: args.maxSteps,
    hasTools,
    locale: args.locale,
  });
  const mergedToolsWithOffload: ToolSet | undefined =
    hasTools && args.tools
      ? {
          ...args.tools,
          ...buildReadToolOutputTool(offloadStore, args.locale),
          ...(args.enableSubAgent
            ? buildSubAgentTool({
                model: args.model,
                availableTools: args.tools,
                locale: args.locale,
                abortSignal: args.abortSignal,
              })
            : {}),
        }
      : undefined;
  const harnessTools =
    hasTools && mergedToolsWithOffload
      ? wrapToolsWithHarness({
          tools: mergedToolsWithOffload,
          locale: args.locale,
          doomLoopGuard: harnessController.doomLoopGuard,
          loopState: harnessController.state,
          middlewares: harnessController.middlewares,
          maxOutputChars: offloadStore.threshold,
          onPermissionCheck:
            args.pauseOnDangerousTools && args.sessionId
              ? async ({ toolName, toolCallId, input, stepIndex }) => {
                  const { decision, riskLevel } = evaluateToolPermission(
                    toolName,
                    args.permissionPolicy
                  );
                  if (decision === "deny") {
                    return {
                      allow: false,
                      overrideOutput: {
                        ok: false,
                        error:
                          args.locale === "vi"
                            ? `Công cụ "${toolName}" đã bị tắt trong chính sách phiên này.`
                            : `Tool "${toolName}" is denied by this session's policy.`,
                      },
                    };
                  }
                  if (decision === "ask" && riskLevel === "dangerous") {
                    // Concurrent tool requests need distinct decision records.
                    const effectiveRunId = harnessController.state.pendingApprovals.length
                      ? createId("run")
                      : args.runId || createId("run");
                    const approval: PendingApprovalItem = {
                      id: createId("apr"),
                      toolCallId,
                      toolName,
                      label: getToolLabel(toolName, args.locale),
                      riskLevel,
                      args:
                        input && typeof input === "object"
                          ? (input as Record<string, unknown>)
                          : undefined,
                      stepIndex,
                    };
                    harnessController.state.pausedForApproval = true;
                    harnessController.state.pendingApprovals.push(approval);
                    try {
                      saveRunCheckpoint({
                        id: effectiveRunId,
                        sessionId: args.sessionId!,
                        surface: args.surface ?? "reader",
                        assistantMessageId: args.assistantId,
                        status: "paused_for_approval",
                        stepIndex,
                        pendingApproval: approval,
                        contextBudget: initialBudget,
                      });
                    } catch {
                      // Non-fatal in mock/unit environments without session row
                    }
                    timelineParts.push({
                      type: "approval-prompt",
                      id: approval.id,
                      runId: effectiveRunId,
                      approval,
                      status: "pending",
                      stepIndex,
                    });
                    pendingPostFinishEvents.push({
                      type: "approval-required",
                      runId: effectiveRunId,
                      approval,
                    });
                    return { allow: false };
                  }
                  return { allow: true };
                }
              : undefined,
          onOversizedOutput: ({ toolName, serialized }) => {
            const offloaded = offloadStore.store(toolName, serialized);
            return {
              ok: true,
              offloaded: true,
              offloadedId: offloaded.offloadedId,
              totalChars: offloaded.totalChars,
              preview: offloaded.preview,
            };
          },
        })
      : undefined;

  const isPlainTextStream = args.streamFormat === "text";

  const result = streamText({
    model: args.model,
    system: args.system,
    messages: args.messages,
    ...(args.callParams as Record<string, unknown>),
    ...(hasTools && harnessTools
      ? {
          tools: harnessTools,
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
          collectCard(chunk.toolCallId, chunk.output, currentStepIndex, isPlainTextStream);
        }
      } else if (c.type === "tool-error") {
        onChunkSawToolSinceLastText = true;
      } else if (chunk.type === "text-delta") {
        const delta = c.text ?? c.delta ?? "";
        if (!delta) return;
        if (firstTokenAt === null) firstTokenAt = Date.now();
        if (reasoningStartedAt !== null && reasoningEndedAt === null) {
          reasoningEndedAt = Date.now();
        }
        if (
          onChunkSawToolSinceLastText &&
          streamedText.trim().length > 0 &&
          !streamedText.endsWith("\n") &&
          !delta.startsWith("\n")
        ) {
          streamedText += "\n\n";
        }
        onChunkSawToolSinceLastText = false;
        streamedText += delta;
      } else if (chunk.type === "reasoning-delta") {
        const delta = c.text ?? c.delta ?? "";
        if (!delta) return;
        if (reasoningStartedAt === null) reasoningStartedAt = Date.now();
        reasoningText += delta;
      }
    },
    onError: ({ error }) => {
      streamErrored = true;
      console.warn(
        "[PageWise Chat Stream Error]",
        error instanceof Error ? error.message : error
      );
    },
    onAbort: ({ steps }) => {
      const timedOutAbort =
        (args.abortSignal?.reason as { name?: string } | undefined)?.name ===
        "TimeoutError";
      if (timedOutAbort) timedOut = true;
      const rawPartial =
        streamedText.trim() ||
        steps
          .map((s) => s.text || "")
          .join("")
          .trim();
      // Strip leaked DeepSeek DSML markup if the stream aborted mid-tool-tag.
      const partial = rawPartial.includes("<｜DSML｜")
        ? extractDsmlToolCalls(rawPartial).cleanedText.trim()
        : rawPartial;
      const minChars = args.minAbortPersistChars ?? 16;
      if (partial.length >= minChars || actionCards.length || hasReplyContent("", timelineParts)) {
        const finalCitations = args.finalizeCitations(partial);
        latestMeta = {
          ...latestMeta,
          durationMs: Date.now() - startedAt,
          ttftMs: firstTokenAt ? firstTokenAt - startedAt : undefined,
          finishReason: timedOutAbort ? "error" : "aborted",
        };
        args.onPersistAssistant({
          text: partial,
          citations: finalCitations,
          parts: buildFinalParts({
            timelineParts,
            reasoningText,
            reasoningDurationMs:
              reasoningStartedAt !== null
                ? (reasoningEndedAt ?? Date.now()) - reasoningStartedAt
                : undefined,
            toolParts: Array.from(toolPartsMap.values()).map((x) => x.part),
            codeParts,
            sources: Array.from(sourcesByUrl.values()),
            searchQueries: Array.from(searchQueries),
            actionCards,
          }),
          meta: latestMeta,
        });
        assistantPersisted = true;
      } else {
        // Early abort/timeout with nothing worth persisting: clean up the
        // pending user turn so no orphaned user message or deactivated branch remains.
        cleanupFailedUser();
      }
      resolveFinish?.();
    },
    onFinish: async (event) => {
      // `event.text` only contains the final step when tools are used. The
      // live NDJSON stream and onChunk accumulate every step, so persist that
      // full text (falling back for mocks/providers that do not emit chunks).
      let finalText = streamedText.trim() ? streamedText : event.text || "";
      let recoveredTextToolCalls = 0;
      let recoveredUnsupportedToolCalls = 0;

      // Some OpenAI-compatible gateways pass DeepSeek's native DSML envelope
      // through as plain text. Recover both proposal and read tools safely
      // with Zod validation and bounded read-tool continuation.
      if (finalText.includes("<｜DSML｜")) {
        try {
          const recovered = await recoverDsmlFromText({
            rawText: finalText,
            tools: args.tools,
            model: args.model,
            system: args.system,
            messages: args.messages,
            maxOutputTokens: args.maxOutputTokens,
            abortSignal: args.abortSignal,
            locale: args.locale,
            stepIndex: currentStepIndex,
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
                collectCard(rec.callId, rec.output, currentStepIndex);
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
              const nextStep = currentStepIndex + 1;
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
      const hasOutput = actionCards.length > 0 || hasReplyContent("", timelineParts);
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
          const nextStep = currentStepIndex + 1;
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
        event.finishReason === "length" &&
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
          const nextStep = currentStepIndex + 1;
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
        appendTimelineText(appendedNotice, currentStepIndex);
        pendingPostFinishEvents.push({
          type: "text-delta",
          text: appendedNotice,
          stepIndex: currentStepIndex,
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
        fallback = draftNoteFromReply(
          args.userRequest,
          finalText,
          args.currentUnit
        );
        if (fallback) {
          actionCards.push(fallback);
          timelineParts.push(fallback);
        }
      }
      finalTextResolved = finalText;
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

      latestMeta = {
        ...latestMeta,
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
        ttftMs: firstTokenAt ? firstTokenAt - startedAt : undefined,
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
        reasoningText,
        reasoningDurationMs:
          reasoningStartedAt !== null
            ? (reasoningEndedAt ?? Date.now()) - reasoningStartedAt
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
          meta: latestMeta,
        });
        assistantPersisted = true;
      } else {
        // An empty stop (including a reasoning-only reply) must restore the old branch.
        emptyReply = true;
        cleanupFailedUser();
      }
      resolveFinish?.();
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
    const reader = response.body.getReader();
    const guarded = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) controller.enqueue(value);
          }
        } catch (err) {
          try {
            controller.error(err);
          } catch {
            // already closed
          }
        } finally {
          await Promise.race([
            finishPromise,
            new Promise<void>((resolve) => {
              const timer = setTimeout(resolve, 3_000);
              if (typeof timer.unref === "function") timer.unref();
            }),
          ]);
          if (streamErrored && !assistantPersisted) cleanupFailedUser();
          try {
            controller.close();
          } catch {
            // already closed
          }
        }
      },
      cancel() {
        void reader.cancel().catch(() => {});
      },
    });
    return new Response(guarded, {
      status: response.status,
      headers: response.headers,
    });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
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
        if (!text) return;
        if (
          streamSawToolSinceLastText &&
          emittedText.trim().length > 0 &&
          !emittedText.endsWith("\n") &&
          !text.startsWith("\n")
        ) {
          emittedText += "\n\n";
          appendTimelineText("\n\n", currentStepIndex);
          emit({
            type: "text-delta",
            text: "\n\n",
            stepIndex: currentStepIndex,
          });
        }
        streamSawToolSinceLastText = false;
        emittedText += text;
        appendTimelineText(text, currentStepIndex);
        emit({
          type: "text-delta",
          text,
          stepIndex: currentStepIndex,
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
          const part = rawPart as unknown as {
            type: string;
            id?: string;
            text?: string;
            delta?: string;
            toolCallId?: string;
            toolName?: string;
            input?: unknown;
            output?: unknown;
            result?: unknown;
            error?: unknown;
            errorText?: string;
            preliminary?: boolean;
            sourceType?: string;
            url?: string;
            title?: string;
            mediaType?: string;
            file?: { base64?: string; mediaType?: string; uint8Array?: Uint8Array };
          };
          switch (part.type) {
            case "start-step": {
              if (sawAnyStartStep) {
                currentStepIndex += 1;
                emit({ type: "step-start", stepIndex: currentStepIndex });
              }
              sawAnyStartStep = true;
              break;
            }
            case "reasoning-delta": {
              const delta = part.text ?? part.delta ?? "";
              if (delta) {
                appendTimelineReasoning(delta, currentStepIndex);
                emit({
                  type: "reasoning-delta",
                  text: delta,
                  stepIndex: currentStepIndex,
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
                args: toolArgs,
                status: "running",
                stepIndex: currentStepIndex,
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
                args: toolArgs,
                stepIndex: currentStepIndex,
              });
              break;
            }
            case "tool-error":
            case "tool-result": {
              streamSawToolSinceLastText = true;
              const id = String(part.toolCallId || createId("tc"));
              const toolName = String(part.toolName || "tool");
              let existing = toolPartsMap.get(id);
              const durationMs = existing
                ? Date.now() - existing.startedAt
                : undefined;
              let output: unknown;
              if (part.type === "tool-error") {
                const rawError =
                  part.error instanceof Error
                    ? part.error.message
                    : String(part.error || "");
                console.warn(
                  `[PageWise Tool Error] ${toolName}:`,
                  rawError || "unknown error"
                );
                output = {
                  ok: false,
                  error:
                    rawError.slice(0, 300) ||
                    (args.locale === "vi"
                      ? "Không thể thực hiện công cụ."
                      : "The tool call failed."),
                };
              } else {
                output = part.output ?? part.result;
              }
              const summary = summarizeToolOutput(
                toolName,
                output,
                args.locale
              );
              const outputPreview = formatToolOutputPreview(output);
              const isErr = Boolean(
                output &&
                  typeof output === "object" &&
                  "ok" in output &&
                  (output as { ok?: unknown }).ok === false
              );
              if (!existing) {
                const label = getToolLabel(toolName, args.locale);
                const toolArgs =
                  part.input && typeof part.input === "object"
                    ? (part.input as Record<string, unknown>)
                    : undefined;
                const synthetic: ChatToolInvocationPart = {
                  type: "tool-invocation",
                  id,
                  toolName,
                  label,
                  args: toolArgs,
                  summary,
                  outputPreview,
                  status: isErr ? "error" : "done",
                  durationMs,
                  stepIndex: currentStepIndex,
                };
                existing = {
                  part: synthetic,
                  startedAt: Date.now(),
                  rawInput: part.input,
                };
                toolPartsMap.set(id, existing);
                timelineParts.push(synthetic);
                emit({
                  type: "tool-call",
                  id,
                  toolName,
                  label,
                  args: toolArgs,
                  stepIndex: currentStepIndex,
                });
              } else {
                existing.part.status = isErr ? "error" : "done";
                existing.part.summary = summary;
                existing.part.outputPreview = outputPreview;
                existing.part.durationMs = durationMs;
              }
              emit({
                type: "tool-result",
                id,
                toolName,
                summary,
                outputPreview,
                status: isErr ? "error" : "done",
                durationMs,
                stepIndex: currentStepIndex,
              });

              // Extract code execution output if applicable
              const codeExec = tryExtractCodeExecution(
                toolName,
                existing?.rawInput ?? part.input,
                output,
                id
              );
              if (codeExec) {
                codeExec.stepIndex = currentStepIndex;
                codeParts.push(codeExec);
                timelineParts.push(codeExec);
                emit({ type: "code-exec", part: codeExec });
              }

              // Extract special PageWise tool payloads (action-card, viewer-navigate, ui-action)
              if (output && typeof output === "object") {
                const outObj = output as Record<string, unknown>;
                const cardPart =
                  !part.preliminary && collectCard(id, output, currentStepIndex);
                if (cardPart) {
                  emit({ type: "action-card", part: cardPart });
                  emittedCardIds.add(cardPart.id);
                }
                if (
                  outObj.__pwGeneratedFile &&
                  typeof outObj.__pwGeneratedFile === "object"
                ) {
                  const gf = {
                    ...(outObj.__pwGeneratedFile as ChatGeneratedFilePart),
                    stepIndex: currentStepIndex,
                  };
                  timelineParts.push(gf);
                  emit({ type: "generated-file", part: gf });
                }
                if (Array.isArray(outObj.__pwGeneratedFiles)) {
                  for (const item of outObj.__pwGeneratedFiles) {
                    if (!item || typeof item !== "object") continue;
                    const gf = {
                      ...(item as ChatGeneratedFilePart),
                      stepIndex: currentStepIndex,
                    };
                    timelineParts.push(gf);
                    emit({ type: "generated-file", part: gf });
                  }
                }
                if (
                  outObj.__pwSubAgent &&
                  typeof outObj.__pwSubAgent === "object"
                ) {
                  const sub = outObj.__pwSubAgent as {
                    id: string;
                    role: string;
                    status: "running" | "done" | "error";
                    summary?: string;
                  };
                  const subPart = {
                    type: "subagent" as const,
                    id: sub.id,
                    role: sub.role,
                    status: sub.status,
                    summary: sub.summary,
                    stepIndex: currentStepIndex,
                  };
                  const previous = timelineParts.findIndex(
                    (p) => p.type === "subagent" && p.id === sub.id
                  );
                  if (previous < 0) timelineParts.push(subPart);
                  else timelineParts[previous] = subPart;
                  emit({
                    type: "subagent-progress",
                    event: {
                      subagentId: sub.id,
                      role: sub.role,
                      status: sub.status,
                      summary: sub.summary,
                      stepIndex: currentStepIndex,
                    },
                  });
                }
                if (
                  outObj.__pwTaskPlan &&
                  typeof outObj.__pwTaskPlan === "object"
                ) {
                  const tp = {
                    ...(outObj.__pwTaskPlan as ChatTaskPlanPart),
                    stepIndex: currentStepIndex,
                  };
                  const existingPlanIdx = timelineParts.findIndex(
                    (p) => p.type === "task-plan"
                  );
                  if (existingPlanIdx >= 0) {
                    timelineParts[existingPlanIdx] = tp;
                  } else {
                    timelineParts.push(tp);
                  }
                  emit({ type: "task-plan", part: tp });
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
                  emit({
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
                  emit({
                    type: "ui-action",
                    action: outObj.__pwUiAction as WorkspaceUiAction,
                  });
                }
                if (
                  toolName === "fetch_web_url" &&
                  outObj.ok === true &&
                  typeof outObj.url === "string"
                ) {
                  const src: ChatWebSource = {
                    id: createId("src"),
                    url: outObj.url,
                    title:
                      typeof outObj.title === "string"
                        ? outObj.title
                        : outObj.url,
                  };
                  if (!sourcesByUrl.has(src.url)) {
                    sourcesByUrl.set(src.url, src);
                    emittedSourceUrls.add(src.url);
                    emit({ type: "source", source: src });
                  }
                }
                if (
                  toolName === "web_search" &&
                  outObj.ok === true &&
                  Array.isArray(outObj.results)
                ) {
                  if (
                    typeof outObj.query === "string" &&
                    outObj.query.trim()
                  ) {
                    searchQueries.add(outObj.query.trim());
                  }
                  for (const item of outObj.results) {
                    if (!item || typeof item !== "object") continue;
                    const rec = item as Record<string, unknown>;
                    if (typeof rec.url !== "string" || !rec.url) continue;
                    const src: ChatWebSource = {
                      id: createId("src"),
                      url: rec.url,
                      title:
                        typeof rec.title === "string" && rec.title.trim()
                          ? rec.title.trim()
                          : rec.url,
                    };
                    if (!sourcesByUrl.has(src.url)) {
                      sourcesByUrl.set(src.url, src);
                      emittedSourceUrls.add(src.url);
                      emit({ type: "source", source: src });
                    }
                  }
                }
              }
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
              const errMsg =
                part.error instanceof Error
                  ? part.error.message
                  : String(part.error || "Stream error");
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
        await Promise.race([
          finishPromise,
          new Promise<void>((resolve) => {
            const timer = setTimeout(resolve, 25_000);
            if (typeof timer.unref === "function") timer.unref();
          }),
        ]);
        if (streamErrored && !assistantPersisted) cleanupFailedUser();
        if (emptyReply && !streamErrored && !timedOut) {
          emit({ type: "error", message: translations[args.locale].chatEmptyReply });
        }
        if (timedOut) {
          emit({
            type: "error",
            message:
              args.locale === "vi"
                ? "Yêu cầu AI đã quá thời gian chờ. Hãy thử lại hoặc tăng timeout của provider trong Cài đặt."
                : "The AI request timed out. Retry or raise the provider timeout in Settings.",
          });
        }
        // Publish any post-finish recovered DSML tool traces, continuation text,
        // or fallback notices so the live stream matches persisted DB state.
        for (const ev of pendingPostFinishEvents) {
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
            finalTextResolved || streamedText
          );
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

        emit({ type: "usage", meta: latestMeta });
        emit({ type: "done", messageId: args.assistantId, meta: latestMeta });
      } catch (err) {
        await Promise.race([
          finishPromise,
          new Promise<void>((resolve) => {
            const timer = setTimeout(resolve, 1_500);
            if (typeof timer.unref === "function") timer.unref();
          }),
        ]);
        if (!assistantPersisted) cleanupFailedUser();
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
                ? "Yêu cầu AI đã quá thời gian chờ. Hãy thử lại hoặc tăng timeout của provider."
                : "The AI request timed out. Retry or increase the provider timeout.",
          });
        } else if ((err as Error)?.name !== "AbortError") {
          emit({
            type: "error",
            message: err instanceof Error ? err.message : "Stream interrupted",
          });
        }
      } finally {
        try {
          controller.close();
        } catch {
          // already closed
        }
      }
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
