import { NextResponse } from "next/server";
import { streamText } from "ai";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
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

const DEFAULT_SESSION_TITLES = new Set([
  "Cuộc trò chuyện mới",
  "New chat",
  "Hỏi đáp chính",
  "Main Chat",
]);

const chatSchema = z.object({
  documentId: z.string().min(1),
  sessionId: z.string().min(1),
  message: z.string().min(1).max(8000),
  scope: z.enum(["selection", "unit", "book"]).optional().default("book"),
  mode: z
    .enum(["standard", "socratic", "intuitive", "exam"])
    .optional()
    .default("standard"),
  currentUnit: z.number().int().min(1).optional().default(1),
  selectedText: z.string().max(4000).optional(),
  selectedUnitLabel: z.string().max(100).optional(),
  includeNotes: z.boolean().optional().default(false),
  regenerate: z.boolean().optional().default(false),
  providerId: z.string().optional(),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

function buildTutorModeInstruction(
  mode: "standard" | "socratic" | "intuitive" | "exam",
  locale: "vi" | "en"
): string {
  if (locale === "vi") {
    switch (mode) {
      case "socratic":
        return `\nCHẾ ĐỘ GIA SƯ SOCRATIC: Không đưa toàn bộ đáp án hoàn chỉnh ngay lập tức. Hãy nêu 1 gợi ý/manh mối ngắn bám sát tài liệu kèm trích dẫn, sau đó đặt 1–2 câu hỏi gợi mở sắc sảo để dẫn dắt người học tự suy luận ra bản chất.`;
      case "intuitive":
        return `\nCHẾ ĐỘ TRỰC QUAN & VÍ DỤ ĐỜI THƯỜNG: Ưu tiên xây dựng trực giác (mental model) trước công thức/định nghĩa khô khan. Dùng phép ẩn dụ đời thường hoặc ví dụ cụ thể từng bước, rồi mới nối lại về thuật ngữ chính xác trong tài liệu.`;
      case "exam":
        return `\nCHẾ ĐỘ ÔN THI & PHÂN TÍCH SÂU: Tập trung vào các luận điểm cốt lõi dễ ra thi, so sánh phân biệt các khái niệm dễ nhầm lẫn, chỉ rõ điều kiện áp dụng/ngoại lệ, và kết thúc bằng 1 câu hỏi tự kiểm tra nhanh (Mini Check).`;
      case "standard":
      default:
        return "";
    }
  }

  switch (mode) {
    case "socratic":
      return `\nSOCRATIC TUTOR MODE: Do not hand over the full answer immediately. Provide a brief grounded clue with citations, then ask 1–2 probing questions that lead the learner to derive the insight themselves.`;
    case "intuitive":
      return `\nINTUITIVE & ANALOGY MODE: Build intuition and mental models first using concrete everyday analogies and step-by-step worked examples, then connect back to the document's exact terminology.`;
    case "exam":
      return `\nEXAM & DEEP-DIVE MODE: Emphasize high-yield testable concepts, key distinctions and common misconceptions/traps, boundary conditions, and end with a 1-question quick self-check.`;
    case "standard":
    default:
      return "";
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = chatSchema.parse(body);

    const providerCfg = getActiveChatProvider(parsed.providerId);
    if (!providerCfg) {
      return NextResponse.json(
        {
          error:
            parsed.locale === "vi"
              ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm API Key hoặc Custom Base URL."
              : "No AI Provider configured. Please add one in Settings.",
        },
        { status: 400 }
      );
    }

    const db = getDb();
    const doc = db
      .select()
      .from(schema.documents)
      .where(eq(schema.documents.id, parsed.documentId))
      .get();
    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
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
      // Remove the trailing assistant message if present so we regenerate cleanly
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
          .set({
            title: autoTitle,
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
    }

    const priorHistory = existingRows.slice(0, -1).map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    }));

    // Multi-turn query rewrite for whole-book RAG when conversation has history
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

    // Gather grounded context chunks with neighbor expansion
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
      const unitChunks = getChunksForUnit(doc.id, parsed.currentUnit).slice(0, 3);
      contextChunks = unitChunks;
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
    const modeInstruction = buildTutorModeInstruction(parsed.mode, parsed.locale);

    const systemPrompt =
      parsed.locale === "vi"
        ? `Bạn là PageWise — gia sư học sâu chuyên nghiệp từ sách và tài liệu.
Tài liệu hiện tại: "${doc.title}"${doc.author ? ` (Tác giả: ${doc.author})` : ""}.
Hãy trả lời chính xác, rõ ràng, có cấu trúc bằng Markdown (hỗ trợ LaTeX $...$ và bảng/code block) và bám sát ngữ cảnh tài liệu được cung cấp. Nếu tài liệu không đề cập trực tiếp tới một chi tiết nào đó, hãy nói rõ phần nào lấy từ sách và phần nào là kiến thức nền mở rộng.
QUY TẮC TRÍCH DẪN BẮT BUỘC: Khi nhắc tới thông tin lấy từ ngữ cảnh, chèn thẻ trích dẫn chính xác dạng [[unit:SỐ|NHÃN]] ngay sau ý đó (ví dụ: [[unit:12|Trang 12]] hoặc [[unit:3|Slide 3]]). Không bịa đặt số trang.${modeInstruction}

${learnerProfileBlock}${tocBlock}

NGỮ CẢNH TÀI LIỆU:
${contextBlock || "(Không có đoạn trích phù hợp trong chỉ mục)"}${selectionBlock}${userNotesBlock}`
        : `You are PageWise — an expert deep-study tutor grounded in books and documents.
Current document: "${doc.title}"${doc.author ? ` by ${doc.author}` : ""}.
Answer clearly, accurately, and cleanly in Markdown (LaTeX math $...$, tables, code blocks supported). If a detail is not directly in the excerpts, explicitly distinguish what comes from the book versus general background knowledge.
MANDATORY CITATION FORMAT: Whenever referencing information from context, insert an exact citation tag [[unit:NUMBER|LABEL]] (e.g., [[unit:12|Trang 12]] or [[unit:3|Slide 3]]). Never fabricate page numbers.${modeInstruction}

${learnerProfileBlock}${tocBlock}

DOCUMENT CONTEXT:
${contextBlock || "(No matching excerpts found)"}${selectionBlock}${userNotesBlock}`;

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
      abortSignal: req.signal,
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
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to generate AI response";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
