import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { prepareTurn } from "@/features/chat-extensions/server";
import {
  createChatRunStreamResponse,
  ensureChatPluginsRegistered,
  registerChatRun,
  runChatStream,
  type ChatCitation,
  type ChatRuntimeOptions,
} from "@/features/chat/server";
import { parseRagSettings, resolveAiTaskRuntime, resolveSetting } from "@/features/settings/server";
import { combineAbortSignals } from "@/lib/ai/abort";
import { buildLearnerProfilePrompt, getLearnerProfile } from "@/lib/ai/learner-profile";
import { resolveModelCapabilities } from "@/lib/ai/model-capabilities";
import { wrapModelForChat } from "@/lib/ai/native-tools";
import {
  applyModelSystemPrefix,
  buildGenerationCallParams,
  createLanguageModelFromConfig,
  getEffectiveMaxTokens,
  getEffectiveTimeoutMs,
  supportsVisionModel,
} from "@/lib/ai/provider-factory";
import { AI_PARAM_LIMITS } from "@/lib/ai/provider-options";
import {
  hybridRetrieveAcrossDocs,
  rewriteQueryWithHistory,
  truncateByBudget,
} from "@/lib/ai/retrieval";
import { parseAndValidateImageDataUrl } from "@/lib/ai/vision-utils";
import { createId, safeJsonParse } from "@/lib/utils";
import { buildCourseStudioCatalogBlock } from "@/lib/learning/course-studio-reader";
import { ApiError } from "@/shared/api/route-handler";
import { buildCourseChatTools } from "./build-course-chat-tools";
import { prepareCourseChatTurn } from "./course-chat-history";
import {
  CourseCitationRegistry,
  encodeCrossDocCitationsHeader,
} from "./course-citation-registry";
import { followups, notebookInstructions } from "./course-commands";
import { buildCourseChatSystemPrompt } from "./prompts";
import type { z } from "zod";
import { courseChatRequestSchema, type CourseChatRequestInput, type CrossDocCitation } from "./schemas";
import { getCourseDetail } from "./service";
import { insertCourseStudioItem } from "./studio-service";

export { generateCourseExam } from "./exam-generation";
export { findRelatedConceptsAcrossDocs } from "./related-concepts";

function toChatCitations(list: CrossDocCitation[]): ChatCitation[] {
  return list.map((c) => ({
    index: c.index,
    documentId: c.documentId,
    documentTitle: c.documentTitle,
    unitIndex: c.unitIndex,
    unitLabel: c.unitLabel,
    heading: c.heading,
    snippet: c.snippet,
  }));
}

export async function streamCourseChatReply(
  courseId: string,
  rawInput: z.input<typeof courseChatRequestSchema>,
  abortSignal?: AbortSignal
): Promise<Response> {
  ensureChatPluginsRegistered();
  const parsedInput = courseChatRequestSchema.parse(rawInput);
  const turn = await prepareTurn({ surface: "standalone" }, parsedInput.message);
  const parsed: CourseChatRequestInput = {
    ...parsedInput,
    message: turn.message,
    providerId: turn.parsed?.providerId || parsedInput.providerId,
  };

  const db = getDb();
  const sessionRow = parsed.sessionId
    ? db
        .select()
        .from(schema.courseChatSessions)
        .where(
          and(
            eq(schema.courseChatSessions.id, parsed.sessionId),
            eq(schema.courseChatSessions.courseId, courseId)
          )
        )
        .get()
    : null;

  const sessionSettings = safeJsonParse<ChatRuntimeOptions>(sessionRow?.settingsJson, {});
  const runtimeOpts: ChatRuntimeOptions = {
    ...sessionSettings,
    ...(parsed.runtimeOptions ?? {}),
  };

  const requestedProviderId = parsed.providerId || sessionRow?.providerId || undefined;
  const taskId = parsed.deepResearch ? "courseDeepResearch" : "courseChat";
  const aiTask = resolveAiTaskRuntime(taskId, {
    courseId,
    locale: parsed.locale,
    explicitProviderId: requestedProviderId,
    explicitModel: turn.parsed?.model,
  });
  const providerCfg = aiTask.config;
  if (!providerCfg) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm API Key."
        : "No AI Provider configured. Please add one in Settings."
    );
  }

  const caps = resolveModelCapabilities({
    providerType: providerCfg.providerType,
    model: providerCfg.model,
    baseUrl: providerCfg.baseUrl,
    options: providerCfg.options,
  });

  const parsedImage = parsed.imageDataUrl
    ? parseAndValidateImageDataUrl(parsed.imageDataUrl, parsed.locale)
    : null;

  const course = getCourseDetail(courseId);
  const allDocIds = course.documents.map((d) => d.id);
  if (parsed.documentIds !== undefined && parsed.documentIds.length === 0) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Vui lòng chọn ít nhất một tài liệu trong môn học."
        : "Select at least one document from the course."
    );
  }
  const targetDocIds =
    parsed.documentIds !== undefined
      ? parsed.documentIds.filter((id) => allDocIds.includes(id))
      : allDocIds;
  if (targetDocIds.length === 0) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Môn học chưa có tài liệu nào. Hãy thêm tài liệu vào môn học trước khi hỏi AI."
        : "This course has no documents yet. Add documents to the course before chatting."
    );
  }

  const prepared = await prepareCourseChatTurn({
    courseId,
    parsed,
    providerCfg,
    caps,
    parsedImage,
  });

  if (
    prepared.effectiveImage &&
    !supportsVisionModel(providerCfg.providerType, providerCfg.model, providerCfg)
  ) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? `Model hiện tại (${providerCfg.name}: ${providerCfg.model}) chưa hỗ trợ nhận ảnh. Hãy chuyển sang model Vision.`
        : `Current model (${providerCfg.name}: ${providerCfg.model}) does not support image inputs.`
    );
  }

  const targetDocs = course.documents.filter((d) => targetDocIds.includes(d.id));
  const citationRegistry = new CourseCitationRegistry(targetDocs);

  const rag = parseRagSettings(resolveSetting("ragSettings", { courseId }).value);
  let searchQuery = prepared.effectiveMessage;
  if (rag.enableQueryRewrite && prepared.effectiveHistory.length >= 2) {
    searchQuery = await rewriteQueryWithHistory({
      message: prepared.effectiveMessage,
      history: prepared.effectiveHistory,
      documentTitle: course.title,
      locale: parsed.locale,
      courseId,
    });
  }

  const initialLimit = parsed.deepResearch
    ? Math.max(rag.crossDocLimit, 14)
    : Math.max(rag.crossDocLimit, 8);
  const retrieved = await hybridRetrieveAcrossDocs(targetDocIds, searchQuery, initialLimit, {
    enableRerank: rag.enableRerank,
    tuning: rag,
    maxPerDocument: parsed.deepResearch ? Math.max(rag.maxPerDocument, 4) : rag.maxPerDocument,
    courseId,
  });

  const numberedExcerpts: string[] = [];
  for (const chunk of retrieved) {
    const docId = chunk.documentId || (targetDocIds.length === 1 ? targetDocIds[0] : "");
    const cite = citationRegistry.register({
      documentId: docId,
      unitIndex: chunk.unitIndex,
      unitLabel: chunk.unitLabel,
      heading: chunk.heading,
      content: chunk.content,
      query: searchQuery,
      anchorSnippet: chunk.anchorSnippet,
    });
    if (cite) {
      numberedExcerpts.push(citationRegistry.formatPassage(cite, chunk.content));
    }
  }

  const contextCharBudget = Math.min(
    36_000,
    Math.max(20_000, Math.floor((providerCfg.options?.contextWindow ?? 64_000) * 0.4))
  );
  const numberedContextBlock = truncateByBudget(numberedExcerpts.join("\n\n"), contextCharBudget);

  const toolBundle = await buildCourseChatTools({
    course,
    targetDocIds,
    citationRegistry,
    providerCfg,
    runtimeOpts,
    deepResearch: Boolean(parsed.deepResearch),
    webEnabled: Boolean(parsed.web),
    sessionId: parsed.sessionId,
    message: prepared.effectiveMessage,
    locale: parsed.locale,
    providerId: requestedProviderId,
    parsedImage: prepared.effectiveImage,
    attachments: prepared.effectiveAttachments,
    turn,
  });

  const profileBlock = buildLearnerProfilePrompt(getLearnerProfile(), parsed.locale);
  const masteryBlock =
    course.mastery.weakSpots.length > 0
      ? `\n\nLEARNER MASTERY IN THIS COURSE: Overall ${course.mastery.overallScore ?? "—"}%, ${
          course.mastery.dueFlashcardsCount
        } due cards. Weak spots:\n${course.mastery.weakSpots
          .slice(0, 5)
          .map(
            (w) =>
              `- ${w.documentTitle} · ${w.unitLabel}${
                w.missedTopics.length ? ` (missed: ${w.missedTopics.slice(0, 3).join(", ")})` : ""
              }`
          )
          .join("\n")}`
      : "";

  const docCatalog = targetDocs
    .map(
      (d) =>
        `- [docId=${d.id}] "${d.title}" (${d.role}, ${d.totalUnits} units${
          d.groupName ? `, group: ${d.groupName}` : ""
        }${d.notes ? `, note: ${d.notes.slice(0, 120)}` : ""})`
    )
    .join("\n");

  const studioCatalogBlock = buildCourseStudioCatalogBlock(courseId, parsed.locale);

  const strictGrounding = course.notebookConfig?.strictGrounding !== false;
  const systemPrompt =
    buildCourseChatSystemPrompt({
      courseTitle: course.title,
      locale: parsed.locale,
      mode: parsed.mode,
      profileBlock,
      masteryBlock,
      rollingSummaryBlock: prepared.rollingSummaryBlock,
      docCatalog,
      studioCatalogBlock,
      numberedContextBlock,
      toolsHintBlock: toolBundle.toolsHintBlock,
      deepResearch: Boolean(parsed.deepResearch),
      strictGrounding,
    }) +
    (course.notebookConfig ? `\n\n${notebookInstructions(course.notebookConfig)}` : "");

  const baseModel = createLanguageModelFromConfig(providerCfg);
  const model = wrapModelForChat(baseModel, toolBundle.caps);

  const requestedMaxTokens =
    runtimeOpts.maxTokens && runtimeOpts.maxTokens >= AI_PARAM_LIMITS.MIN_MAX_TOKENS
      ? Math.max(
          AI_PARAM_LIMITS.MIN_MAX_TOKENS,
          Math.min(AI_PARAM_LIMITS.MAX_MAX_TOKENS, runtimeOpts.maxTokens)
        )
      : getEffectiveMaxTokens(
          providerCfg,
          Math.max(providerCfg.maxTokens, parsed.deepResearch ? 8192 : 4096)
        );

  const callParams = buildGenerationCallParams(providerCfg, {
    temperature:
      runtimeOpts.temperature !== null && runtimeOpts.temperature !== undefined
        ? runtimeOpts.temperature
        : undefined,
    reasoningEffort:
      runtimeOpts.reasoningEffort && runtimeOpts.reasoningEffort !== "auto"
        ? runtimeOpts.reasoningEffort
        : parsed.deepResearch
          ? "high"
          : undefined,
    thinkingBudget: runtimeOpts.thinkingBudget,
    includeThoughts:
      aiTask.includeThoughts ??
      (toolBundle.caps.supportsReasoning && runtimeOpts.reasoningEffort !== "none"),
  });

  const isEvents = parsed.streamFormat === "events";
  const useBackgroundRun = Boolean(isEvents && parsed.backgroundRun !== false && parsed.sessionId);
  const runAbortController = useBackgroundRun ? new AbortController() : undefined;
  const timeoutMs =
    aiTask.timeoutMs === 0
      ? 0
      : aiTask.fieldSources.timeoutMs !== "global"
        ? aiTask.timeoutMs
        : getEffectiveTimeoutMs(providerCfg, parsed.deepResearch ? 300_000 : 180_000);
  const effectiveSignal = combineAbortSignals(
    useBackgroundRun ? runAbortController?.signal : abortSignal,
    timeoutMs
  );

  // Commit user message right before starting stream
  prepared.commitUserTurn();

  const runId = createId("run");
  const maxSteps = toolBundle.hasTools
    ? Number(aiTask.taskParams.maxSteps) || (parsed.deepResearch ? 18 : 12)
    : 1;
  const enableSubAgent =
    toolBundle.hasTools &&
    (parsed.deepResearch || aiTask.taskParams.enableSubAgent !== false);

  let persisted = false;
  const initialCitations = citationRegistry.list();

  try {
    const sourceResponse = runChatStream({
      turn,
      extensions: toolBundle.extensions,
      model,
      providerCfg,
      system: applyModelSystemPrefix(systemPrompt, providerCfg),
      messages: prepared.historyMessages,
      userRequest: prepared.effectiveMessage,
      callParams: callParams as Record<string, unknown>,
      maxOutputTokens: requestedMaxTokens,
      tools: toolBundle.tools,
      maxSteps,
      abortSignal: effectiveSignal,
      streamFormat: parsed.streamFormat ?? "text",
      assistantId: prepared.assistantId,
      sessionId: parsed.sessionId,
      runId,
      surface: "course",
      permissionPolicy: {
        autoApproveSafeWrites: runtimeOpts.autoApproveSafeWrites,
        alwaysAllowTools: runtimeOpts.alwaysAllowTools,
        deniedTools: runtimeOpts.deniedTools,
      },
      pauseOnDangerousTools: true,
      enableSubAgent,
      userMessageId: prepared.userMessageId,
      resolvedSessionTitle: prepared.resolvedSessionTitle,
      initialCitations: toChatCitations(initialCitations.slice(0, 8)),
      retrievedChunks: toChatCitations(initialCitations),
      initialWarnings: toolBundle.warnings,
      compactHeaderCitations: encodeCrossDocCitationsHeader(initialCitations),
      locale: parsed.locale,
      minAbortPersistChars: 1,
      finalizeCitations: (finalText) =>
        toChatCitations(citationRegistry.finalizeForText(finalText)),
      onPersistAssistant: ({ text, parts, meta }) => {
        if (persisted || !sessionRow || !parsed.sessionId) return;
        persisted = true;
        const finalCitations = citationRegistry.finalizeForText(text);
        const nextFollowups = followups(text, finalCitations, parsed.locale);
        try {
          const branch = prepared.prepareAssistantBranch();
          branch.deactivateSiblings();
          db.insert(schema.courseChatMessages)
            .values({
              id: prepared.assistantId,
              sessionId: parsed.sessionId,
              role: "assistant",
              content: text,
              citationsJson: JSON.stringify(finalCitations),
              followupsJson: JSON.stringify(nextFollowups),
              partsJson: JSON.stringify(parts),
              metaJson: JSON.stringify(meta),
              attachmentsJson: "[]",
              imageDataUrl: null,
              parentMessageId: branch.parentMessageId,
              branchIndex: branch.branchIndex,
              isActiveBranch: 1,
              createdAt: Date.now(),
            })
            .run();
          db.update(schema.courseChatSessions)
            .set({ updatedAt: Date.now() })
            .where(eq(schema.courseChatSessions.id, parsed.sessionId))
            .run();

          if (parsed.deepResearch && parsed.save && text.trim().length >= 40) {
            insertCourseStudioItem({
              courseId,
              kind: "briefing",
              title: prepared.effectiveMessage.slice(0, 150),
              contentMarkdown: text,
              citations: finalCitations,
              sourceDocIds: targetDocIds,
            });
          }
        } catch {
          // Do not break stream completion if persistence fails
        }
      },
      onCleanupFailedUser: () => {
        if (!persisted) prepared.cleanupFailedUser();
      },
    });

    if (useBackgroundRun && runAbortController && parsed.sessionId) {
      registerChatRun({
        summary: {
          runId,
          sessionId: parsed.sessionId,
          assistantId: prepared.assistantId,
          userMessageId: prepared.userMessageId,
          providerId: providerCfg.id,
          providerName: providerCfg.name,
          model: providerCfg.model,
        },
        abortController: runAbortController,
        sourceResponse,
      });
      const extraHeaders: Record<string, string> = {
        "X-Pagewise-Citations": encodeCrossDocCitationsHeader(initialCitations),
      };
      if (prepared.resolvedSessionTitle) {
        extraHeaders["X-Pagewise-Session-Title"] = encodeURIComponent(
          prepared.resolvedSessionTitle.slice(0, 120)
        );
      }
      return createChatRunStreamResponse(runId, extraHeaders);
    }

    return sourceResponse;
  } catch (err) {
    prepared.cleanupFailedUser();
    throw err;
  }
}
