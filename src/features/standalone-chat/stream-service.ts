import { and, asc, eq } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId } from "@/lib/utils";
import { applyModelSystemPrefix } from "@/lib/ai/provider-factory";
import { parseAndValidateImageDataUrl } from "@/lib/ai/vision-utils";
import { ApiError } from "@/shared/api/route-handler";
import {
  ensureChatPluginsRegistered, extractAutoMemoriesFromTurn, repairLegacyMessageParents,
  resolveActiveMessageChain, resolveActivePermissionRules, runChatStream, shapeToolsForModel,
} from "@/features/chat/server";
import { resolveExecutionMode } from "@/core";
import { createRunStreamResponse, registerStandaloneRun, type StandaloneTurnLock } from "./run-manager";
import type { PrepareCompareTurnInput, StandaloneStreamRequestInput } from "./schemas";
import { getSyncedChatDefaults } from "./session-service";
import { DEFAULT_TITLES, prepareSessionHistory } from "./prepareSessionHistory";
import { resolveSessionSettings } from "./resolveSessionSettings";
import { buildSessionMessages } from "./buildSessionMessages";
import { prepareSessionPersistence } from "./prepareSessionPersistence";
import {
  commitStandaloneTurnState,
  computeStandaloneCallConfig,
  loadStandaloneTurnContext,
} from "./stream-serviceHelpers";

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
  parsedInput: StandaloneStreamRequestInput,
  turnLock?: StandaloneTurnLock
): Promise<Response> {
  ensureChatPluginsRegistered();
  const db = getDb();
  const sqlite = getSqlite();
  const defaults = getSyncedChatDefaults();

  const {
    parsed,
    sessionRow,
    projectRow,
    activeAssistantId,
    builtInAssistant,
    customAssistant,
    turn,
    aiTask,
    providerCfg,
    parsedImage,
    routedTier,
    routedReason,
  } = await loadStandaloneTurnContext({
    parsed: parsedInput,
    turnLock,
    db,
    defaults,
  });

  const {
    existingRows, effectiveAttachments, resolvedSessionTitle: initialSessionTitle, emptyAssistantIdsToDelete,
    deactivateSiblingsParentId, pendingUserRow, deactivateAssistantSiblingsParentId,
    assistantParentId, assistantBranchIndex, assistantIsActive, previousActiveUserSiblingId,
  } = prepareSessionHistory({ parsed, db, sessionRow, parsedImage, defaults });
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

  const { model, runAbortController, combinedSignal, maxOutputTokens, callParams } =
    computeStandaloneCallConfig({
      aiTask,
      providerCfg,
      runtimeOpts,
      caps,
      turnLock,
    });

  const hasTools = Object.keys(combinedTools).length > 0;
  if (turnLock?.abortController.signal.aborted) {
    throw new ApiError(409, "Generation was stopped.");
  }

  const assistantId = createId("msg");
  const runId = createId("run");

  // Persist the user message & session title IMMEDIATELY before streaming starts
  // so reloading or switching sessions mid-generation never loses the user's prompt.
  const autoTitle = initialSessionTitle !== sessionRow.title ? initialSessionTitle : null;
  const resolvedSessionTitle = commitStandaloneTurnState({
    sqlite,
    db,
    parsed,
    sessionRow,
    turn,
    emptyAssistantIdsToDelete,
    deactivateSiblingsParentId,
    pendingUserRow,
    resolvedSessionTitle: initialSessionTitle,
  });

  const { persistAssistantMessage, cleanupFailedUser } = prepareSessionPersistence({
    providerCfg, parsed, sqlite, db, deactivateAssistantSiblingsParentId, assistantId,
    assistantParentId, assistantBranchIndex, assistantIsActive, pendingUserRow, autoTitle,
    sessionRow, previousActiveUserSiblingId,
  });
  const shapedStandaloneTools = shapeToolsForModel(
    hasTools ? turn.selectTools(combinedTools) : undefined,
    caps,
    { maxTools: 120, priorityTools }
  );

  const executionMode = resolveExecutionMode(runtimeOpts);
  const activePermissionRules = resolveActivePermissionRules({
    projectId: sessionRow.projectId,
    sessionId: parsed.sessionId,
  });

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
      maxSteps: hasTools || executionMode === "plan" ? Number(aiTask.taskParams.maxSteps) : 1,
      abortSignal: combinedSignal,
      streamFormat: "events",
      assistantId,
      sessionId: parsed.sessionId,
      projectId: sessionRow.projectId,
      documentId: sessionRow.documentId ?? undefined,
      runId,
      surface: "standalone",
      permissionPolicy: {
        executionMode,
        autonomyMode: executionMode === "autonomous" ? "autonomous" : "guided",
        autoApproveSafeWrites: executionMode === "autonomous",
        alwaysAllowTools: runtimeOpts.alwaysAllowTools,
        deniedTools: runtimeOpts.deniedTools,
        disabledDomains: runtimeOpts.disabledDomains,
        permissionRules: activePermissionRules,
      },
      pauseOnDangerousTools: true,
      enableSubAgent: hasTools,
      routedTier,
      routedReason,
      userMessageId: pendingUserRow?.id ?? parsed.existingUserMessageId,
      resolvedSessionTitle,
      initialCitations: [],
      initialWarnings: nativeToolsResult.warnings,
      compactHeaderCitations: encodeURIComponent("[]"),
      locale: parsed.locale,
      minAbortPersistChars: 1,
      finalizeCitations: () => [],
      onPersistAssistant: (payload) => {
        persistAssistantMessage(payload);
        try {
          extractAutoMemoriesFromTurn({
            userText: userRequest,
            sessionId: parsed.sessionId,
            projectId: sessionRow.projectId,
            messageId: pendingUserRow?.id ?? parsed.existingUserMessageId ?? null,
          });
        } catch {
          // Auto-memory extraction is strictly non-fatal
        }
      },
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
