import { and, asc, eq } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId } from "@/lib/utils";
import { applyModelSystemPrefix } from "@/lib/ai/provider-factory";
import { parseAndValidateImageDataUrl } from "@/lib/ai/vision-utils";
import { ApiError } from "@/shared/api/route-handler";
import {
  encodeChatTitle, ensureChatPluginsRegistered, extractAutoMemoriesFromTurn, repairLegacyMessageParents,
  truncateChatTitle,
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
  userMessageId: string,
  autoTitle?: { original: string; generated: string }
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
  getSqlite().transaction(() => {
    db.delete(schema.chatMessages).where(eq(schema.chatMessages.id, userMessageId)).run();
    if (autoTitle) {
      db.update(schema.chatSessions).set({ title: autoTitle.original })
        .where(and(eq(schema.chatSessions.id, sessionId), eq(schema.chatSessions.title, autoTitle.generated))).run();
    }
  })();
}

export function prepareCompareTurn(input: PrepareCompareTurnInput, lock?: StandaloneTurnLock): {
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
    sessionTitle = truncateChatTitle(input.message.replace(/\s+/g, " ").trim());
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

  if (lock) {
    const autoTitle = shouldAutoTitle ? { original: sessionRow.title, generated: sessionTitle } : undefined;
    lock.onDispose = () => cleanupPreparedCompareUserMessage(input.sessionId, userMessageId, autoTitle);
  }
  return { userMessageId, compareGroupId, sessionTitle };
}

function buildStandalonePermissionPolicy(
  runtimeOpts: Awaited<ReturnType<typeof resolveSessionSettings>>["runtimeOpts"],
  sessionRow: typeof schema.chatSessions.$inferSelect,
  sessionId: string
) {
  const executionMode = resolveExecutionMode(runtimeOpts);
  const activePermissionRules = resolveActivePermissionRules({
    projectId: sessionRow.projectId,
    sessionId,
  });
  return {
    executionMode,
    permissionPolicy: {
      executionMode,
      autonomyMode: (executionMode === "autonomous" ? "autonomous" : "guided") as "autonomous" | "guided",
      autoApproveSafeWrites: executionMode === "autonomous",
      alwaysAllowTools: runtimeOpts.alwaysAllowTools,
      deniedTools: runtimeOpts.deniedTools,
      disabledDomains: runtimeOpts.disabledDomains,
      permissionRules: activePermissionRules,
    },
  };
}

function finalizeStandaloneStreamResponse(args: {
  runId: string;
  sessionId: string;
  assistantId: string;
  userMessageId?: string;
  compareGroupId?: string;
  compareSlot?: "A" | "B";
  providerCfg: { id: string; name: string; model: string };
  abortController: AbortController;
  sourceResponse: Response;
  turnLock?: StandaloneTurnLock;
  resolvedSessionTitle: string;
}): Response {
  registerStandaloneRun({
    summary: {
      runId: args.runId,
      sessionId: args.sessionId,
      assistantId: args.assistantId,
      userMessageId: args.userMessageId,
      compareGroupId: args.compareGroupId,
      compareSlot: args.compareSlot,
      providerId: args.providerCfg.id,
      providerName: args.providerCfg.name,
      model: args.providerCfg.model,
    },
    abortController: args.abortController,
    sourceResponse: args.sourceResponse,
    turnLock: args.turnLock,
  });

  const extraHeaders: Record<string, string> = {};
  if (args.resolvedSessionTitle) {
    extraHeaders["X-Pagewise-Session-Title"] = encodeChatTitle(args.resolvedSessionTitle);
  }
  return createRunStreamResponse(args.runId, extraHeaders);
}

export async function streamStandaloneChatReply(
  parsedInput: StandaloneStreamRequestInput,
  turnLock?: StandaloneTurnLock
): Promise<Response> {
  ensureChatPluginsRegistered();
  const db = getDb();
  const sqlite = getSqlite();
  const defaults = getSyncedChatDefaults();

  const ctx = await loadStandaloneTurnContext({ parsed: parsedInput, turnLock, db, defaults });
  const { parsed, sessionRow, turn, aiTask, providerCfg, routedTier, routedReason } = ctx;

  const history = prepareSessionHistory({
    parsed, db, sessionRow, parsedImage: ctx.parsedImage, defaults,
  });
  const settings = await resolveSessionSettings({
    existingRows: history.existingRows, parsed, sessionRow, providerCfg, turnLock, db,
    projectRow: ctx.projectRow, turn, parsedImage: ctx.parsedImage,
    activeAssistantId: ctx.activeAssistantId, defaults,
    builtInAssistant: ctx.builtInAssistant, customAssistant: ctx.customAssistant,
  });
  const { normalizedHistory } = await buildSessionMessages({
    providerCfg, existingRows: history.existingRows, combinedTools: settings.combinedTools,
    parsed, caps: settings.caps, effectiveAttachments: history.effectiveAttachments,
    workspaceFiles: settings.workspaceFiles,
  });

  const { model, runAbortController, combinedSignal, maxOutputTokens, callParams } =
    computeStandaloneCallConfig({
      aiTask, providerCfg, runtimeOpts: settings.runtimeOpts, caps: settings.caps, turnLock,
    });

  const hasTools = Object.keys(settings.combinedTools).length > 0;
  if (turnLock?.abortController.signal.aborted) {
    throw new ApiError(409, "Generation was stopped.");
  }

  const assistantId = createId("msg");
  const runId = createId("run");
  const autoTitle = history.resolvedSessionTitle !== sessionRow.title ? history.resolvedSessionTitle : null;
  const resolvedSessionTitle = commitStandaloneTurnState({
    sqlite, db, parsed, sessionRow, turn,
    emptyAssistantIdsToDelete: history.emptyAssistantIdsToDelete,
    deactivateSiblingsParentId: history.deactivateSiblingsParentId,
    pendingUserRow: history.pendingUserRow,
    resolvedSessionTitle: history.resolvedSessionTitle,
  });

  const { persistAssistantMessage, cleanupFailedUser } = prepareSessionPersistence({
    providerCfg, parsed, sqlite, db,
    deactivateAssistantSiblingsParentId: history.deactivateAssistantSiblingsParentId,
    assistantId, assistantParentId: history.assistantParentId,
    assistantBranchIndex: history.assistantBranchIndex,
    assistantIsActive: history.assistantIsActive,
    pendingUserRow: history.pendingUserRow, autoTitle, sessionRow,
    previousActiveUserSiblingId: history.previousActiveUserSiblingId,
  });
  const shapedStandaloneTools = shapeToolsForModel(
    hasTools ? turn.selectTools(settings.combinedTools) : undefined,
    settings.caps,
    { maxTools: 120, priorityTools: settings.priorityTools }
  );

  const { executionMode, permissionPolicy } = buildStandalonePermissionPolicy(
    settings.runtimeOpts, sessionRow, parsed.sessionId
  );
  const userMessageId = history.pendingUserRow?.id ?? parsed.existingUserMessageId;

  let sourceResponse: Response;
  try {
    sourceResponse = runChatStream({
      turn, extensions: settings.extensions, model, providerCfg,
      system: applyModelSystemPrefix(settings.systemPrompt, providerCfg),
      messages: normalizedHistory, userRequest: settings.userRequest,
      callParams, maxOutputTokens, tools: shapedStandaloneTools.tools,
      maxSteps: hasTools || executionMode === "plan" ? Number(aiTask.taskParams.maxSteps) : 1,
      abortSignal: combinedSignal, streamFormat: "events", assistantId,
      sessionId: parsed.sessionId, projectId: sessionRow.projectId,
      documentId: sessionRow.documentId ?? undefined, runId, surface: "standalone",
      permissionPolicy, pauseOnDangerousTools: true, enableSubAgent: hasTools,
      routedTier, routedReason, userMessageId, resolvedSessionTitle,
      initialCitations: [], initialWarnings: settings.nativeToolsResult.warnings,
      compactHeaderCitations: encodeURIComponent("[]"), locale: parsed.locale,
      minAbortPersistChars: 1, finalizeCitations: () => [],
      onPersistAssistant: (payload) => {
        persistAssistantMessage(payload);
        try {
          extractAutoMemoriesFromTurn({
            userText: settings.userRequest, sessionId: parsed.sessionId,
            projectId: sessionRow.projectId, messageId: userMessageId ?? null,
          });
        } catch {
          // Auto-memory extraction is strictly non-fatal
        }
      },
      onCleanupFailedUser: cleanupFailedUser,
    });
  } catch (err) {
    cleanupFailedUser();
    throw err;
  }

  return finalizeStandaloneStreamResponse({
    runId, sessionId: parsed.sessionId, assistantId, userMessageId,
    compareGroupId: parsed.compareGroupId, compareSlot: parsed.compareSlot,
    providerCfg, abortController: runAbortController, sourceResponse, turnLock,
    resolvedSessionTitle,
  });
}
