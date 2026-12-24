import { resolveAiTaskRuntime } from "@/features/settings/server";
import {citationAnchor} from "./citation-anchor";
import {notebookInstructions,followups} from "./course-commands";
import { parseRagSettings, resolveSetting } from "@/features/settings/server";
import { streamText, type ModelMessage } from "ai";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { buildLearnerProfilePrompt, getLearnerProfile } from "@/lib/ai/learner-profile";
import {
  applyModelSystemPrefix, buildGenerationCallParams, createLanguageModelFromConfig,
  getEffectiveMaxTokens, getEffectiveTimeoutMs,
} from "@/lib/ai/provider-factory";
import { combineAbortSignals } from "@/lib/ai/abort";
import {
  extractBestMatchingSnippet, hybridRetrieveAcrossDocs, rewriteQueryWithHistory,
  truncateByBudget,
} from "@/lib/ai/retrieval";
import { ApiError } from "@/shared/api/route-handler";
import { buildCourseChatSystemPrompt } from "./prompts";
import { saveCourseChatMessage } from "./chat-session-service";
import {
  type CourseChatRequestInput, type CrossDocCitation,
} from "./schemas";
import { getCourseDetail } from "./service";
export { generateCourseExam } from "./exam-generation";

const MAX_HEADER_CITATIONS_BYTES = 2600;

function encodeCrossDocCitationsHeader(citations: CrossDocCitation[]): string {
  const compact: CrossDocCitation[] = [];
  for (const c of citations.slice(0, 8)) {
    const item: CrossDocCitation = {
      index: c.index,
      documentId: c.documentId,
      documentTitle: c.documentTitle.slice(0, 44),
      unitIndex: c.unitIndex,
      unitLabel: c.unitLabel.slice(0, 28),
      heading: (c.heading || "").slice(0, 44),
      snippet: c.snippet.slice(0, 88),
    };
    const encoded = encodeURIComponent(JSON.stringify([...compact, item]));
    if (encoded.length > MAX_HEADER_CITATIONS_BYTES) break;
    compact.push(item);
  }
  return encodeURIComponent(JSON.stringify(compact));
}

export async function streamCourseChatReply(
  courseId: string,
  parsed: CourseChatRequestInput,
  abortSignal?: AbortSignal
): Promise<Response> {
  const aiTask = resolveAiTaskRuntime("courseChat", { courseId, locale: parsed.locale, explicitProviderId: parsed.providerId });
  const providerCfg = aiTask.config;
  if (!providerCfg) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm API Key."
        : "No AI Provider configured. Please add one in Settings."
    );
  }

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

  const docTitleMap = new Map(course.documents.map((d) => [d.id, d.title]));

  const rag = parseRagSettings(resolveSetting("ragSettings", { courseId }).value);
  let searchQuery = parsed.message;
  if (rag.enableQueryRewrite && parsed.history.length >= 2) {
    searchQuery = await rewriteQueryWithHistory({
      message: parsed.message,
      history: parsed.history,
      documentTitle: course.title,
      locale: parsed.locale,
      courseId,
    });
  }

  const retrieved = await hybridRetrieveAcrossDocs(targetDocIds, searchQuery, rag.crossDocLimit, {
    enableRerank: rag.enableRerank,
    tuning: rag,
    maxPerDocument: rag.maxPerDocument,
    courseId,
  });

  // Deduplicate citations by (documentId, unitIndex) and assign 1-based inline numbers [1], [2], ...
  const citationMap = new Map<string, CrossDocCitation>();
  const numberedExcerpts: string[] = [];
  for (const chunk of retrieved) {
    const docId = chunk.documentId || (targetDocIds.length === 1 ? targetDocIds[0] : "");
    if (!targetDocIds.includes(docId) || chunk.unitIndex < 1) continue;
    const point=citationAnchor(chunk.content,searchQuery);
    const key = `${docId}:${chunk.unitIndex}:${point}`;
    let citation = citationMap.get(key);
    if (!citation) {
      citation = {
        index: citationMap.size + 1,
        documentId: docId,
        documentTitle: docTitleMap.get(docId) || "Document",
        unitIndex: chunk.unitIndex,
        unitLabel: chunk.unitLabel,
        heading: chunk.heading || "",
        snippet:
          point||chunk.anchorSnippet ||
          extractBestMatchingSnippet(chunk.content, searchQuery, 140),
      };
      citationMap.set(key, citation);
    }
    const title = docTitleMap.get(docId) || "Document";
    numberedExcerpts.push(
      `--- [${citation.index}] Doc: "${title}" | ${chunk.unitLabel}${chunk.heading ? ` | ${chunk.heading}` : ""} ---\n${chunk.content}`
    );
  }
  const candidates = Array.from(citationMap.values());

  const numberedContextBlock = truncateByBudget(
    numberedExcerpts.join("\n\n"),
    16_000
  );

  const citations = candidates.filter(c => numberedContextBlock.includes("--- [" + c.index + "] Doc:"));
  const profileBlock = buildLearnerProfilePrompt(
    getLearnerProfile(),
    parsed.locale
  );

  const docCatalog = course.documents
    .filter((d) => targetDocIds.includes(d.id))
    .map((d) => `- "${d.title}" (${d.role}, ${d.totalUnits} units)`)
    .join("\n");

  const basePrompt = buildCourseChatSystemPrompt({
    courseTitle: course.title,
    locale: parsed.locale,
    mode: parsed.mode,
    profileBlock,
    docCatalog,
    numberedContextBlock,
  });

  const systemPrompt=(course.notebookConfig?.strictGrounding===false?basePrompt.replace("Ground every factual claim strictly in the numbered excerpts above.","Distinguish background knowledge from cited evidence."):basePrompt)+"\n"+notebookInstructions(course.notebookConfig);
  let savedUserMessageId: string | null = null;
  if (parsed.sessionId) {
    savedUserMessageId = saveCourseChatMessage({
      courseId,
      sessionId: parsed.sessionId,
      role: "user",
      content: parsed.message,
      autoTitleFromUserText: parsed.message,
    });
  }

  const messages: ModelMessage[] = [
    ...parsed.history.slice(-10).map((m) => ({
      role: m.role,
      content: m.content.slice(0, 4000),
    })),
    { role: "user", content: parsed.message },
  ];

  let streamedText = "";
  let persisted = false;
  const persistAssistantMessage = (text: string) => {
    if (persisted || !parsed.sessionId || !text.trim()) return;
    persisted = true;
    try {
      saveCourseChatMessage({
        courseId,
        sessionId: parsed.sessionId,
        role: "assistant",
        content: text,
        followups:followups(text,citations,parsed.locale),
        citations,
      });
    } catch {
      // Do not break stream completion if persistence fails
    }
  };

  const model = createLanguageModelFromConfig(providerCfg);
  const callParams = buildGenerationCallParams(providerCfg);
  const effectiveSignal = providerCfg.options?.timeoutMs
    ? combineAbortSignals(abortSignal, getEffectiveTimeoutMs(providerCfg, 90_000))
    : abortSignal;
  const result = streamText({
    maxRetries: 0,
    model,
    system: applyModelSystemPrefix(systemPrompt, providerCfg),
    messages,
    ...callParams,
    maxOutputTokens: getEffectiveMaxTokens(providerCfg, providerCfg.maxTokens),
    abortSignal: effectiveSignal,
    onChunk: ({ chunk }) => {
      if (chunk.type === "text-delta") {
        streamedText += chunk.text;
      }
    },
    onAbort: () => {
      if (streamedText.trim().length >= 16) {
        persistAssistantMessage(streamedText);
      }
    },
    onError: ({ error }) => {
      console.warn(
        "[PageWise Course Chat Stream Error]",
        error instanceof Error ? error.message : error
      );
      if (!streamedText.trim() && savedUserMessageId && !persisted) {
        const orphanId = savedUserMessageId;
        savedUserMessageId = null;
        try {
          const db = getDb();
          db.delete(schema.courseChatMessages)
            .where(eq(schema.courseChatMessages.id, orphanId))
            .run();
        } catch {
          // Ignore cleanup errors for orphaned user message
        }
      }
    },
    onFinish: ({ text }) => {
      persistAssistantMessage(text || streamedText);
    },
  });

  const response = result.toTextStreamResponse();
  response.headers.set(
    "X-Pagewise-Citations",
    encodeCrossDocCitationsHeader(citations)
  );
  return response;
}

export {findRelatedConceptsAcrossDocs} from "./related-concepts";
