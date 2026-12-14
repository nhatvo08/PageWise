import { streamText } from "ai";
import { asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import {
  createLanguageModelFromConfig,
  getActiveChatProvider,
} from "@/lib/ai/provider-factory";
import {
  formatTocOutline,
  getChunksForUnit,
  hybridRetrieve,
  rewriteQueryWithHistory,
  type RetrievedChunk,
} from "@/lib/ai/retrieval";
import {
  buildLearnerProfilePrompt,
  getLearnerProfile,
} from "@/lib/ai/learner-profile";
import { ApiError } from "@/shared/api/route-handler";
import type { ChatRequestInput } from "./schemas";
import { buildChatSystemPrompt } from "./prompts";

const DEFAULT_SESSION_TITLES = new Set([
  "Cuộc trò chuyện mới",
  "New chat",
  "Hỏi đáp chính",
  "Main Chat",
]);

export async function streamChatReply(
  parsed: ChatRequestInput,
  abortSignal?: AbortSignal
): Promise<Response> {
  const providerCfg = getActiveChatProvider(parsed.providerId);
  if (!providerCfg) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm API Key hoặc Custom Base URL."
        : "No AI Provider configured. Please add one in Settings."
    );
  }

  const db = getDb();
  const doc = db
    .select()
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

  const existingRows = db
    .select()
    .from(schema.chatMessages)
    .where(eq(schema.chatMessages.sessionId, parsed.sessionId))
    .orderBy(asc(schema.chatMessages.createdAt))
    .all();

  let resolvedSessionTitle = sessionRow?.title || "";
  const now = Date.now();
  if (parsed.regenerate) {
    const last = existingRows[existingRows.length - 1];
    if (last && last.role === "assistant") {
      db.delete(schema.chatMessages)
        .where(eq(schema.chatMessages.id, last.id))
        .run();
      existingRows.pop();
    }
    db.update(schema.chatSessions)
      .set({ mode: parsed.mode, updatedAt: now })
      .where(eq(schema.chatSessions.id, parsed.sessionId))
      .run();
  } else {
    const userMsgId = createId("msg");
    db.insert(schema.chatMessages)
      .values({
        id: userMsgId,
        sessionId: parsed.sessionId,
        role: "user",
        content: parsed.message,
        contextSnippet: parsed.selectedText?.slice(0, 500) || null,
        citationsJson: "[]",
        createdAt: now,
      })
      .run();

    existingRows.push({
      id: userMsgId,
      sessionId: parsed.sessionId,
      role: "user",
      content: parsed.message,
      contextSnippet: parsed.selectedText?.slice(0, 500) || null,
      citationsJson: "[]",
      createdAt: now,
    });

    const shouldAutoTitle =
      existingRows.length === 1 &&
      (!sessionRow ||
        !sessionRow.title.trim() ||
        DEFAULT_SESSION_TITLES.has(sessionRow.title.trim()));

    if (shouldAutoTitle) {
      const autoTitle = parsed.message.slice(0, 60);
      resolvedSessionTitle = autoTitle;
      db.update(schema.chatSessions)
        .set({ title: autoTitle, mode: parsed.mode, updatedAt: now })
        .where(eq(schema.chatSessions.id, parsed.sessionId))
        .run();
    } else {
      db.update(schema.chatSessions)
        .set({ mode: parsed.mode, updatedAt: now })
        .where(eq(schema.chatSessions.id, parsed.sessionId))
        .run();
    }
  }

  const priorHistory = existingRows.slice(0, -1).map((m) => ({
    role: m.role as "user" | "assistant",
    content: m.content,
  }));

  let searchQuery = parsed.message;
  if (parsed.scope === "book" && priorHistory.length >= 2) {
    searchQuery = await rewriteQueryWithHistory({
      message: parsed.message,
      history: priorHistory,
      documentTitle: doc.title,
      locale: parsed.locale,
      providerId: parsed.providerId,
    });
  }

  let contextChunks: RetrievedChunk[] = [];
  if (parsed.scope === "unit") {
    contextChunks = getChunksForUnit(doc.id, parsed.currentUnit);
    if (contextChunks.length === 0) {
      contextChunks = await hybridRetrieve(doc.id, searchQuery, 5, {
        expandNeighbors: true,
        maxWithNeighbors: 7,
      });
    }
  } else if (parsed.scope === "selection") {
    contextChunks = getChunksForUnit(doc.id, parsed.currentUnit).slice(0, 3);
  } else {
    contextChunks = await hybridRetrieve(doc.id, searchQuery, 6, {
      expandNeighbors: true,
      maxWithNeighbors: 9,
    });
  }

  const citations = contextChunks.map((c) => ({
    unitIndex: c.unitIndex,
    unitLabel: c.unitLabel,
    heading: c.heading || "",
    snippet: c.content.slice(0, 340),
  }));

  const uniqueCitations = Array.from(
    new Map(citations.map((c) => [c.unitIndex, c])).values()
  );

  const contextBlock = contextChunks
    .map(
      (c) =>
        `--- [${c.unitLabel}] (unitIndex=${c.unitIndex}${c.heading ? `, heading="${c.heading}"` : ""}) ---\n${c.content}`
    )
    .join("\n\n")
    .slice(0, 15000);

  const tocOutline = formatTocOutline(doc.tocJson, 22);
  const tocBlock = tocOutline
    ? parsed.locale === "vi"
      ? `\n\nCẤU TRÚC MỤC LỤC TÀI LIỆU (tham khảo tổng quan):\n${tocOutline}`
      : `\n\nDOCUMENT OUTLINE (for structural orientation):\n${tocOutline}`
    : "";

  const selectionBlock = parsed.selectedText
    ? `\n\n[Đoạn văn bản người dùng đang bôi đen tại ${parsed.selectedUnitLabel || `Mục ${parsed.currentUnit}`}]:\n"""\n${parsed.selectedText}\n"""`
    : "";

  let userNotesBlock = "";
  if (parsed.includeNotes) {
    const noteRows = db
      .select()
      .from(schema.notes)
      .where(eq(schema.notes.documentId, doc.id))
      .orderBy(desc(schema.notes.isPinned), desc(schema.notes.updatedAt))
      .all();

    const highlightRows = db
      .select()
      .from(schema.highlights)
      .where(eq(schema.highlights.documentId, doc.id))
      .orderBy(desc(schema.highlights.updatedAt))
      .all();

    const noteLines: string[] = [];
    for (const n of noteRows.slice(0, 12)) {
      const loc = n.unitLabel ? ` (${n.unitLabel})` : "";
      const heading = n.title ? `${n.title}${loc}` : `Ghi chú${loc}`;
      noteLines.push(`- [${heading}]: ${n.content.slice(0, 500)}`);
    }
    for (const h of highlightRows.filter((x) => x.note.trim()).slice(0, 8)) {
      noteLines.push(
        `- [Highlight ${h.unitLabel}]: "${h.selectedText.slice(0, 180)}" → Ghi chú: ${h.note.slice(0, 250)}`
      );
    }
    if (noteLines.length > 0) {
      const joined = noteLines.join("\n").slice(0, 3800);
      userNotesBlock =
        parsed.locale === "vi"
          ? `\n\nGHI CHÚ CÁ NHÂN CỦA NGƯỜI HỌC (hãy tham khảo để liên hệ hoặc nhẹ nhàng điều chỉnh hiểu nhầm nếu có):\n${joined}`
          : `\n\nLEARNER'S PERSONAL NOTES (connect to their notes or gently clarify misconceptions):\n${joined}`;
    }
  }

  const learnerProfileBlock = buildLearnerProfilePrompt(
    getLearnerProfile(),
    parsed.locale
  );

  const systemPrompt = buildChatSystemPrompt({
    locale: parsed.locale,
    docTitle: doc.title,
    docAuthor: doc.author || "",
    mode: parsed.mode,
    learnerProfileBlock,
    tocBlock,
    contextBlock,
    selectionBlock,
    userNotesBlock,
  });

  const recentHistory = existingRows.slice(-12).map((m) => ({
    role: m.role as "user" | "assistant",
    content: m.content,
  }));

  const model = createLanguageModelFromConfig(providerCfg);
  const result = streamText({
    model,
    system: systemPrompt,
    messages: recentHistory,
    temperature: providerCfg.temperature,
    maxOutputTokens: providerCfg.maxTokens,
    abortSignal,
    onFinish: ({ text }) => {
      if (!text.trim()) return;
      const assistantId = createId("msg");
      db.insert(schema.chatMessages)
        .values({
          id: assistantId,
          sessionId: parsed.sessionId,
          role: "assistant",
          content: text,
          citationsJson: JSON.stringify(uniqueCitations),
          createdAt: Date.now(),
        })
        .run();
    },
  });

  const response = result.toTextStreamResponse();
  response.headers.set(
    "X-Pagewise-Citations",
    encodeURIComponent(JSON.stringify(uniqueCitations))
  );
  if (resolvedSessionTitle) {
    response.headers.set(
      "X-Pagewise-Session-Title",
      encodeURIComponent(resolvedSessionTitle)
    );
  }
  return response;
}
