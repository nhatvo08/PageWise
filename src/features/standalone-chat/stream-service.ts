import { resolveAiTaskRuntime } from "@/features/settings/server";
import { prepareTurn } from "@/features/chat-extensions/server";
import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId } from "@/lib/utils";
import {
  applyModelSystemPrefix, buildGenerationCallParams, createLanguageModelFromConfig,
  getEffectiveMaxTokens, getEffectiveTimeoutMs, supportsVisionModel,
} from "@/lib/ai/provider-factory";
import { wrapModelForChat } from "@/lib/ai/native-tools";
import { combineAbortSignals } from "@/lib/ai/abort";
import { parseAndValidateImageDataUrl } from "@/lib/ai/vision-utils";
import { ApiError } from "@/shared/api/route-handler";
import {
  ensureChatPluginsRegistered, repairLegacyMessageParents, resolveActiveMessageChain,
  runChatStream, shapeToolsForModel,
} from "@/features/chat/server";
import { createRunStreamResponse, registerStandaloneRun, type StandaloneTurnLock } from "./run-manager";
import type { PrepareCompareTurnInput, StandaloneStreamRequestInput } from "./schemas";
import { resolveBuiltInAssistant } from "./presets";
import { getSyncedChatDefaults } from "./session-service";
import { DEFAULT_TITLES, prepareSessionHistory } from "./prepareSessionHistory";
import { resolveSessionSettings } from "./resolveSessionSettings";
import { buildSessionMessages } from "./buildSessionMessages";
import { prepareSessionPersistence } from "./prepareSessionPersistence";

/**
 * Removes a compare-mode user turn that never produced an assistant reply.
 * Called when the shared turn lock is disposed (client closed before starting
 * either slot, or both slots failed before persisting).
 */
export function cleanupPreparedCompareUserMessage(
  sessionId: string,
  userMessageId: string
): void {
  const db = getDb();
  const user = db
    .select({ id: schema.chatMessages.id })
    .from(schema.chatMessages)
    .where(
      and(
        eq(schema.chatMessages.sessionId, sessionId),
        eq(schema.chatMessages.id, userMessageId),
        eq(schema.chatMessages.role, "user")
      )
    )
    .get();
  if (!user) return;
  const child = db
    .select({ id: schema.chatMessages.id })
    .from(schema.chatMessages)
    .where(
      and(
        eq(schema.chatMessages.sessionId, sessionId),
        eq(schema.chatMessages.parentMessageId, userMessageId)
      )
    )
    .get();
  if (child) return;
  db.delete(schema.chatMessages)
    .where(eq(schema.chatMessages.id, userMessageId))
    .run();
}

export function prepareCompareTurn(input: PrepareCompareTurnInput): {
  userMessageId: string;
  compareGroupId: string;
  sessionTitle: string;
} {
  const db = getDb();
  const sessionRow = db
    .select()
    .from(schema.chatSessions)
    .where(eq(schema.chatSessions.id, input.sessionId))
    .get();
  if (!sessionRow) {
    throw new ApiError(404, "Chat session not found");
  }
  repairLegacyMessageParents(sessionRow.id);

  const parsedImage = input.imageDataUrl
    ? parseAndValidateImageDataUrl(input.imageDataUrl, input.locale)
    : null;

  const allRows = db
    .select()
    .from(schema.chatMessages)
    .where(eq(schema.chatMessages.sessionId, input.sessionId))
    .orderBy(asc(schema.chatMessages.createdAt))
    .all();
  const activeChain = resolveActiveMessageChain(allRows);
  const parentId =
    activeChain.length > 0 ? activeChain[activeChain.length - 1].id : null;

  const now = Date.now();
  const userMessageId = createId("msg");
  const compareGroupId = createId("cmp");

  db.insert(schema.chatMessages)
    .values({
      id: userMessageId,
      sessionId: input.sessionId,
      role: "user",
      content: input.message,
      contextSnippet: null,
      imageDataUrl: parsedImage ? input.imageDataUrl || null : null,
      citationsJson: "[]",
      partsJson: "[]",
      metaJson: JSON.stringify({ compareGroupId }),
      attachmentsJson: JSON.stringify(input.attachments ?? []),
      parentMessageId: parentId,
      branchIndex: 0,
      isActiveBranch: 1,
      createdAt: now,
    })
    .run();

  let sessionTitle = sessionRow.title;
  const shouldAutoTitle =
    getSyncedChatDefaults().chatAutoTitle &&
    activeChain.length === 0 &&
    (!sessionRow.title.trim() || DEFAULT_TITLES.has(sessionRow.title.trim()));
  if (shouldAutoTitle) {
    sessionTitle = input.message.replace(/\s+/g, " ").trim().slice(0, 60);
    db.update(schema.chatSessions)
      .set({ title: sessionTitle, updatedAt: now })
      .where(eq(schema.chatSessions.id, input.sessionId))
      .run();
  } else {
    db.update(schema.chatSessions)
      .set({ updatedAt: now })
      .where(eq(schema.chatSessions.id, input.sessionId))
      .run();
  }

  return { userMessageId, compareGroupId, sessionTitle };
}

export async function streamStandaloneChatReply(
  parsed: StandaloneStreamRequestInput,
  turnLock?: StandaloneTurnLock
): Promise<Response> {
  ensureChatPluginsRegistered();
  const db = getDb();
  const sqlite = getSqlite();
  const defaults = getSyncedChatDefaults();

  const sessionRow = db
    .select()
    .from(schema.chatSessions)
    .where(eq(schema.chatSessions.id, parsed.sessionId))
    .get();
  if (!sessionRow) {
    throw new ApiError(404, "Chat session not found");
  }
  if (turnLock?.abortController.signal.aborted) {
    throw new ApiError(409, "Generation was stopped before it started.");
  }

  const projectRow = sessionRow.projectId
    ? db
        .select()
        .from(schema.chatProjects)
        .where(eq(schema.chatProjects.id, sessionRow.projectId))
        .get()
    : null;

  const activeAssistantId =
    sessionRow.assistantId || defaults.chatDefaultAssistantId;
  const builtInAssistant = resolveBuiltInAssistant(
    activeAssistantId,
    parsed.locale
  );
  const customAssistant =
    !builtInAssistant && activeAssistantId
      ? db
          .select()
          .from(schema.chatAssistants)
          .where(eq(schema.chatAssistants.id, activeAssistantId))
          .get()
      : null;

  const turn = await prepareTurn({ surface: "standalone", projectId: sessionRow.projectId, assistantId: activeAssistantId }, parsed.message);
  parsed = { ...parsed, message: turn.message, providerId: turn.parsed?.providerId || parsed.providerId };
  const requestedProviderId =
    parsed.providerId ||
    sessionRow.providerId ||
    projectRow?.defaultProviderId ||
    customAssistant?.defaultProviderId ||
    defaults.chatDefaultProviderId ||
    undefined;

  const aiTask = resolveAiTaskRuntime("standaloneChat", { locale: parsed.locale, explicitProviderId: requestedProviderId, explicitModel: turn.parsed?.model });
  const providerCfg = aiTask.config;
  if (!providerCfg) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Chưa cấu hình AI Provider. Vui lòng thêm API Key trong Cài đặt AI."
        : "No AI Provider configured. Please add one in AI Settings."
    );
  }

  const parsedImage = parsed.imageDataUrl
    ? parseAndValidateImageDataUrl(parsed.imageDataUrl, parsed.locale)
    : null;

  if (
    parsedImage &&
    !supportsVisionModel(providerCfg.providerType, providerCfg.model, providerCfg)
  ) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? `Model hiện tại (${providerCfg.name}: ${providerCfg.model}) chưa hỗ trợ nhận ảnh. Hãy chuyển sang model Vision.`
        : `Current model (${providerCfg.name}: ${providerCfg.model}) does not support image inputs.`
    );
  }

  const {
    existingRows, effectiveAttachments, resolvedSessionTitle: initialSessionTitle, emptyAssistantIdsToDelete,
    deactivateSiblingsParentId, pendingUserRow, deactivateAssistantSiblingsParentId,
    assistantParentId, assistantBranchIndex, assistantIsActive, previousActiveUserSiblingId,
  } = prepareSessionHistory({ parsed, db, sessionRow, parsedImage, defaults });
  let resolvedSessionTitle = initialSessionTitle;
  const {
    combinedTools, caps, workspaceFiles, runtimeOpts, priorityTools, extensions, systemPrompt,
    userRequest, nativeToolsResult,
  } = await resolveSessionSettings({
    existingRows, parsed, sessionRow, providerCfg, turnLock, db, projectRow, turn,
    parsedImage, activeAssistantId, defaults, builtInAssistant, customAssistant,
  });
  const { normalizedHistory } = await buildSessionMessages({
    providerCfg, existingRows, combinedTools, parsed, caps, effectiveAttachments,
    workspaceFiles,
  });
  // parameters) before committing the user message to the conversation tree.
  const baseModel = createLanguageModelFromConfig(providerCfg);
  const model = wrapModelForChat(baseModel, caps);
  const timeoutMs =
    aiTask.timeoutMs === 0
      ? 0
      : aiTask.fieldSources.timeoutMs !== "global"
        ? aiTask.timeoutMs
        : getEffectiveTimeoutMs(providerCfg, Math.max(aiTask.timeoutMs, 300_000));
  // Detached AbortController: client disconnect / page reload will NOT abort the LLM stream.
  // Only explicit stopStandaloneSessionRuns() or timeout aborts it.
  const runAbortController =
    turnLock?.abortController ?? new AbortController();
  const combinedSignal = combineAbortSignals(
    runAbortController.signal,
    timeoutMs
  );

  const requestedMaxTokens =
    runtimeOpts.maxTokens && runtimeOpts.maxTokens > 0
      ? runtimeOpts.maxTokens
      : Math.max(providerCfg.maxTokens, 4096);
  const maxOutputTokens = getEffectiveMaxTokens(providerCfg, requestedMaxTokens);

  const callParams = buildGenerationCallParams(providerCfg, {
    temperature:
      runtimeOpts.temperature !== null && runtimeOpts.temperature !== undefined
        ? runtimeOpts.temperature
        : undefined,
    reasoningEffort: runtimeOpts.reasoningEffort,
    thinkingBudget: runtimeOpts.thinkingBudget,
    includeThoughts:
      aiTask.includeThoughts??(caps.supportsReasoning && runtimeOpts.reasoningEffort !== "none"),
  });

  const hasTools = Object.keys(combinedTools).length > 0;

  if (turnLock?.abortController.signal.aborted) {
    throw new ApiError(409, "Generation was stopped.");
  }

  const assistantId = createId("msg");
  const runId = createId("run");

  // Persist the user message & session title IMMEDIATELY before streaming starts
  // so reloading or switching sessions mid-generation never loses the user's prompt.
  const autoTitle = resolvedSessionTitle !== sessionRow.title ? resolvedSessionTitle : null;
  const prepareTurnTx = sqlite.transaction(() => {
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
    if (pendingUserRow) {
      db.insert(schema.chatMessages).values(pendingUserRow).run();
    }
    const initialSessionPatch: Partial<typeof schema.chatSessions.$inferInsert> = {
      updatedAt: Date.now(),
    };
    if (resolvedSessionTitle && resolvedSessionTitle !== sessionRow.title) {
      const current = db
        .select({ title: schema.chatSessions.title })
        .from(schema.chatSessions)
        .where(eq(schema.chatSessions.id, parsed.sessionId))
        .get();
      if (current?.title === sessionRow.title) {
        initialSessionPatch.title = resolvedSessionTitle;
      }
    }
    if (!parsed.compareGroupId && parsed.providerId && !turn.parsed?.providerId) {
      initialSessionPatch.providerId = parsed.providerId;
    }
    db.update(schema.chatSessions)
      .set(initialSessionPatch)
      .where(eq(schema.chatSessions.id, parsed.sessionId))
      .run();
  });
  prepareTurnTx();

  // Never send a stale title back to the client after a concurrent rename.
  const latestTitle = db
    .select({ title: schema.chatSessions.title })
    .from(schema.chatSessions)
    .where(eq(schema.chatSessions.id, parsed.sessionId))
    .get()?.title;
  if (latestTitle) resolvedSessionTitle = latestTitle;

  const { persistAssistantMessage, cleanupFailedUser } = prepareSessionPersistence({
    providerCfg, parsed, sqlite, db, deactivateAssistantSiblingsParentId, assistantId,
    assistantParentId, assistantBranchIndex, assistantIsActive, pendingUserRow, autoTitle,
    sessionRow, previousActiveUserSiblingId,
  });
  const shapedStandaloneTools = shapeToolsForModel(
    hasTools ? turn.selectTools(combinedTools) : undefined,
    caps,
    { priorityTools }
  );

  let sourceResponse: Response;
  try {
    sourceResponse = runChatStream({
      turn, extensions,
      model,
      providerCfg,
      system: applyModelSystemPrefix(systemPrompt, providerCfg),
      messages: normalizedHistory,
      userRequest,
      callParams,
      maxOutputTokens,
      tools: shapedStandaloneTools.tools,
      // Long notes are read in chunks (16k chars each). A note-writing turn may
      // need search + many reads + propose, so reserve enough tool steps for the
      // whole read-before-write workflow.
      maxSteps: hasTools ? Number(aiTask.taskParams.maxSteps) : 1,
      abortSignal: combinedSignal,
      streamFormat: "events",
      assistantId,
      sessionId: parsed.sessionId,
      runId,
      surface: "standalone",
      permissionPolicy: {
        autoApproveSafeWrites: runtimeOpts.autoApproveSafeWrites,
        alwaysAllowTools: runtimeOpts.alwaysAllowTools,
        deniedTools: runtimeOpts.deniedTools,
      },
      pauseOnDangerousTools: true,
      enableSubAgent: hasTools,
      userMessageId: pendingUserRow?.id ?? parsed.existingUserMessageId,
      resolvedSessionTitle,
      initialCitations: [],
      initialWarnings: nativeToolsResult.warnings,
      compactHeaderCitations: encodeURIComponent("[]"),
      locale: parsed.locale,
      minAbortPersistChars: 1,
      finalizeCitations: () => [],
      onPersistAssistant: persistAssistantMessage,
      onCleanupFailedUser: cleanupFailedUser,
    });
  } catch (err) {
    // streamText can throw synchronously on invalid options. Undo this turn's
    // user branch so a 500 response never leaves a ghost prompt behind.
    cleanupFailedUser();
    throw err;
  }

  registerStandaloneRun({
    summary: {
      runId,
      sessionId: parsed.sessionId,
      assistantId,
      userMessageId: pendingUserRow?.id ?? parsed.existingUserMessageId,
      compareGroupId: parsed.compareGroupId,
      compareSlot: parsed.compareSlot,
      providerId: providerCfg.id,
      providerName: providerCfg.name,
      model: providerCfg.model,
    },
    abortController: runAbortController,
    sourceResponse,
    turnLock,
  });

  const extraHeaders: Record<string, string> = {};
  if (resolvedSessionTitle) {
    extraHeaders["X-Pagewise-Session-Title"] = encodeURIComponent(
      resolvedSessionTitle.slice(0, 120)
    );
  }
  return createRunStreamResponse(runId, extraHeaders);
}
