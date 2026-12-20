import {
  stepCountIs,
  streamText,
  type LanguageModel,
  type ModelMessage,
  type ToolSet,
} from "ai";
import { draftNoteFromReply } from "./note-fallback";
import { DsmlTextStreamFilter } from "./dsml";
import { isDuplicateActionCard, recoverDsmlFromText } from "./dsml-recovery";
import { createId } from "@/lib/utils";
import type { ResolvedProviderConfig } from "@/lib/ai/provider-factory";
import type {
  ChatActionCardPart,
  ChatCitation,
  ChatCodeExecutionPart,
  ChatMessageMeta,
  ChatMessagePart,
  ChatStreamEvent,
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

const TOOL_LABELS_VI: Record<string, string> = {
  read_document_units: "Đọc nội dung trang tài liệu",
  search_document_exact: "Tìm kiếm chính xác trong tài liệu",
  search_document_semantic: "Tra cứu ngữ nghĩa toàn tài liệu",
  get_document_outline: "Đọc mục lục tài liệu",
  read_user_annotations: "Đọc ghi chú & highlight của bạn",
  navigate_viewer_to_passage: "Điều hướng tới đoạn trích trên trang",
  search_user_notes: "Tìm ghi chú",
  read_user_note: "Đọc ghi chú",
  search_library_documents: "Tìm kiếm thư viện",
  read_document_excerpt: "Đọc đoạn trích tài liệu",
  list_courses: "Liệt kê khóa học",
  inspect_note_vault: "Xem thư mục và liên kết",
  search_highlights: "Tìm đoạn tô sáng",
  read_note_canvas: "Đọc Canvas",
  read_daily_note: "Đọc nhật ký theo ngày",
  propose_update_note: "Soạn bản sửa ghi chú",
  propose_delete_note: "Soạn đề xuất xóa ghi chú",
  propose_daily_note: "Soạn nhật ký học tập",
  propose_create_folder: "Đề xuất thư mục",
  propose_update_folder: "Đề xuất sửa thư mục",
  propose_delete_folder: "Đề xuất xóa thư mục",
  propose_create_canvas: "Soạn Canvas",
  propose_update_canvas: "Soạn bản sửa Canvas",
  propose_delete_canvas: "Soạn đề xuất xóa Canvas",
  propose_create_note: "Soạn đề xuất ghi chú",
  propose_create_flashcards: "Soạn đề xuất thẻ ghi nhớ",
  propose_create_bookmark: "Soạn đề xuất đánh dấu trang",
  propose_create_highlight_note: "Soạn đề xuất highlight",
  search_flashcards: "Tìm kiếm thẻ Flashcard",
  get_flashcard_stats: "Kiểm tra thống kê FSRS",
  propose_update_flashcard: "Soạn đề xuất sửa Flashcard",
  propose_delete_flashcard: "Soạn đề xuất xóa Flashcard",
  list_quizzes_and_attempts: "Đọc bài kiểm tra & lịch sử làm bài",
  propose_create_quiz: "Soạn đề xuất bài kiểm tra",
  read_document_summaries: "Đọc tóm tắt & Mindmap đã lưu",
  propose_create_summary: "Soạn đề xuất tóm tắt / Mindmap",
  get_study_progress_and_mastery: "Xem tiến độ học tập & điểm yếu",
  open_studio_tab: "Mở tab Studio",
  open_note_in_studio: "Mở ghi chú trong Studio",
  launch_remedial_quiz: "Khởi chạy Quiz củng cố",
  start_flashcard_review: "Bắt đầu ôn tập Flashcard",
  search_workspace_library: "Tra cứu chéo thư viện PageWise",
  inspect_document_details: "Kiểm tra chi tiết tài liệu",
  search_other_document_exact: "Tìm kiếm chính xác tài liệu khác",
  inspect_course_details: "Xem chi tiết khóa học",
  read_course_studio_item: "Đọc mục Course Studio",
  propose_update_highlight: "Soạn đề xuất sửa Highlight",
  propose_delete_highlight: "Soạn đề xuất xóa Highlight",
  propose_update_document_metadata: "Soạn đề xuất phân loại tài liệu",
  propose_update_learner_profile: "Soạn đề xuất cập nhật hồ sơ học tập",
  propose_create_course_studio_item: "Soạn đề xuất lưu vào Course Studio",
  fetch_web_url: "Truy cập & đọc trang web",
  google_search: "Tìm kiếm Google",
  web_search: "Tìm kiếm Web",
  url_context: "Đọc ngữ cảnh URL",
  web_fetch: "Đọc trang web",
  code_execution: "Chạy mã trong Sandbox",
  code_interpreter: "Chạy mã Python Sandbox",
};

const TOOL_LABELS_EN: Record<string, string> = {
  read_document_units: "Reading document pages",
  search_document_exact: "Exact search in document",
  search_document_semantic: "Semantic search across document",
  get_document_outline: "Reading document outline",
  read_user_annotations: "Reading your notes & highlights",
  navigate_viewer_to_passage: "Navigating to passage",
  search_user_notes: "Searching notes",
  read_user_note: "Reading a note",
  search_library_documents: "Searching library",
  read_document_excerpt: "Reading document excerpt",
  list_courses: "Listing courses",
  inspect_note_vault: "Inspecting folders and links",
  search_highlights: "Searching highlights",
  read_note_canvas: "Reading canvas",
  read_daily_note: "Reading daily journal",
  propose_update_note: "Drafting note edits",
  propose_delete_note: "Drafting note deletion",
  propose_daily_note: "Drafting a journal entry",
  propose_create_folder: "Proposing a folder",
  propose_update_folder: "Proposing folder changes",
  propose_delete_folder: "Proposing folder deletion",
  propose_create_canvas: "Drafting a canvas",
  propose_update_canvas: "Drafting canvas edits",
  propose_delete_canvas: "Proposing canvas deletion",
  propose_create_note: "Drafting note card",
  propose_create_flashcards: "Drafting flashcard set",
  search_flashcards: "Searching flashcards",
  get_flashcard_stats: "Checking FSRS flashcard stats",
  propose_update_flashcard: "Drafting flashcard update",
  propose_delete_flashcard: "Drafting flashcard deletion",
  list_quizzes_and_attempts: "Inspecting quizzes & attempts",
  propose_create_quiz: "Drafting quiz proposal",
  read_document_summaries: "Reading saved summaries & mindmaps",
  propose_create_summary: "Drafting summary / mindmap",
  get_study_progress_and_mastery: "Checking mastery & study logs",
  open_studio_tab: "Opening Studio tab",
  open_note_in_studio: "Opening note in Studio",
  launch_remedial_quiz: "Launching remedial quiz",
  start_flashcard_review: "Starting flashcard review",
  search_workspace_library: "Searching PageWise library",
  inspect_document_details: "Inspecting document details",
  search_other_document_exact: "Exact search in document",
  inspect_course_details: "Inspecting course details",
  read_course_studio_item: "Reading Course Studio item",
  propose_update_highlight: "Drafting highlight update",
  propose_delete_highlight: "Drafting highlight deletion",
  propose_update_document_metadata: "Drafting document organization",
  propose_update_learner_profile: "Drafting learner profile update",
  propose_create_course_studio_item: "Drafting Course Studio item",
  propose_create_bookmark: "Drafting bookmark",
  propose_create_highlight_note: "Drafting highlight",
  fetch_web_url: "Fetching web page",
  google_search: "Google Search",
  web_search: "Web Search",
  url_context: "Reading URL context",
  web_fetch: "Fetching web page",
  code_execution: "Running code sandbox",
  code_interpreter: "Running Python sandbox",
};

function getToolLabel(toolName: string, locale: "vi" | "en"): string {
  const dict = locale === "vi" ? TOOL_LABELS_VI : TOOL_LABELS_EN;
  return dict[toolName] || toolName;
}

function summarizeToolOutput(
  toolName: string,
  output: unknown,
  locale: "vi" | "en"
): string {
  if (!output || typeof output !== "object") {
    return typeof output === "string" ? output.slice(0, 140) : "";
  }
  const obj = output as Record<string, unknown>;
  if (typeof obj.summary === "string" && obj.summary.trim()) {
    return obj.summary.slice(0, 160);
  }
  if (typeof obj.error === "string" && obj.error.trim()) {
    return obj.error.slice(0, 160);
  }
  if (toolName === "fetch_web_url" && typeof obj.title === "string") {
    return obj.title.slice(0, 140);
  }
  if (Array.isArray(obj.hits)) {
    return locale === "vi"
      ? `Tìm thấy ${obj.hits.length} kết quả`
      : `Found ${obj.hits.length} matches`;
  }
  if (Array.isArray(obj.units)) {
    return locale === "vi"
      ? `Đã đọc ${obj.units.length} trang/mục`
      : `Read ${obj.units.length} unit(s)`;
  }
  return locale === "vi" ? "Hoàn tất" : "Completed";
}

function tryExtractCodeExecution(
  toolName: string,
  input: unknown,
  output: unknown,
  id: string
): ChatCodeExecutionPart | null {
  const isCodeTool =
    toolName === "code_execution" || toolName === "code_interpreter";
  if (!isCodeTool) return null;

  const inObj = (input && typeof input === "object" ? input : {}) as Record<
    string,
    unknown
  >;
  const outObj = (output && typeof output === "object" ? output : {}) as Record<
    string,
    unknown
  >;

  const code =
    (typeof inObj.code === "string" && inObj.code) ||
    (typeof inObj.command === "string" && inObj.command) ||
    (typeof outObj.code === "string" && outObj.code) ||
    "";
  const stdout =
    (typeof outObj.stdout === "string" && outObj.stdout) ||
    (typeof outObj.output === "string" && outObj.output) ||
    (Array.isArray(outObj.outputs)
      ? outObj.outputs
          .map((item) => {
            if (typeof item === "string") return item;
            if (item && typeof item === "object" && "logs" in item) {
              return String((item as { logs?: unknown }).logs ?? "");
            }
            return JSON.stringify(item);
          })
          .filter(Boolean)
          .join("\n")
      : "");
  const stderr =
    (typeof outObj.stderr === "string" && outObj.stderr) ||
    (typeof outObj.error === "string" && outObj.error) ||
    "";

  if (!code && !stdout && !stderr) return null;

  return {
    type: "code-execution",
    id,
    language:
      typeof inObj.language === "string" && inObj.language
        ? inObj.language.toLowerCase()
        : typeof outObj.language === "string" && outObj.language
          ? outObj.language.toLowerCase()
          : "python",
    code,
    stdout: stdout || undefined,
    stderr: stderr || undefined,
    outcome: stderr ? "error" : "ok",
  };
}

function formatToolOutputPreview(output: unknown): string | undefined {
  if (!output) return undefined;
  if (typeof output === "string") {
    const trimmed = output.trim();
    return trimmed ? trimmed.slice(0, 420) : undefined;
  }
  if (typeof output !== "object") return undefined;
  const obj = output as Record<string, unknown>;
  if (typeof obj.error === "string" && obj.error.trim()) {
    return obj.error.trim().slice(0, 420);
  }
  if (Array.isArray(obj.hits) && obj.hits.length > 0) {
    const lines = obj.hits.slice(0, 4).map((h) => {
      if (!h || typeof h !== "object") return String(h);
      const rec = h as Record<string, unknown>;
      const title =
        typeof rec.title === "string"
          ? rec.title
          : typeof rec.unitLabel === "string"
            ? rec.unitLabel
            : "";
      const snip =
        typeof rec.snippet === "string"
          ? rec.snippet
          : typeof rec.content === "string"
            ? rec.content
            : "";
      return [title, snip.slice(0, 110)].filter(Boolean).join(" — ");
    });
    return lines.join("\n").slice(0, 420);
  }
  if (Array.isArray(obj.units) && obj.units.length > 0) {
    const lines = obj.units.slice(0, 3).map((u) => {
      if (!u || typeof u !== "object") return String(u);
      const rec = u as Record<string, unknown>;
      const label = typeof rec.unitLabel === "string" ? rec.unitLabel : `Unit ${rec.unitIndex ?? ""}`;
      const text = typeof rec.text === "string" ? rec.text.slice(0, 120) : "";
      return `${label}: ${text}`;
    });
    return lines.join("\n").slice(0, 420);
  }
  if (typeof obj.content === "string" && obj.content.trim()) {
    return obj.content.trim().slice(0, 360);
  }
  return undefined;
}

function buildFinalParts(state: {
  timelineParts: ChatMessagePart[];
  reasoningText: string;
  reasoningDurationMs?: number;
  toolParts: ChatToolInvocationPart[];
  codeParts: ChatCodeExecutionPart[];
  sources: ChatWebSource[];
  searchQueries: string[];
  actionCards: ChatActionCardPart[];
}): ChatMessagePart[] {
  // When fullStream populated chronological timelineParts, preserve the exact
  // interleaved step order (reasoning -> tool -> text -> reasoning -> tool -> text).
  if (state.timelineParts.length > 0) {
    const out: ChatMessagePart[] = state.timelineParts.map((part) => {
      if (
        part.type === "reasoning" &&
        part.durationMs === undefined &&
        state.reasoningDurationMs !== undefined
      ) {
        return { ...part, durationMs: state.reasoningDurationMs };
      }
      return part;
    });
    const existingToolIds = new Set(
      out.filter((p) => p.type === "tool-invocation").map((p) => p.id)
    );
    for (const t of state.toolParts) {
      if (!existingToolIds.has(t.id)) out.push(t);
    }
    const existingCodeIds = new Set(
      out.filter((p) => p.type === "code-execution").map((p) => p.id)
    );
    for (const c of state.codeParts) {
      if (!existingCodeIds.has(c.id)) out.push(c);
    }
    if (state.sources.length > 0 || state.searchQueries.length > 0) {
      out.push({
        type: "sources",
        sources: state.sources,
        searchQueries:
          state.searchQueries.length > 0 ? state.searchQueries : undefined,
      });
    }
    const existingCardIds = new Set(
      out.filter((p) => p.type === "action-card").map((p) => p.id)
    );
    for (const a of state.actionCards) {
      if (!existingCardIds.has(a.id)) out.push(a);
    }
    return out;
  }

  const parts: ChatMessagePart[] = [];
  if (state.reasoningText.trim()) {
    parts.push({
      type: "reasoning",
      text: state.reasoningText.trim(),
      durationMs: state.reasoningDurationMs,
    });
  }
  for (const t of state.toolParts) parts.push(t);
  for (const c of state.codeParts) parts.push(c);
  if (state.sources.length > 0 || state.searchQueries.length > 0) {
    parts.push({
      type: "sources",
      sources: state.sources,
      searchQueries:
        state.searchQueries.length > 0 ? state.searchQueries : undefined,
    });
  }
  for (const a of state.actionCards) parts.push(a);
  return parts;
}

export function runChatStream(args: StreamRunnerArgs): Response {
  const startedAt = Date.now();
  let firstTokenAt: number | null = null;
  let reasoningStartedAt: number | null = null;
  let reasoningEndedAt: number | null = null;
  let streamErrored = false;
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
  let sawToolSinceLastText = false;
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

  function collectCard(callId: string, output: unknown, stepIdx = currentStepIndex) {
    if (!output || typeof output !== "object" || !("__pwActionCard" in output)) return;
    const data = output.__pwActionCard;
    if (!data || typeof data !== "object") return;
    const existing = cardsByCall.get(callId);
    if (existing) return existing;
    const card: ChatActionCardPart = {
      type: "action-card", id: createId("act"), status: "pending",
      data: data as ChatActionCardPart["data"],
      stepIndex: stepIdx,
    };
    cardsByCall.set(callId, card);
    actionCards.push(card);
    timelineParts.push(card);
    return card;
  }
  let fallback: ChatActionCardPart | null = null;
  const warnings = [...args.initialWarnings];

  let latestMeta: ChatMessageMeta = {
    model: args.providerCfg.model,
    providerName: args.providerCfg.name,
    providerType: args.providerCfg.providerType,
    warnings: warnings.length > 0 ? warnings : undefined,
  };

  const hasTools = args.tools && Object.keys(args.tools).length > 0;

  const result = streamText({
    model: args.model,
    system: args.system,
    messages: args.messages,
    ...(args.callParams as Record<string, unknown>),
    ...(hasTools
      ? {
          tools: args.tools,
          stopWhen: stepCountIs(args.maxSteps ?? 5),
        }
      : {}),
    maxOutputTokens: args.maxOutputTokens,
    abortSignal: args.abortSignal,
    onChunk: ({ chunk }) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const c = chunk as any;
      if (chunk.type === "tool-result" && !chunk.preliminary) {
        collectCard(chunk.toolCallId, chunk.output);
      } else if (chunk.type === "text-delta") {
        const delta = c.text ?? c.delta ?? "";
        if (!delta) return;
        if (firstTokenAt === null) firstTokenAt = Date.now();
        if (reasoningStartedAt !== null && reasoningEndedAt === null) {
          reasoningEndedAt = Date.now();
        }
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
      const partial =
        streamedText.trim() ||
        steps
          .map((s) => s.text || "")
          .join("")
          .trim();
      const minChars = args.minAbortPersistChars ?? 16;
      if (partial.length >= minChars || actionCards.length) {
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
      } else if (event.finishReason === "tool-calls" && actionCards.length === 0) {
        appendedNotice = finalText.trim()
          ? `\n\n${incompleteNotice}`
          : incompleteNotice;
        finalText = finalText.trim()
          ? `${finalText.trim()}\n\n${incompleteNotice}`
          : incompleteNotice;
        incompleteFallback = true;
      } else if (
        event.finishReason === "length" &&
        actionCards.length === 0
      ) {
        appendedNotice = finalText.trim()
          ? `\n\n${lengthNotice}`
          : lengthNotice;
        finalText = finalText.trim()
          ? `${finalText.trim()}\n\n${lengthNotice}`
          : lengthNotice;
        incompleteFallback = true;
      } else if (
        !finalText.trim() &&
        actionCards.length === 0 &&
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
      if (finalText.trim() || finalParts.length > 0) {
        args.onPersistAssistant({
          text: finalText,
          citations: finalCitations,
          parts: finalParts,
          meta: latestMeta,
        });
        assistantPersisted = true;
      } else if (streamErrored || event.finishReason === "error") {
        // Clean up only at the terminal point. Doing this in onError is unsafe:
        // a tool step can have completed and onFinish may still persist an
        // assistant reply after the error callback.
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

      emit({
        type: "meta",
        messageId: args.assistantId,
        userMessageId: args.userMessageId,
        sessionTitle: args.resolvedSessionTitle || undefined,
        model: args.providerCfg.model,
        providerName: args.providerCfg.name,
      });

      for (const w of warnings) {
        emit({ type: "warning", message: w });
      }

      if (args.initialCitations.length > 0) {
        emit({ type: "citations", citations: args.initialCitations });
      }

      try {
        let sawAnyStartStep = false;
        for await (const rawPart of result.fullStream) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const part = rawPart as any;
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
                if (
                  sawToolSinceLastText &&
                  streamedText.trim().length > 0 &&
                  !streamedText.endsWith("\n")
                ) {
                  sawToolSinceLastText = false;
                  streamedText += "\n\n";
                  emit({
                    type: "text-delta",
                    text: "\n\n",
                    stepIndex: currentStepIndex,
                  });
                } else {
                  sawToolSinceLastText = false;
                }
                textFilter.push(delta, (text) => {
                  appendTimelineText(text, currentStepIndex);
                  emit({
                    type: "text-delta",
                    text,
                    stepIndex: currentStepIndex,
                  });
                });
              }
              break;
            }
            case "tool-call": {
              sawToolSinceLastText = true;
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
              sawToolSinceLastText = true;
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
        textFilter.flush((text) => {
          appendTimelineText(text, currentStepIndex);
          emit({ type: "text-delta", text, stepIndex: currentStepIndex });
        });

        // Never emit `done` before onFinish has persisted the final assistant
        // message; the client immediately re-reads the session on completion.
        await Promise.race([
          finishPromise,
          new Promise<void>((resolve) => {
            const timer = setTimeout(resolve, 3_000);
            if (typeof timer.unref === "function") timer.unref();
          }),
        ]);
        if (streamErrored && !assistantPersisted) cleanupFailedUser();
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
          if (finalCitations.length > 0) {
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
