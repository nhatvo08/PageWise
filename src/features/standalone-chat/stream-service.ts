import { generateText, type ModelMessage } from "ai";
import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import {
  applyModelSystemPrefix,
  buildGenerationCallParams,
  createLanguageModelFromConfig,
  getActiveChatProvider,
  getActiveFastProvider,
  getEffectiveMaxTokens,
  getEffectiveTimeoutMs,
  supportsVisionModel,
} from "@/lib/ai/provider-factory";
import { resolveModelCapabilities } from "@/lib/ai/model-capabilities";
import {
  buildNativeProviderTools,
  wrapModelForChat,
} from "@/lib/ai/native-tools";
import { combineAbortSignals } from "@/lib/ai/abort";
import { parseAndValidateImageDataUrl } from "@/lib/ai/vision-utils";
import {
  buildLearnerProfilePrompt,
  getLearnerProfile,
} from "@/lib/ai/learner-profile";
import { translations } from "@/lib/i18n/translations";
import { ApiError } from "@/shared/api/route-handler";
import {
  buildAgentResearchTools,
  buildAttachmentModelParts,
  buildExternalMcpTools,
  buildFileGenerationTools,
  buildChatPluginRuntime,
  buildWorkspaceFileTools,
  buildWorkspaceManifestPrompt,
  buildWorkspaceMediaParts,
  buildWorkspaceSandboxTool,
  DEFAULT_CHAT_SESSION_TITLES,
  ensureChatPluginsRegistered,
  hasVisibleAssistantResult,
  listWorkspaceFilesForContext,
  repairLegacyMessageParents,
  resolveActiveMessageChain,
  noteHistoryText,
  runChatStream,
  shapeToolsForModel,
  type ChatCitation,
  type ChatMessageMeta,
  type ChatMessagePart,
} from "@/features/chat/server";
import { sanitizeChatRuntimeOptions } from "@/features/chat";
import {
  createRunStreamResponse,
  registerStandaloneRun,
  type StandaloneTurnLock,
} from "./run-manager";
import type {
  PrepareCompareTurnInput,
  StandaloneStreamRequestInput,
} from "./schemas";
import type { StandaloneRuntimeOptions, WorkspaceRefItem } from "./types";
import { resolveBuiltInAssistant } from "./presets";
import { buildStandaloneSystemPrompt } from "./prompts";
import { getSyncedChatDefaults } from "./session-service";
import { buildWorkspaceContextBlock } from "./workspace-context";
import { buildWorkspaceAgentTools } from "./workspace-tools";

const DEFAULT_TITLES = DEFAULT_CHAT_SESSION_TITLES;

const MAX_HISTORY_CHARS = 56_000;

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

  const requestedProviderId =
    parsed.providerId ||
    sessionRow.providerId ||
    projectRow?.defaultProviderId ||
    customAssistant?.defaultProviderId ||
    defaults.chatDefaultProviderId ||
    undefined;

  const providerCfg = getActiveChatProvider(requestedProviderId);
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

  repairLegacyMessageParents(parsed.sessionId);
  const allSessionRows = db
    .select()
    .from(schema.chatMessages)
    .where(eq(schema.chatMessages.sessionId, parsed.sessionId))
    .orderBy(asc(schema.chatMessages.createdAt))
    .all();

  const activeChain = resolveActiveMessageChain(allSessionRows);
  const existingRows = activeChain.map((r) => ({ ...r }));

  let resolvedSessionTitle = sessionRow.title || "";
  const now = Date.now();
  let pendingUserRow: typeof schema.chatMessages.$inferInsert | null = null;
  let deactivateSiblingsParentId: string | null | undefined = undefined;
  let deactivateAssistantSiblingsParentId: string | null = null;
  let assistantBranchIndex = 0;
  let assistantParentId: string | null = null;
  let assistantIsActive = 1;
  let effectiveAttachments = parsed.attachments;
  const emptyAssistantIdsToDelete: string[] = [];
  let previousActiveUserSiblingId: string | null = null;

  // Remove a trailing failed/tool-only assistant before appending a fresh turn.
  if (
    !parsed.existingUserMessageId &&
    !parsed.editMessageId &&
    !parsed.regenerate
  ) {
    while (existingRows.length > 0) {
      const last = existingRows[existingRows.length - 1];
      if (
        last.role !== "assistant" ||
        hasVisibleAssistantResult(last.content, last.partsJson)
      ) {
        break;
      }
      emptyAssistantIdsToDelete.push(last.id);
      existingRows.pop();
    }
  }

  if (parsed.existingUserMessageId && parsed.compareGroupId) {
    // Compare mode: user message was already inserted by prepareCompareTurn
    const targetUserIdx = existingRows.findIndex(
      (m) => m.id === parsed.existingUserMessageId
    );
    const targetUser =
      targetUserIdx >= 0 && existingRows[targetUserIdx].role === "user"
        ? existingRows[targetUserIdx]
        : null;
    const targetMeta = targetUser
      ? safeJsonParse<{ compareGroupId?: string }>(targetUser.metaJson, {})
      : {};
    if (!targetUser || targetMeta.compareGroupId !== parsed.compareGroupId) {
      throw new ApiError(
        409,
        parsed.locale === "vi"
          ? "Lượt so sánh không còn hợp lệ. Hãy gửi lại câu hỏi."
          : "This comparison turn is no longer valid. Send the question again."
      );
    }
    existingRows.splice(targetUserIdx + 1);
    assistantParentId = parsed.existingUserMessageId;
    assistantBranchIndex = parsed.compareSlot === "B" ? 1 : 0;
    assistantIsActive = parsed.compareSlot === "B" ? 0 : 1;
  } else if (parsed.editMessageId) {
    const targetIdx = existingRows.findIndex(
      (m) => m.id === parsed.editMessageId && m.role === "user"
    );
    if (targetIdx < 0) {
      throw new ApiError(
        409,
        parsed.locale === "vi"
          ? "Tin nhắn cần sửa không còn trong nhánh hiện tại. Hãy tải lại cuộc trò chuyện."
          : "The message being edited is no longer on the active branch. Reload the conversation."
      );
    }
    {
      const targetRow = existingRows[targetIdx];
      const branchParentId =
        targetRow.parentMessageId !== null
          ? targetRow.parentMessageId
          : targetIdx > 0
            ? existingRows[targetIdx - 1].id
            : null;
      const siblings = allSessionRows.filter((r) =>
        branchParentId === null
          ? r.parentMessageId === null
          : r.parentMessageId === branchParentId
      );
      const nextBranchIdx =
        siblings.reduce((acc, s) => Math.max(acc, s.branchIndex), -1) + 1;

      existingRows.splice(targetIdx);
      deactivateSiblingsParentId = branchParentId;
      previousActiveUserSiblingId = targetRow.id;

      const userMsgId = createId("msg");
      const inheritedAttachments = safeJsonParse<
        NonNullable<StandaloneStreamRequestInput["attachments"]>
      >(targetRow.attachmentsJson, []);
      const attachmentsForTurn =
        parsed.attachments && parsed.attachments.length > 0
          ? parsed.attachments
          : inheritedAttachments;
      effectiveAttachments = attachmentsForTurn;
      pendingUserRow = {
        id: userMsgId,
        sessionId: parsed.sessionId,
        role: "user",
        content: parsed.message,
        contextSnippet: null,
        imageDataUrl: parsedImage
          ? parsed.imageDataUrl || null
          : targetRow.imageDataUrl ?? null,
        citationsJson: "[]",
        partsJson: "[]",
        metaJson: "{}",
        attachmentsJson: JSON.stringify(attachmentsForTurn),
        parentMessageId: branchParentId,
        branchIndex: nextBranchIdx,
        isActiveBranch: 1,
        createdAt: now,
      };
      existingRows.push({
        ...pendingUserRow,
        contextSnippet: null,
        imageDataUrl: pendingUserRow.imageDataUrl ?? null,
        citationsJson: "[]",
        partsJson: "[]",
        metaJson: "{}",
        attachmentsJson: pendingUserRow.attachmentsJson ?? "[]",
        parentMessageId: branchParentId,
        branchIndex: nextBranchIdx,
        isActiveBranch: 1,
        siblingIds: [userMsgId],
      });
      assistantParentId = userMsgId;
    }
  } else if (parsed.regenerate) {
    const last = existingRows[existingRows.length - 1];
    if (last && last.role === "assistant") {
      if (!hasVisibleAssistantResult(last.content, last.partsJson)) {
        emptyAssistantIdsToDelete.push(last.id);
      }
      existingRows.pop();
    }
    const prevUser = existingRows[existingRows.length - 1];
    if (prevUser?.role !== "user") {
      throw new ApiError(409, translations[parsed.locale].chatMissingPrompt);
    }
    assistantParentId = prevUser.id;
    deactivateAssistantSiblingsParentId = assistantParentId;
    const assistantSiblings = assistantParentId
      ? allSessionRows.filter(
          (r) =>
            r.role === "assistant" && r.parentMessageId === assistantParentId
        )
      : [];
    assistantBranchIndex =
      assistantSiblings.reduce(
        (acc, s) => Math.max(acc, s.branchIndex),
        -1
      ) + 1;
    if (!parsed.attachments || parsed.attachments.length === 0) {
      const prev = existingRows[existingRows.length - 1];
      const storedAttachments = prev
        ? safeJsonParse<NonNullable<StandaloneStreamRequestInput["attachments"]>>(
            prev.attachmentsJson,
            []
          )
        : [];
      if (storedAttachments.length > 0) {
        effectiveAttachments = storedAttachments;
      }
    }
  } else {
    const userMsgId = createId("msg");
    const parentId =
      existingRows.length > 0
        ? existingRows[existingRows.length - 1].id
        : null;
    pendingUserRow = {
      id: userMsgId,
      sessionId: parsed.sessionId,
      role: "user",
      content: parsed.message,
      contextSnippet: null,
      imageDataUrl: parsedImage ? parsed.imageDataUrl || null : null,
      citationsJson: "[]",
      partsJson: "[]",
      metaJson: "{}",
      attachmentsJson: JSON.stringify(parsed.attachments ?? []),
      parentMessageId: parentId,
      branchIndex: 0,
      isActiveBranch: 1,
      createdAt: now,
    };
    existingRows.push({
      ...pendingUserRow,
      contextSnippet: null,
      imageDataUrl: pendingUserRow.imageDataUrl ?? null,
      citationsJson: "[]",
      partsJson: "[]",
      metaJson: "{}",
      attachmentsJson: pendingUserRow.attachmentsJson ?? "[]",
      parentMessageId: parentId,
      branchIndex: 0,
      isActiveBranch: 1,
      siblingIds: [userMsgId],
    });
    assistantParentId = userMsgId;

    const shouldAutoTitle =
      defaults.chatAutoTitle &&
      existingRows.length === 1 &&
      (!sessionRow.title.trim() || DEFAULT_TITLES.has(sessionRow.title.trim()));
    if (shouldAutoTitle) {
      resolvedSessionTitle = parsed.message.replace(/\s+/g, " ").trim().slice(0, 60);
    }
  }

  // Regeneration and comparison must use the persisted question for retrieval and tools.
  const userRequest = existingRows[existingRows.length - 1]?.content ?? parsed.message;
  // Rolling summary for long standalone conversations (>12 turns).
  // Discard stale summary if the active branch diverged from summaryThroughMessageId.
  let rollingSummary = sessionRow.rollingSummary || "";
  if (
    sessionRow.summaryThroughMessageId &&
    !existingRows.some((m) => m.id === sessionRow.summaryThroughMessageId)
  ) {
    rollingSummary = "";
  }
  if (existingRows.length > 12 && !parsed.compareGroupId) {
    const agedRows = existingRows.slice(0, -10);
    const lastAged = agedRows[agedRows.length - 1];
    const alreadyThroughIdx = sessionRow.summaryThroughMessageId
      ? agedRows.findIndex((m) => m.id === sessionRow.summaryThroughMessageId)
      : -1;
    const unsummarized = agedRows.slice(alreadyThroughIdx + 1);

    if (lastAged && unsummarized.length >= 4) {
      const fastCfg = getActiveFastProvider(providerCfg.id);
      if (fastCfg) {
        try {
          const fastModel = createLanguageModelFromConfig(fastCfg);
          const transcript = unsummarized
            .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content.slice(0, 320)}`)
            .join("\n")
            .slice(0, 4500);
          const sumRes = await generateText({
            model: fastModel,
            temperature: 0.2,
            maxOutputTokens: 320,
            abortSignal: combineAbortSignals(turnLock?.abortController.signal, 12_000),
            prompt: `Update the concise conversation memory (<= 180 words, same language) capturing key decisions, preferences, facts, and open tasks.\n\nPREVIOUS MEMORY:\n${rollingSummary || "(none)"}\n\nNEW TURNS:\n${transcript}`,
          });
          const nextSummary = sumRes.text.trim().slice(0, 1400);
          if (nextSummary) {
            rollingSummary = nextSummary;
            db.update(schema.chatSessions)
              .set({
                rollingSummary: nextSummary,
                summaryThroughMessageId: lastAged.id,
              })
              .where(eq(schema.chatSessions.id, parsed.sessionId))
              .run();
          }
        } catch {
          // Non-fatal
        }
      }
    }
  }

  const sessionSettings = safeJsonParse<StandaloneRuntimeOptions>(
    sessionRow.settingsJson,
    {}
  );
  const runtimeOpts: StandaloneRuntimeOptions = sanitizeChatRuntimeOptions({
    ...sessionSettings,
    ...(parsed.runtimeOptions || {}),
  });

  const effectiveCustomPrompt =
    parsed.customSystemPrompt !== undefined
      ? parsed.customSystemPrompt
      : sessionRow.customSystemPrompt || "";

  // Merge @mentions + Project pinned refs
  const projectRefs = projectRow
    ? safeJsonParse<WorkspaceRefItem[]>(projectRow.pinnedRefsJson, [])
    : [];
  const sessionDocumentRefs: WorkspaceRefItem[] =
    sessionRow.kind === "document" && sessionRow.documentId
      ? [
          {
            kind: "document",
            id: sessionRow.documentId,
            title: "Document",
          },
        ]
      : [];
  const allRefs = [
    ...sessionDocumentRefs,
    ...projectRefs,
    ...(parsed.workspaceRefs ?? []),
  ];
  const workspaceContextBudget = providerCfg.options?.contextWindow
    ? Math.max(
        8_000,
        Math.min(
          96_000,
          Math.round(providerCfg.options.contextWindow * 4 * 0.3)
        )
      )
    : 24_000;
  const workspaceContextBlock =
    allRefs.length > 0
      ? await buildWorkspaceContextBlock({
          refs: allRefs,
          query: userRequest,
          locale: parsed.locale,
          providerId: providerCfg.id,
          charBudget: workspaceContextBudget,
        })
      : "";

  const caps = resolveModelCapabilities({
    providerType: providerCfg.providerType,
    model: providerCfg.model,
    baseUrl: providerCfg.baseUrl,
    options: providerCfg.options,
  });

  const buildNative = (enabled: boolean, allowProviderDefined = true) =>
    buildNativeProviderTools(
      providerCfg,
      {
        webSearch: enabled && Boolean(runtimeOpts.webSearch),
        urlContext: enabled && Boolean(runtimeOpts.urlContext),
        codeExecution: enabled && Boolean(runtimeOpts.codeExecution),
        allowProviderDefined,
      },
      parsed.locale
    );
  let nativeToolsResult = buildNative(true);

  const workspaceFiles = listWorkspaceFilesForContext({
    sessionId: parsed.sessionId,
    projectId: sessionRow.projectId,
  });
  const workspaceFilesManifest = buildWorkspaceManifestPrompt(
    workspaceFiles,
    parsed.locale
  );

  // Workspace tools take priority: if the provider cannot mix provider-defined
  // (native) tools with custom tools, drop the native ones instead of silently
  // dropping workspace access.
  const workspaceRequested = Boolean(runtimeOpts.workspaceTools);
  const needsCustomTools = workspaceRequested || workspaceFiles.length > 0;
  let nativeToolsDropped = false;
  if (
    needsCustomTools &&
    nativeToolsResult.hasProviderDefinedTools &&
    !caps.supportsMixedProviderAndCustomTools
  ) {
    // Drop only provider-defined tools; keep PageWise safe fallbacks so web
    // search/code execution still work alongside workspace tools.
    nativeToolsResult = buildNative(true, false);
    nativeToolsDropped = true;
  }

  const allowWorkspaceTools = workspaceRequested;
  // Only document-kind sessions scope note tools to a document. An @mentioned
  // or project-pinned document is context, not a restriction on the Notes
  // vault (folders, canvases, daily notes must stay available).
  const noteDocumentId =
    sessionRow.kind === "document"
      ? sessionRow.documentId ?? undefined
      : undefined;
  const preferredFlashcardDocumentId =
    sessionRow.documentId ??
    allRefs.find((ref) => ref.kind === "document")?.id;

  const { tools: extensionTools, skillsSummaryBlock, priorityTools } = await buildChatPluginRuntime({
    surface: "standalone",
    projectId: sessionRow.projectId,
    userRequest,
    locale: parsed.locale,
    allowTools: allowWorkspaceTools && caps.supportsFunctionCalling,
    mcp: allowWorkspaceTools && caps.supportsFunctionCalling ? await buildExternalMcpTools() : {},
  });

  const canAttachFileGenTools =
    allowWorkspaceTools ||
    !nativeToolsResult.hasProviderDefinedTools ||
    caps.supportsMixedProviderAndCustomTools;

  const combinedTools = {
    ...nativeToolsResult.tools,
    ...(canAttachFileGenTools
      ? buildFileGenerationTools({ locale: parsed.locale })
      : {}),
    ...(allowWorkspaceTools
      ? {
          ...buildWorkspaceAgentTools({
            locale: parsed.locale,
            providerId: providerCfg.id,
            permissions: defaults.chatWorkspaceToolPermissions,
            documentId: noteDocumentId,
            preferredFlashcardDocumentId,
          }),
          ...buildAgentResearchTools({
            locale: parsed.locale,
            allowUrlFetch: Boolean(runtimeOpts.urlContext || runtimeOpts.webSearch),
          }),
          ...extensionTools,
        }
      : {}),
    ...(workspaceFiles.length > 0
      ? buildWorkspaceFileTools({
          sessionId: parsed.sessionId,
          projectId: sessionRow.projectId,
          locale: parsed.locale,
        })
      : {}),
    ...(workspaceFiles.length > 0 || runtimeOpts.codeExecution
      ? buildWorkspaceSandboxTool({
          sessionId: parsed.sessionId,
          projectId: sessionRow.projectId,
          locale: parsed.locale,
        })
      : {}),
  };

  const learnerProfileBlock = defaults.chatUseLearnerProfile
    ? buildLearnerProfilePrompt(getLearnerProfile(), parsed.locale)
    : "";

  const rollingSummaryBlock = rollingSummary
    ? parsed.locale === "vi"
      ? `TÓM TẮT MẠCH HỘI THOẠI TRƯỚC ĐÓ:\n${rollingSummary}`
      : `EARLIER CONVERSATION MEMORY:\n${rollingSummary}`
    : "";

  const activeRules = defaults.chatCustomRules
    .filter((r) => r.enabled && r.content.trim())
    .map((r) => ({ title: r.title, content: r.content }));

  const systemPrompt = buildStandaloneSystemPrompt({
    locale: parsed.locale,
    globalSystemPrompt: defaults.chatGlobalSystemPrompt,
    activeRules,
    assistantName: builtInAssistant?.name || customAssistant?.name,
    assistantSystemPrompt:
      builtInAssistant?.systemPrompt || customAssistant?.systemPrompt,
    projectName: projectRow?.name,
    projectSystemPrompt: projectRow?.systemPrompt,
    sessionCustomSystemPrompt: effectiveCustomPrompt,
    memoryItems: defaults.chatMemoryItems
      .filter((item) => item.enabled)
      .map((item) => item.content),
    learnerProfileBlock,
    rollingSummaryBlock,
    workspaceContextBlock: [
      workspaceContextBlock,
      workspaceFilesManifest,
      skillsSummaryBlock,
    ]
      .filter(Boolean)
      .join("\n\n"),
    workspaceToolsEnabled: allowWorkspaceTools,
    documentScopedNotes: Boolean(noteDocumentId),
    nativeToolsDropped,
    workspaceToolPermissions: defaults.chatWorkspaceToolPermissions,
  });

  // Build bounded history
  const boundedHistory: ModelMessage[] = [];
  let usedChars = 0;
  let historyImagesIncluded = 0;
  const supportsHistoryVision = supportsVisionModel(
    providerCfg.providerType,
    providerCfg.model,
    providerCfg
  );

  const candidateHistory = existingRows.slice(-28);
  let historyAttachmentsIncluded = 0;
  for (let i = candidateHistory.length - 1; i >= 0; i--) {
    const m = candidateHistory[i];
    const isLatestTurn = i === candidateHistory.length - 1;
    const content = m.role === "assistant" && combinedTools.read_user_note
      ? noteHistoryText(m.content, m.partsJson)
      : m.content;
    if (
      boundedHistory.length > 0 &&
      usedChars + content.length > MAX_HISTORY_CHARS
    ) {
      break;
    }
    let storedImage: ReturnType<typeof parseAndValidateImageDataUrl> | null =
      null;
    if (
      supportsHistoryVision &&
      m.role === "user" &&
      m.imageDataUrl &&
      historyImagesIncluded < 2
    ) {
      try {
        storedImage = parseAndValidateImageDataUrl(m.imageDataUrl, parsed.locale);
      } catch {
        storedImage = null;
      }
    }
    const storedAtts =
      !isLatestTurn && m.role === "user" && historyAttachmentsIncluded < 3
        ? safeJsonParse<NonNullable<StandaloneStreamRequestInput["attachments"]>>(
            m.attachmentsJson,
            []
          )
        : [];
    const replayedAttParts =
      storedAtts.length > 0
        ? await buildAttachmentModelParts(
            storedAtts.slice(0, 2),
            caps,
            parsed.locale
          )
        : [];
    if (replayedAttParts.length > 0) {
      historyAttachmentsIncluded += replayedAttParts.length;
    }
    if (storedImage || replayedAttParts.length > 0) {
      if (storedImage) historyImagesIncluded += 1;
      const userParts: Array<
        | { type: "text"; text: string }
        | { type: "image"; image: Buffer; mediaType: string }
        | { type: "file"; data: Buffer; mediaType: string }
      > = [{ type: "text", text: content.slice(0, 16_000) }];
      if (storedImage) {
        userParts.push({
          type: "image",
          image: storedImage.buffer,
          mediaType: storedImage.mediaType,
        });
      }
      userParts.push(...replayedAttParts);
      boundedHistory.unshift({
        role: "user",
        content: userParts,
      });
    } else {
      boundedHistory.unshift({
        role: m.role as "user" | "assistant",
        content: content.slice(0, 16_000),
      });
    }
    usedChars += content.length;
  }

  while (boundedHistory.length > 0 && boundedHistory[0].role === "assistant") {
    boundedHistory.shift();
  }

  // Merge consecutive identical roles
  const normalizedHistory: ModelMessage[] = [];
  for (const msg of boundedHistory) {
    const prev = normalizedHistory[normalizedHistory.length - 1];
    if (prev && prev.role === msg.role) {
      if (typeof prev.content === "string" && typeof msg.content === "string") {
        prev.content = `${prev.content}\n\n${msg.content}`;
      } else if (prev.role === "user" && msg.role === "user") {
        const prevParts =
          typeof prev.content === "string"
            ? [{ type: "text" as const, text: prev.content }]
            : prev.content;
        const msgParts =
          typeof msg.content === "string"
            ? [{ type: "text" as const, text: msg.content }]
            : msg.content;
        prev.content = [...prevParts, ...msgParts] as typeof prev.content;
      } else {
        normalizedHistory.push(msg);
      }
    } else {
      normalizedHistory.push(msg);
    }
  }

  // Attach multimodal files on latest user turn
  if (
    effectiveAttachments &&
    effectiveAttachments.length > 0 &&
    normalizedHistory.length > 0
  ) {
    const lastIdx = normalizedHistory.length - 1;
    const lastMsg = normalizedHistory[lastIdx];
    if (lastMsg && lastMsg.role === "user") {
      const fileParts = await buildAttachmentModelParts(
        effectiveAttachments,
        caps,
        parsed.locale
      );
      if (fileParts.length > 0) {
        const baseParts =
          typeof lastMsg.content === "string"
            ? [{ type: "text" as const, text: lastMsg.content }]
            : [...lastMsg.content];
        normalizedHistory[lastIdx] = {
          role: "user",
          content: [...baseParts, ...fileParts] as typeof lastMsg.content,
        };
      }
    }
  }

  // Attach workspace image/audio media parts on latest user turn when supported
  if (workspaceFiles.length > 0 && normalizedHistory.length > 0) {
    const wsMediaParts = buildWorkspaceMediaParts(workspaceFiles, caps);
    const lastIdx = normalizedHistory.length - 1;
    const lastMsg = normalizedHistory[lastIdx];
    if (wsMediaParts.length > 0 && lastMsg && lastMsg.role === "user") {
      const baseParts =
        typeof lastMsg.content === "string"
          ? [{ type: "text" as const, text: lastMsg.content }]
          : [...lastMsg.content];
      normalizedHistory[lastIdx] = {
        role: "user",
        content: [...baseParts, ...wsMediaParts] as typeof lastMsg.content,
      };
    }
  }

  // Prepare everything that can throw (decryption, provider setup, call
  // parameters) before committing the user message to the conversation tree.
  const baseModel = createLanguageModelFromConfig(providerCfg);
  const model = wrapModelForChat(baseModel, caps);
  const timeoutMs = getEffectiveTimeoutMs(providerCfg, 300_000);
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
      caps.supportsReasoning && runtimeOpts.reasoningEffort !== "none",
  });

  const hasTools = Object.keys(combinedTools).length > 0;

  if (turnLock?.abortController.signal.aborted) {
    throw new ApiError(409, "Generation was stopped.");
  }

  const assistantId = createId("msg");
  const runId = createId("run");
  let persisted = false;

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
    if (!parsed.compareGroupId && parsed.providerId) {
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

  const persistAssistantMessage = (payload: {
    text: string;
    citations: ChatCitation[];
    parts: ChatMessagePart[];
    meta: ChatMessageMeta;
  }) => {
    if (persisted || (!payload.text.trim() && payload.parts.length === 0)) return;

    const enrichedMeta: ChatMessageMeta = {
      ...payload.meta,
      providerId: providerCfg.id,
      ...(parsed.compareGroupId
        ? {
            compareGroupId: parsed.compareGroupId,
            compareSlot: parsed.compareSlot ?? "A",
          }
        : {}),
    };

    const persistTx = sqlite.transaction(() => {
      // A session may have been deleted while this run was in flight.
      const sessionStillExists = db
        .select({ id: schema.chatSessions.id })
        .from(schema.chatSessions)
        .where(eq(schema.chatSessions.id, parsed.sessionId))
        .get();
      if (!sessionStillExists) return;
      if (deactivateAssistantSiblingsParentId) {
        db.update(schema.chatMessages)
          .set({ isActiveBranch: 0 })
          .where(
            and(
              eq(schema.chatMessages.sessionId, parsed.sessionId),
              eq(
                schema.chatMessages.parentMessageId,
                deactivateAssistantSiblingsParentId
              ),
              eq(schema.chatMessages.role, "assistant")
            )
          )
          .run();
      }
      db.insert(schema.chatMessages)
        .values({
          id: assistantId,
          sessionId: parsed.sessionId,
          role: "assistant",
          content: payload.text,
          contextSnippet: null,
          imageDataUrl: null,
          citationsJson: JSON.stringify(payload.citations),
          partsJson: JSON.stringify(payload.parts),
          metaJson: JSON.stringify(enrichedMeta),
          attachmentsJson: "[]",
          parentMessageId: assistantParentId,
          branchIndex: assistantBranchIndex,
          isActiveBranch: assistantIsActive,
          createdAt: Date.now(),
        })
        .run();

      db.update(schema.chatSessions)
        .set({ updatedAt: Date.now() })
        .where(eq(schema.chatSessions.id, parsed.sessionId))
        .run();
    });

    persistTx();
    persisted = true;
  };

  const cleanupFailedUser = () => {
    if (persisted || parsed.compareGroupId || parsed.regenerate || !pendingUserRow) {
      return;
    }
    try {
      sqlite.transaction(() => {
        db.delete(schema.chatMessages)
          .where(eq(schema.chatMessages.id, pendingUserRow.id))
          .run();
        if (autoTitle) {
          db.update(schema.chatSessions)
            .set({ title: sessionRow.title })
            .where(and(
              eq(schema.chatSessions.id, parsed.sessionId),
              eq(schema.chatSessions.title, autoTitle)
            ))
            .run();
        }
        if (previousActiveUserSiblingId) {
          db.update(schema.chatMessages)
            .set({ isActiveBranch: 1 })
            .where(eq(schema.chatMessages.id, previousActiveUserSiblingId))
            .run();
        }
      })();
    } catch {
      // ignore cleanup error
    }
  };

  const shapedStandaloneTools = shapeToolsForModel(
    hasTools ? combinedTools : undefined,
    caps,
    { priorityTools }
  );

  let sourceResponse: Response;
  try {
    sourceResponse = runChatStream({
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
      maxSteps: hasTools ? 24 : 1,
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
