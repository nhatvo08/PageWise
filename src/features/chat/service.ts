import { resolveAiTaskRuntime } from "@/features/settings/server";
import { prepareTurn } from "@/features/chat-extensions/server";
import { and, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import {
  applyModelSystemPrefix, buildGenerationCallParams, createLanguageModelFromConfig,
  getEffectiveMaxTokens, getEffectiveTimeoutMs, supportsVisionModel,
} from "@/lib/ai/provider-factory";
import { AI_PARAM_LIMITS } from "@/lib/ai/provider-options";
import { wrapModelForChat } from "@/lib/ai/native-tools";
import { combineAbortSignals } from "@/lib/ai/abort";
import { parseAndValidateImageDataUrl } from "@/lib/ai/vision-utils";
import { ApiError } from "@/shared/api/route-handler";
import type { ChatRequestInput } from "./schemas";
import { ensureChatPluginsRegistered } from "./register-plugins";
import { buildCompactHeaderCitations } from "./service-helpers";
import { runChatStream } from "./stream-runner";
import { shapeToolsForModel } from "./harness";
import { createChatRunStreamResponse, registerChatRun, type ChatTurnLock } from "./run-manager";
import { prepareChatHistory, DEFAULT_SESSION_TITLES } from "./prepareChatHistory";
import { retrieveChatContext } from "./retrieveChatContext";
import { buildChatTools } from "./buildChatTools";
import { buildChatMessages } from "./buildChatMessages";
import { prepareChatPersistence } from "./prepareChatPersistence";

export async function streamChatReply(
  parsed: ChatRequestInput,
  abortSignal?: AbortSignal,
  opts?: {
    turnLock?: ChatTurnLock;
    backgroundRun?: boolean;
  }
): Promise<Response> {
  ensureChatPluginsRegistered();
  if (opts?.turnLock?.abortController.signal.aborted) {
    throw new ApiError(409, "Generation was stopped before it started.");
  }
  const turn = await prepareTurn({ surface: "reader" }, parsed.message);
  parsed = { ...parsed, message: turn.message, providerId: turn.parsed?.providerId || parsed.providerId };
  const summary = parsed.commandId === "summarize" || /^\/summarize\b/i.test(parsed.message.trim());
  const coach = parsed.mode === "socratic" || parsed.studioContext?.activeTab === "coach";
  const aiTask = resolveAiTaskRuntime(summary ? "summary" : coach ? "studyCoach" : "readerChat", {
    documentId: parsed.documentId, locale: parsed.locale,
    explicitProviderId: parsed.providerId, explicitModel: turn.parsed?.model,
  });
  const providerCfg=aiTask.config;
  if (!providerCfg) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm API Key hoặc Custom Base URL."
        : "No AI Provider configured. Please add one in Settings."
    );
  }

  const parsedImage = parsed.imageDataUrl
    ? parseAndValidateImageDataUrl(parsed.imageDataUrl, parsed.locale)
    : null;

  const parsedPageSnapshot = parsed.pageSnapshotDataUrl
    ? parseAndValidateImageDataUrl(parsed.pageSnapshotDataUrl, parsed.locale)
    : null;

  if (
    (parsedImage || parsedPageSnapshot) &&
    !supportsVisionModel(providerCfg.providerType, providerCfg.model, providerCfg)
  ) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? `Model hiện tại (${providerCfg.name}: ${providerCfg.model}) chưa hỗ trợ nhận ảnh trong Chat. Hãy chuyển sang model hỗ trợ Vision (Gemini 2.5, GPT-4o, Claude 3.5/4).`
        : `Current model (${providerCfg.name}: ${providerCfg.model}) does not support image inputs. Please switch to a Vision-capable model (Gemini 2.5, GPT-4o, Claude 3.5/4).`
    );
  }

  const db = getDb();
  const doc = db
    .select({
      id: schema.documents.id,
      title: schema.documents.title,
      author: schema.documents.author,
      fileType: schema.documents.fileType,
      fileName: schema.documents.fileName,
      filePath: schema.documents.filePath,
      fileSize: schema.documents.fileSize,
      sourceUrl: schema.documents.sourceUrl,
      totalUnits: schema.documents.totalUnits,
      currentUnit: schema.documents.currentUnit,
      readingProgress: schema.documents.readingProgress,
      completedUnitsJson: schema.documents.completedUnitsJson,
      learningMode: schema.documents.learningMode,
      tocJson: schema.documents.tocJson,
      mediaMetaJson: schema.documents.mediaMetaJson,
      tagsJson: schema.documents.tagsJson,
      folder: schema.documents.folder,
      ocrStatus: schema.documents.ocrStatus,
      scannedPagesJson: schema.documents.scannedPagesJson,
      createdAt: schema.documents.createdAt,
      lastOpenedAt: schema.documents.lastOpenedAt,
    })
    .from(schema.documents)
    .where(eq(schema.documents.id, parsed.documentId))
    .get();
  if (!doc) {
    throw new ApiError(404, "Document not found");
  }

  const sessionRow = db
    .select()
    .from(schema.chatSessions)
    .where(eq(schema.chatSessions.id, parsed.sessionId))
    .get();
  if (!sessionRow) {
    throw new ApiError(404, "Chat session not found");
  }
  if (sessionRow.documentId !== doc.id) {
    throw new ApiError(403, "Chat session does not belong to this document");
  }

  const {
    existingRows, effectiveAttachments, deactivateAssistantSiblingsParentId,
    assistantParentId, assistantBranchIndex, emptyAssistantIdsToDelete, now, pendingUserRow,
    deactivateSiblingsParentId, shouldAutoTitle, resolvedSessionTitle: initialSessionTitle,
    previousActiveSiblingId,
  } = prepareChatHistory({ parsed, db, sessionRow, parsedImage });
  let resolvedSessionTitle = initialSessionTitle;
  const {
    allUniqueCitations, lessonOnly, learnerProfileBlock, masteryBlock, rollingSummaryBlock,
    tocBlock, contextBlock, selectionBlock, userNotesBlock, task, chunkByUnit,
  } = await retrieveChatContext({ existingRows, doc, parsed, providerCfg, db, sessionRow, abortSignal });
  const {
    allowAgenticDocTools, caps, workspaceFiles, runtimeOpts, combinedTools, priorityTools,
    extensions, systemPrompt, nativeToolsResult,
  } = await buildChatTools({
    existingRows,
    sessionRow, parsed, doc, allUniqueCitations, providerCfg, lessonOnly, turn, parsedImage,
    learnerProfileBlock, masteryBlock, rollingSummaryBlock, tocBlock, contextBlock,
    selectionBlock, userNotesBlock, task,
  });
  const { boundedHistory } = await buildChatMessages({
    providerCfg, existingRows, allowAgenticDocTools, parsed, caps, effectiveAttachments,
    workspaceFiles, parsedPageSnapshot,
  });
  const {
    sqlite, assistantId, finalizeCitations, persistAssistantMessage, isPersisted,
  } = prepareChatPersistence({
    doc, allUniqueCitations, chunkByUnit, parsed, db, deactivateAssistantSiblingsParentId,
    assistantParentId, assistantBranchIndex,
  });
  const baseModel = createLanguageModelFromConfig(providerCfg);
  const model = wrapModelForChat(baseModel, caps);
  const callParams = buildGenerationCallParams(providerCfg, {
    temperature:
      runtimeOpts.temperature !== null && runtimeOpts.temperature !== undefined
        ? runtimeOpts.temperature
        : undefined,
    reasoningEffort: runtimeOpts.reasoningEffort,
    thinkingBudget: runtimeOpts.thinkingBudget,
    includeThoughts: aiTask.includeThoughts??(runtimeOpts.reasoningEffort !== "none"),
  });
  const effectiveMaxTokens =
    runtimeOpts.maxTokens &&
    runtimeOpts.maxTokens >= AI_PARAM_LIMITS.MIN_MAX_TOKENS
      ? Math.max(
          AI_PARAM_LIMITS.MIN_MAX_TOKENS,
          Math.min(AI_PARAM_LIMITS.MAX_MAX_TOKENS, runtimeOpts.maxTokens)
        )
      : getEffectiveMaxTokens(providerCfg, providerCfg.maxTokens);

  const runAbortController =
    opts?.turnLock?.abortController ??
    (opts?.backgroundRun ? new AbortController() : undefined);
  const chatTimeoutMs =
    aiTask.timeoutMs === 0
      ? 0
      : aiTask.fieldSources.timeoutMs !== "global"
        ? aiTask.timeoutMs
        : getEffectiveTimeoutMs(providerCfg, Math.max(aiTask.timeoutMs, 240_000));
  const effectiveSignal = combineAbortSignals(
    opts?.backgroundRun ? runAbortController?.signal : abortSignal,
    chatTimeoutMs
  );

  // Defer inserting the user message until right before streaming starts
  // (after retrieval, query rewrite, rolling summary, and model setup succeed).
  if (opts?.turnLock?.abortController.signal.aborted) {
    throw new ApiError(409, "Generation was stopped.");
  }
  let insertedUserMsgId: string | null = null;
  if (parsed.regenerate) {
    sqlite.transaction(() => {
      for (const emptyId of emptyAssistantIdsToDelete) {
        db.delete(schema.chatMessages)
          .where(eq(schema.chatMessages.id, emptyId))
          .run();
      }
      db.update(schema.chatSessions)
        .set({ mode: parsed.mode, updatedAt: now })
        .where(eq(schema.chatSessions.id, parsed.sessionId))
        .run();
    })();
  } else if (pendingUserRow) {
    const userRowToInsert = pendingUserRow;
    const commitUserTx = sqlite.transaction(() => {
      for (const emptyId of emptyAssistantIdsToDelete) {
        db.delete(schema.chatMessages)
          .where(eq(schema.chatMessages.id, emptyId))
          .run();
      }
      if (deactivateSiblingsParentId !== undefined) {
        if (deactivateSiblingsParentId === null) {
          db.update(schema.chatMessages)
            .set({ isActiveBranch: 0 })
            .where(
              and(
                eq(schema.chatMessages.sessionId, parsed.sessionId),
                isNull(schema.chatMessages.parentMessageId)
              )
            )
            .run();
        } else {
          db.update(schema.chatMessages)
            .set({ isActiveBranch: 0 })
            .where(
              and(
                eq(schema.chatMessages.sessionId, parsed.sessionId),
                eq(schema.chatMessages.parentMessageId, deactivateSiblingsParentId)
              )
            )
            .run();
        }
      }
      db.insert(schema.chatMessages).values(userRowToInsert).run();
      if (shouldAutoTitle) {
        const current = db
          .select({ title: schema.chatSessions.title })
          .from(schema.chatSessions)
          .where(eq(schema.chatSessions.id, parsed.sessionId))
          .get();
        const currentTitle = current?.title?.trim() ?? "";
        // Do not overwrite a rename that happened while the request was being
        // prepared (retrieval / query rewrite can take several seconds).
        if (!currentTitle || DEFAULT_SESSION_TITLES.has(currentTitle)) {
          db.update(schema.chatSessions)
            .set({
              title: resolvedSessionTitle,
              mode: parsed.mode,
              updatedAt: now,
            })
            .where(eq(schema.chatSessions.id, parsed.sessionId))
            .run();
        } else {
          db.update(schema.chatSessions)
            .set({ mode: parsed.mode, updatedAt: now })
            .where(eq(schema.chatSessions.id, parsed.sessionId))
            .run();
        }
      } else {
        db.update(schema.chatSessions)
          .set({ mode: parsed.mode, updatedAt: now })
          .where(eq(schema.chatSessions.id, parsed.sessionId))
          .run();
      }
    });
    commitUserTx();
    insertedUserMsgId = userRowToInsert.id;
  }

  // The title may have been renamed while this request was preparing. Send the
  // authoritative current title so an older response cannot revert the UI.
  const latestTitle = db
    .select({ title: schema.chatSessions.title })
    .from(schema.chatSessions)
    .where(eq(schema.chatSessions.id, parsed.sessionId))
    .get()?.title;
  if (latestTitle) resolvedSessionTitle = latestTitle;

  const cleanupFailedUser = () => {
    if (!isPersisted() && !parsed.regenerate && insertedUserMsgId) {
      try {
        db.delete(schema.chatMessages)
          .where(eq(schema.chatMessages.id, insertedUserMsgId))
          .run();
        if (previousActiveSiblingId) {
          db.update(schema.chatMessages)
            .set({ isActiveBranch: 1 })
            .where(eq(schema.chatMessages.id, previousActiveSiblingId))
            .run();
        }
        if (shouldAutoTitle) {
          const current = db
            .select({ title: schema.chatSessions.title })
            .from(schema.chatSessions)
            .where(eq(schema.chatSessions.id, parsed.sessionId))
            .get();
          // Never overwrite a concurrent user rename made while this turn failed.
          if (current?.title === resolvedSessionTitle) {
            db.update(schema.chatSessions)
              .set({ title: sessionRow.title })
              .where(eq(schema.chatSessions.id, parsed.sessionId))
              .run();
          }
        }
      } catch {
        // ignore cleanup error
      }
    }
  };

  const shapedToolsResult = shapeToolsForModel(
    Object.keys(combinedTools).length > 0 ? turn.selectTools(combinedTools) : undefined,
    caps,
    { priorityTools }
  );
  const runId = createId("run");

  try {
    const sourceResponse = runChatStream({
      turn, extensions,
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
      runId,
      surface: "reader",
      minAbortPersistChars: 1,
      permissionPolicy: {
        autoApproveSafeWrites: runtimeOpts.autoApproveSafeWrites,
        alwaysAllowTools: runtimeOpts.alwaysAllowTools,
        deniedTools: runtimeOpts.deniedTools,
      },
      pauseOnDangerousTools: true,
      enableSubAgent: allowAgenticDocTools,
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
      registerChatRun({
        summary: {
          runId,
          sessionId: parsed.sessionId,
          assistantId,
          userMessageId: insertedUserMsgId ?? undefined,
          providerId: providerCfg.id,
          providerName: providerCfg.name,
          model: providerCfg.model,
        },
        abortController: runAbortController,
        sourceResponse,
        turnLock: opts.turnLock,
      });
      const extraHeaders: Record<string, string> = {
        "X-Pagewise-Citations": buildCompactHeaderCitations(allUniqueCitations),
      };
      if (resolvedSessionTitle) {
        extraHeaders["X-Pagewise-Session-Title"] = encodeURIComponent(
          resolvedSessionTitle.slice(0, 120)
        );
      }
      return createChatRunStreamResponse(runId, extraHeaders);
    }

    return sourceResponse;
  } catch (err) {
    cleanupFailedUser();
    throw err;
  }
}
