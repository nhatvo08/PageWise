import { getDb } from "@/db";
import { createId } from "@/lib/utils";
import {
  applyModelSystemPrefix,
  createLanguageModelFromConfig,
} from "@/lib/ai/provider-factory";
import { wrapModelForChat } from "@/lib/ai/native-tools";
import { ApiError } from "@/shared/api/route-handler";
import type { ChatRequestInput } from "./schemas";
import { ensureChatPluginsRegistered } from "./register-plugins";
import { buildCompactHeaderCitations } from "./service-helpers";
import { runChatStream } from "./stream-runner";
import { shapeToolsForModel } from "./harness";
import { type ChatTurnLock } from "./run-manager";
import { prepareChatHistory } from "./prepareChatHistory";
import { retrieveChatContext } from "./retrieveChatContext";
import { buildChatTools } from "./buildChatTools";
import { buildChatMessages } from "./buildChatMessages";
import { prepareChatPersistence } from "./prepareChatPersistence";
import {
  buildChatExecutionConfig,
  commitChatUserTurn,
  createCleanupFailedUser,
  loadChatDocAndSession,
  registerAndRespondBackgroundRun,
  resolveChatTurnConfig,
} from "./serviceHelpers";

type TurnResolved = Awaited<ReturnType<typeof resolveChatTurnConfig>>;
type DocAndSession = ReturnType<typeof loadChatDocAndSession>;

async function prepareChatPipeline(opts: {
  db: ReturnType<typeof getDb>;
  doc: DocAndSession["doc"];
  sessionRow: DocAndSession["sessionRow"];
  parsed: ChatRequestInput;
  turn: TurnResolved["turn"];
  providerCfg: TurnResolved["providerCfg"];
  parsedImage: TurnResolved["parsedImage"];
  parsedPageSnapshot: TurnResolved["parsedPageSnapshot"];
  abortSignal?: AbortSignal;
}) {
  const {
    db,
    doc,
    sessionRow,
    parsed,
    turn,
    providerCfg,
    parsedImage,
    parsedPageSnapshot,
    abortSignal,
  } = opts;
  const history = prepareChatHistory({ parsed, db, sessionRow, parsedImage });
  const { existingRows, effectiveAttachments } = history;
  const ctx = await retrieveChatContext({
    existingRows,
    doc,
    parsed,
    providerCfg,
    db,
    sessionRow,
    abortSignal,
  });
  const toolsRes = await buildChatTools({
    existingRows,
    sessionRow,
    parsed,
    doc,
    allUniqueCitations: ctx.allUniqueCitations,
    providerCfg,
    lessonOnly: ctx.lessonOnly,
    turn,
    parsedImage,
    learnerProfileBlock: ctx.learnerProfileBlock,
    masteryBlock: ctx.masteryBlock,
    rollingSummaryBlock: ctx.rollingSummaryBlock,
    tocBlock: ctx.tocBlock,
    contextBlock: ctx.contextBlock,
    selectionBlock: ctx.selectionBlock,
    userNotesBlock: ctx.userNotesBlock,
    task: ctx.task,
  });
  const { boundedHistory } = await buildChatMessages({
    providerCfg,
    existingRows,
    allowAgenticDocTools: toolsRes.allowAgenticDocTools,
    parsed,
    caps: toolsRes.caps,
    effectiveAttachments,
    workspaceFiles: toolsRes.workspaceFiles,
    parsedPageSnapshot,
  });
  const persistence = prepareChatPersistence({
    doc,
    allUniqueCitations: ctx.allUniqueCitations,
    chunkByUnit: ctx.chunkByUnit,
    parsed,
    db,
    deactivateAssistantSiblingsParentId: history.deactivateAssistantSiblingsParentId,
    assistantParentId: history.assistantParentId,
    assistantBranchIndex: history.assistantBranchIndex,
  });
  return {
    history,
    allUniqueCitations: ctx.allUniqueCitations,
    toolsRes,
    boundedHistory,
    persistence,
  };
}

export async function streamChatReply(
  rawParsed: ChatRequestInput,
  abortSignal?: AbortSignal,
  opts?: {
    turnLock?: ChatTurnLock;
    backgroundRun?: boolean;
  }
): Promise<Response> {
  ensureChatPluginsRegistered();
  const { parsed, turn, aiTask, providerCfg, parsedImage, parsedPageSnapshot, routedTier, routedReason } =
    await resolveChatTurnConfig(rawParsed, opts?.turnLock);

  const db = getDb();
  const { doc, sessionRow } = loadChatDocAndSession(
    db,
    parsed.documentId,
    parsed.sessionId
  );
  const { history, allUniqueCitations, toolsRes, boundedHistory, persistence } =
    await prepareChatPipeline({
      db,
      doc,
      sessionRow,
      parsed,
      turn,
      providerCfg,
      parsedImage,
      parsedPageSnapshot,
      abortSignal,
    });
  const { runtimeOpts, combinedTools, priorityTools, extensions, systemPrompt, nativeToolsResult, caps, allowAgenticDocTools } =
    toolsRes;
  const { sqlite, assistantId, finalizeCitations, persistAssistantMessage, isPersisted } =
    persistence;

  const model = wrapModelForChat(createLanguageModelFromConfig(providerCfg), caps);
  const { callParams, effectiveMaxTokens, runAbortController, effectiveSignal } =
    buildChatExecutionConfig({
      providerCfg,
      aiTask,
      runtimeOpts,
      abortSignal,
      turnLock: opts?.turnLock,
      backgroundRun: opts?.backgroundRun,
    });

  // Defer inserting the user message until right before streaming starts
  // (after retrieval, query rewrite, rolling summary, and model setup succeed).
  if (opts?.turnLock?.abortController.signal.aborted) {
    throw new ApiError(409, "Generation was stopped.");
  }

  const { insertedUserMsgId, resolvedSessionTitle } = commitChatUserTurn({
    db,
    sqlite,
    parsed,
    history,
  });
  const cleanupFailedUser = createCleanupFailedUser({
    db,
    isPersisted,
    parsed,
    insertedUserMsgId,
    previousActiveSiblingId: history.previousActiveSiblingId,
    shouldAutoTitle: history.shouldAutoTitle,
    resolvedSessionTitle: history.resolvedSessionTitle,
    originalSessionTitle: sessionRow.title,
  });

  const shapedToolsResult = shapeToolsForModel(
    Object.keys(combinedTools).length > 0 ? turn.selectTools(combinedTools) : undefined,
    caps,
    { maxTools: 120, priorityTools }
  );
  const runId = createId("run");

  try {
    const sourceResponse = runChatStream({
      turn,
      extensions,
      model,
      providerCfg,
      system: applyModelSystemPrefix(systemPrompt, providerCfg),
      messages: boundedHistory,
      userRequest: parsed.message,
      currentUnit: parsed.currentUnit,
      callParams: callParams as Record<string, unknown>,
      maxOutputTokens: effectiveMaxTokens,
      tools: shapedToolsResult.tools,
      maxSteps: Number(aiTask.taskParams.maxSteps),
      abortSignal: effectiveSignal,
      streamFormat: parsed.streamFormat ?? "text",
      assistantId,
      sessionId: parsed.sessionId,
      documentId: doc.id,
      runId,
      surface: "reader",
      minAbortPersistChars: 1,
      permissionPolicy: {
        autonomyMode: runtimeOpts.autonomyMode,
        autoApproveSafeWrites: runtimeOpts.autoApproveSafeWrites,
        alwaysAllowTools: runtimeOpts.alwaysAllowTools,
        deniedTools: runtimeOpts.deniedTools,
        disabledDomains: runtimeOpts.disabledDomains,
      },
      pauseOnDangerousTools: true,
      enableSubAgent: allowAgenticDocTools,
      routedTier,
      routedReason,
      userMessageId: insertedUserMsgId ?? undefined,
      resolvedSessionTitle,
      initialCitations: allUniqueCitations.slice(0, 5),
      retrievedChunks: allUniqueCitations,
      initialWarnings: nativeToolsResult.warnings,
      compactHeaderCitations: buildCompactHeaderCitations(allUniqueCitations),
      locale: parsed.locale,
      finalizeCitations,
      onPersistAssistant: persistAssistantMessage,
      onCleanupFailedUser: cleanupFailedUser,
    });

    if (
      opts?.backgroundRun &&
      runAbortController &&
      (parsed.streamFormat ?? "text") === "events"
    ) {
      return registerAndRespondBackgroundRun({
        runId,
        sessionId: parsed.sessionId,
        assistantId,
        insertedUserMsgId,
        providerCfg,
        runAbortController,
        sourceResponse,
        turnLock: opts.turnLock,
        allUniqueCitations,
        resolvedSessionTitle,
      });
    }

    return sourceResponse;
  } catch (err) {
    cleanupFailedUser();
    throw err;
  }
}
