import { and, eq, isNull } from "drizzle-orm";
import { resolveAiTaskRuntime } from "@/features/settings/server";
import { resolveChatAutoRouting } from "./auto-routing";
import { prepareTurn } from "@/features/chat-extensions/server";
import { getDb, schema } from "@/db";
import {
  buildGenerationCallParams,
  getEffectiveMaxTokens,
  getEffectiveTimeoutMs,
  supportsVisionModel,
  type ResolvedProviderConfig,
} from "@/lib/ai/provider-factory";
import { AI_PARAM_LIMITS, type ReasoningEffortOption } from "@/lib/ai/provider-options";
import { combineAbortSignals } from "@/lib/ai/abort";
import { parseAndValidateImageDataUrl } from "@/lib/ai/vision-utils";
import { ApiError } from "@/shared/api/route-handler";
import type { ChatRequestInput } from "./schemas";
import { buildCompactHeaderCitations } from "./service-helpers";
import {
  DEFAULT_SESSION_TITLES,
  type prepareChatHistory,
} from "./prepareChatHistory";
import {
  createChatRunStreamResponse,
  registerChatRun,
  type ChatTurnLock,
} from "./run-manager";
import type { ChatCitation } from "./types";

type DbClient = ReturnType<typeof getDb>;
type PreparedHistory = ReturnType<typeof prepareChatHistory>;
type AiTaskRuntime = ReturnType<typeof resolveAiTaskRuntime>;

export async function resolveChatTurnConfig(
  rawParsed: ChatRequestInput,
  turnLock?: ChatTurnLock
) {
  if (turnLock?.abortController.signal.aborted) {
    throw new ApiError(409, "Generation was stopped before it started.");
  }
  const turn = await prepareTurn({ surface: "reader" }, rawParsed.message);
  const parsed: ChatRequestInput = {
    ...rawParsed,
    message: turn.message,
    providerId: turn.parsed?.providerId || rawParsed.providerId,
  };
  const summary =
    parsed.commandId === "summarize" ||
    /^\/summarize\b/i.test(parsed.message.trim());
  const coach =
    parsed.mode === "socratic" || parsed.studioContext?.activeTab === "coach";
  const autoRoute = resolveChatAutoRouting({
    requestedProviderId: parsed.providerId,
    locale: parsed.locale,
    signals: {
      message: parsed.message,
      hasImage: Boolean(parsed.imageDataUrl || parsed.pageSnapshotDataUrl),
      attachmentCount: parsed.attachments?.length ?? 0,
      refCount: parsed.runtimeOptions?.pinnedContexts?.length ?? 0,
      webSearch: Boolean(parsed.runtimeOptions?.webSearch),
      codeExecution: Boolean(parsed.runtimeOptions?.codeExecution),
    },
  });
  const aiTask = resolveAiTaskRuntime(
    summary ? "summary" : coach ? "studyCoach" : "readerChat",
    {
      documentId: parsed.documentId,
      locale: parsed.locale,
      explicitProviderId: autoRoute.explicitProviderId,
      explicitModel: turn.parsed?.model,
    }
  );
  const providerCfg = aiTask.config;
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

  return {
    parsed,
    turn,
    aiTask,
    providerCfg,
    parsedImage,
    parsedPageSnapshot,
    routedTier: autoRoute.routedTier,
    routedReason: autoRoute.routedReason,
  };
}

export function loadChatDocAndSession(
  db: DbClient,
  documentId: string,
  sessionId: string
) {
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
      privacyMode: schema.documents.privacyMode,
      provenanceJson: schema.documents.provenanceJson,
      createdAt: schema.documents.createdAt,
      lastOpenedAt: schema.documents.lastOpenedAt,
    })
    .from(schema.documents)
    .where(eq(schema.documents.id, documentId))
    .get();
  if (!doc) {
    throw new ApiError(404, "Document not found");
  }

  const sessionRow = db
    .select()
    .from(schema.chatSessions)
    .where(eq(schema.chatSessions.id, sessionId))
    .get();
  if (!sessionRow) {
    throw new ApiError(404, "Chat session not found");
  }
  if (sessionRow.documentId !== doc.id) {
    throw new ApiError(403, "Chat session does not belong to this document");
  }

  return { doc, sessionRow };
}

export function buildChatExecutionConfig(opts: {
  providerCfg: ResolvedProviderConfig;
  aiTask: AiTaskRuntime;
  runtimeOpts: {
    temperature?: number | null;
    reasoningEffort?: ReasoningEffortOption;
    thinkingBudget?: number | null;
    maxTokens?: number | null;
  };
  abortSignal?: AbortSignal;
  turnLock?: ChatTurnLock;
  backgroundRun?: boolean;
}) {
  const { providerCfg, aiTask, runtimeOpts, abortSignal, turnLock, backgroundRun } = opts;
  const callParams = buildGenerationCallParams(providerCfg, {
    temperature:
      runtimeOpts.temperature !== null && runtimeOpts.temperature !== undefined
        ? runtimeOpts.temperature
        : undefined,
    reasoningEffort: runtimeOpts.reasoningEffort,
    thinkingBudget: runtimeOpts.thinkingBudget,
    includeThoughts:
      aiTask.includeThoughts ?? (runtimeOpts.reasoningEffort !== "none"),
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
    turnLock?.abortController ??
    (backgroundRun ? new AbortController() : undefined);
  const chatTimeoutMs =
    aiTask.timeoutMs === 0
      ? 0
      : aiTask.fieldSources.timeoutMs !== "global"
        ? aiTask.timeoutMs
        : getEffectiveTimeoutMs(providerCfg, Math.max(aiTask.timeoutMs, 240_000));
  const effectiveSignal = combineAbortSignals(
    backgroundRun ? runAbortController?.signal : abortSignal,
    chatTimeoutMs
  );

  return { callParams, effectiveMaxTokens, runAbortController, effectiveSignal };
}

function updateSessionAfterUserInsert(opts: {
  db: DbClient;
  sessionId: string;
  mode: string;
  now: number;
  shouldAutoTitle: boolean;
  resolvedSessionTitle: string;
}) {
  const { db, sessionId, mode, now, shouldAutoTitle, resolvedSessionTitle } = opts;
  if (shouldAutoTitle) {
    const current = db
      .select({ title: schema.chatSessions.title })
      .from(schema.chatSessions)
      .where(eq(schema.chatSessions.id, sessionId))
      .get();
    const currentTitle = current?.title?.trim() ?? "";
    // Do not overwrite a rename that happened while the request was being
    // prepared (retrieval / query rewrite can take several seconds).
    if (!currentTitle || DEFAULT_SESSION_TITLES.has(currentTitle)) {
      db.update(schema.chatSessions)
        .set({ title: resolvedSessionTitle, mode, updatedAt: now })
        .where(eq(schema.chatSessions.id, sessionId))
        .run();
      return;
    }
  }
  db.update(schema.chatSessions)
    .set({ mode, updatedAt: now })
    .where(eq(schema.chatSessions.id, sessionId))
    .run();
}

export function commitChatUserTurn(opts: {
  db: DbClient;
  sqlite: { transaction: <T>(fn: () => T) => () => T };
  parsed: ChatRequestInput;
  history: PreparedHistory;
}) {
  const { db, sqlite, parsed, history } = opts;
  const {
    emptyAssistantIdsToDelete,
    now,
    pendingUserRow,
    deactivateSiblingsParentId,
    shouldAutoTitle,
  } = history;
  let resolvedSessionTitle = history.resolvedSessionTitle;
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
    sqlite.transaction(() => {
      for (const emptyId of emptyAssistantIdsToDelete) {
        db.delete(schema.chatMessages)
          .where(eq(schema.chatMessages.id, emptyId))
          .run();
      }
      if (deactivateSiblingsParentId !== undefined) {
        const parentCond =
          deactivateSiblingsParentId === null
            ? isNull(schema.chatMessages.parentMessageId)
            : eq(schema.chatMessages.parentMessageId, deactivateSiblingsParentId);
        db.update(schema.chatMessages)
          .set({ isActiveBranch: 0 })
          .where(and(eq(schema.chatMessages.sessionId, parsed.sessionId), parentCond))
          .run();
      }
      db.insert(schema.chatMessages).values(userRowToInsert).run();
      updateSessionAfterUserInsert({
        db,
        sessionId: parsed.sessionId,
        mode: parsed.mode,
        now,
        shouldAutoTitle,
        resolvedSessionTitle,
      });
    })();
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

  return { insertedUserMsgId, resolvedSessionTitle };
}

export function createCleanupFailedUser(opts: {
  db: DbClient;
  isPersisted: () => boolean;
  parsed: ChatRequestInput;
  insertedUserMsgId: string | null;
  previousActiveSiblingId: string | null | undefined;
  shouldAutoTitle: boolean;
  resolvedSessionTitle: string;
  originalSessionTitle: string;
}): () => void {
  const {
    db,
    isPersisted,
    parsed,
    insertedUserMsgId,
    previousActiveSiblingId,
    shouldAutoTitle,
    resolvedSessionTitle,
    originalSessionTitle,
  } = opts;

  return () => {
    if (isPersisted() || parsed.regenerate || !insertedUserMsgId) return;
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
            .set({ title: originalSessionTitle })
            .where(eq(schema.chatSessions.id, parsed.sessionId))
            .run();
        }
      }
    } catch {
      // ignore cleanup error
    }
  };
}

export function registerAndRespondBackgroundRun(opts: {
  runId: string;
  sessionId: string;
  assistantId: string;
  insertedUserMsgId: string | null;
  providerCfg: ResolvedProviderConfig;
  runAbortController: AbortController;
  sourceResponse: Response;
  turnLock?: ChatTurnLock;
  allUniqueCitations: ChatCitation[];
  resolvedSessionTitle: string;
}): Response {
  const {
    runId,
    sessionId,
    assistantId,
    insertedUserMsgId,
    providerCfg,
    runAbortController,
    sourceResponse,
    turnLock,
    allUniqueCitations,
    resolvedSessionTitle,
  } = opts;
  registerChatRun({
    summary: {
      runId,
      sessionId,
      assistantId,
      userMessageId: insertedUserMsgId ?? undefined,
      providerId: providerCfg.id,
      providerName: providerCfg.name,
      model: providerCfg.model,
    },
    abortController: runAbortController,
    sourceResponse,
    turnLock,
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
