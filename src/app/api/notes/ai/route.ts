import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { generateText } from "ai";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import { createInitialFsrsState } from "@/lib/learning/fsrs";
import { hasClozeSyntax } from "@/lib/learning/cloze";
import {
  createLanguageModelFromConfig,
  getActiveChatProvider,
  getActiveFastProvider,
} from "@/lib/ai/provider-factory";
import {
  getChunksForUnit,
  hybridRetrieve,
  type RetrievedChunk,
} from "@/lib/ai/retrieval";
import { generateStructuredJson } from "@/lib/ai/structured";
import {
  buildLearnerProfilePrompt,
  getLearnerProfile,
} from "@/lib/ai/learner-profile";

const noteAiSchema = z.object({
  action: z.enum([
    "refine",
    "summarize",
    "feynman_check",
    "generate_flashcards",
    "draft_from_unit",
  ]),
  documentId: z.string().min(1),
  noteId: z.string().nullable().optional().default(null),
  title: z.string().max(300).optional().default(""),
  content: z.string().max(30000).optional().default(""),
  unitIndex: z.number().int().min(1).nullable().optional().default(null),
  unitLabel: z.string().max(120).optional().default(""),
  count: z.number().int().min(1).max(10).optional().default(4),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

const feynmanSchema = z.object({
  score: z.number().min(0).max(100).optional().default(75),
  verdict: z.string().optional().default(""),
  feedbackMarkdown: z.string().min(10),
});

const noteCardsSchema = z.array(
  z.object({
    front: z.string().min(3),
    back: z.string().min(1),
    cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
  })
);

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = noteAiSchema.parse(body);

    if (parsed.action !== "draft_from_unit" && !parsed.content.trim()) {
      return NextResponse.json(
        {
          error:
            parsed.locale === "vi"
              ? "Hãy viết nội dung ghi chú trước khi chạy hành động này."
              : "Write some note content before running this action.",
        },
        { status: 400 }
      );
    }

    const providerCfg = getActiveChatProvider();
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

    const fastCfg = getActiveFastProvider();
    const model = createLanguageModelFromConfig(providerCfg);
    const repairModel = fastCfg ? createLanguageModelFromConfig(fastCfg) : model;
    const profilePrompt = buildLearnerProfilePrompt(
      getLearnerProfile(),
      parsed.locale
    );
    const noteText =
      `${parsed.title ? `# ${parsed.title}\n\n` : ""}${parsed.content}`.trim();

    // Auto-draft structured study note from current unit + its highlights
    if (parsed.action === "draft_from_unit") {
      const targetUnit = parsed.unitIndex ?? 1;
      let chunks = getChunksForUnit(doc.id, targetUnit);
      if (chunks.length === 0) {
        chunks = await hybridRetrieve(doc.id, doc.title, 4);
      }
      const unitHighlights = db
        .select()
        .from(schema.highlights)
        .where(
          and(
            eq(schema.highlights.documentId, doc.id),
            eq(schema.highlights.unitIndex, targetUnit)
          )
        )
        .orderBy(desc(schema.highlights.updatedAt))
        .all()
        .slice(0, 10);

      const sourceBlock = chunks
        .map(
          (c) =>
            `[${c.unitLabel} | unitIndex=${c.unitIndex}${c.heading ? ` | ${c.heading}` : ""}]\n${c.content}`
        )
        .join("\n\n")
        .slice(0, 10000);

      const hlBlock =
        unitHighlights.length > 0
          ? `\nHIGHLIGHTS CỦA NGƯỜI HỌC TẠI MỤC NÀY:\n${unitHighlights
              .map(
                (h) =>
                  `- "${h.selectedText.slice(0, 220)}"${h.note ? ` (Ghi chú: ${h.note})` : ""}`
              )
              .join("\n")}`
          : "";

      const prompt =
        parsed.locale === "vi"
          ? `Hãy soạn một bản nháp ghi chú học tập cô đọng, có cấu trúc Markdown rõ ràng (hỗ trợ $LaTeX$) cho tài liệu "${doc.title}" tại ${parsed.unitLabel || `Mục ${targetUnit}`}.
${profilePrompt}
Cấu trúc gợi ý:
- **Ý cốt lõi**: 3–5 ý quan trọng nhất kèm trích dẫn [[unit:SỐ|NHÃN]].
- **Khái niệm / Công thức cần nhớ**: định nghĩa ngắn gọn.
- **Câu hỏi tự kiểm tra**: 2 câu hỏi ngắn để người học tự đối chiếu sau khi đọc.
Chỉ trả về nội dung Markdown sạch, không thêm lời mở đầu.

NỘI DUNG MỤC ĐANG ĐỌC:
${sourceBlock}${hlBlock}`
          : `Draft a crisp, structured study note in Markdown ($LaTeX$ supported) for "${doc.title}" at ${parsed.unitLabel || `Section ${targetUnit}`}.
${profilePrompt}
Structure:
- **Core Ideas**: 3–5 key takeaways with exact [[unit:NUMBER|LABEL]] citations.
- **Key Terms / Formulas**: concise definitions.
- **Self-Check Questions**: 2 quick questions for active recall.
Return ONLY clean Markdown with no preamble.

SECTION CONTENT:
${sourceBlock}${hlBlock}`;

      const result = await generateText({
        model,
        prompt,
        temperature: 0.3,
        maxOutputTokens: 2048,
      });

      return NextResponse.json({
        action: "draft_from_unit",
        markdown: result.text.trim(),
      });
    }

    if (parsed.action === "refine" || parsed.action === "summarize") {
      const prompt =
        parsed.action === "refine"
          ? parsed.locale === "vi"
            ? `Bạn là biên tập viên ghi chú học tập cho tài liệu "${doc.title}".
${profilePrompt}
Hãy chuẩn hóa, sắp xếp lại cấu trúc Markdown cho rõ ràng, mạch lạc, sửa lỗi diễn đạt nhưng TUYỆT ĐỐI giữ nguyên mọi ý chính, công thức LaTeX ($...$), code block và các thẻ trích dẫn dạng [[unit:SỐ|NHÃN]] nếu có.
Chỉ trả về nội dung Markdown đã chuẩn hóa, không thêm lời chào hay giải thích thừa.

GHI CHÚ GỐC:
${noteText}`
            : `You are a study note editor for "${doc.title}".
${profilePrompt}
Polish, structure cleanly in Markdown, and clarify the note below while PRESERVING all core ideas, LaTeX math ($...$), code blocks, and [[unit:NUMBER|LABEL]] citation tags if present.
Return ONLY the refined Markdown content without preamble.

ORIGINAL NOTE:
${noteText}`
          : parsed.locale === "vi"
            ? `Hãy tóm gọn ghi chú học tập dưới đây từ tài liệu "${doc.title}" thành các gạch đầu dòng cô đọng, dễ ôn tập nhanh (bằng Markdown). Giữ lại các thẻ trích dẫn [[unit:SỐ|NHÃN]] nếu có. Chỉ trả về nội dung Markdown.
${profilePrompt}

GHI CHÚ GỐC:
${noteText}`
            : `Condense the study note below from "${doc.title}" into crisp, high-yield Markdown bullet points for quick review. Preserve any [[unit:NUMBER|LABEL]] tags. Return ONLY the summarized Markdown.
${profilePrompt}

ORIGINAL NOTE:
${noteText}`;

      const result = await generateText({
        model,
        prompt,
        temperature: 0.3,
        maxOutputTokens: 2048,
      });

      return NextResponse.json({
        action: parsed.action,
        markdown: result.text.trim(),
      });
    }

    if (parsed.action === "feynman_check") {
      const chunkMap = new Map<number, RetrievedChunk>();
      if (parsed.unitIndex) {
        for (const c of getChunksForUnit(doc.id, parsed.unitIndex).slice(0, 4)) {
          chunkMap.set(c.id, c);
        }
      }
      const queryText = `${parsed.title} ${parsed.content.slice(0, 400)}`.trim();
      const retrieved = await hybridRetrieve(doc.id, queryText, 5, {
        expandNeighbors: true,
        maxWithNeighbors: 7,
      });
      for (const c of retrieved) {
        if (!chunkMap.has(c.id)) {
          chunkMap.set(c.id, c);
        }
      }
      const contextChunks = Array.from(chunkMap.values()).slice(0, 7);
      const contextBlock = contextChunks
        .map(
          (c) =>
            `--- [${c.unitLabel}] (unitIndex=${c.unitIndex}${c.heading ? `, heading="${c.heading}"` : ""}) ---\n${c.content}`
        )
        .join("\n\n")
        .slice(0, 11000);

      const prompt =
        parsed.locale === "vi"
          ? `Bạn là gia sư học sâu theo phương pháp Feynman cho tài liệu "${doc.title}".
${profilePrompt}
Hãy đối chiếu GHI CHÚ CỦA NGƯỜI HỌC với NGỮ CẢNH GỐC TỪ TÀI LIỆU để đánh giá mức độ hiểu bài.

QUY TẮC BẮT BUỘC:
1. Chỉ trả về một đối tượng JSON hợp lệ (không bọc markdown fence) theo đúng schema sau:
{
  "score": 82,
  "verdict": "Hiểu khá chắc các ý lõi, cần bổ sung 1 cơ chế quan trọng",
  "feedbackMarkdown": "Nội dung nhận xét bằng Markdown..."
}
2. Trong "feedbackMarkdown", chia rõ 3 mục ngắn gọn:
   - **Điểm bạn đã nắm vững**: những ý người học diễn giải đúng.
   - **Điểm còn thiếu hoặc dễ hiểu nhầm**: chỉ rõ chỗ thiếu/sai so với sách và chèn trích dẫn nguồn chính xác dạng [[unit:SỐ|NHÃN]] (ví dụ [[unit:5|Trang 5]]).
   - **Câu hỏi tự kiểm tra (Feynman)**: 1–2 câu hỏi ngắn để người học tự củng cố lại.
3. Không bịa đặt số trang; chỉ dùng unitIndex và unitLabel có trong NGỮ CẢNH GỐC.

NGỮ CẢNH GỐC TỪ TÀI LIỆU:
${contextBlock || "(Không tìm thấy đoạn trích khớp trực tiếp — hãy nhận xét dựa trên tính logic và độ rõ ràng của ghi chú)"}

GHI CHÚ CỦA NGƯỜI HỌC:
${noteText}`
          : `You are a deep-learning tutor using the Feynman Technique for "${doc.title}".
${profilePrompt}
Compare the LEARNER'S NOTE against the SOURCE EXCERPTS from the document to evaluate understanding.

MANDATORY RULES:
1. Return ONLY a valid JSON object (no markdown fences) matching this exact schema:
{
  "score": 82,
  "verdict": "Solid grasp of core ideas, missing one key mechanism",
  "feedbackMarkdown": "Markdown evaluation..."
}
2. Inside "feedbackMarkdown", include 3 concise sections:
   - **What You Nailed**: accurate concepts explained well.
   - **Gaps & Misconceptions**: missing nuances or inaccuracies compared to the text, with exact citation tags [[unit:NUMBER|LABEL]] (e.g. [[unit:5|Trang 5]]).
   - **Feynman Check Questions**: 1–2 sharp questions to deepen mastery.
3. Never fabricate page numbers; only use unitIndex and unitLabel present in SOURCE EXCERPTS.

SOURCE EXCERPTS:
${contextBlock || "(No direct matching excerpts found — evaluate clarity, logic, and completeness)"}

LEARNER'S NOTE:
${noteText}`;

      const { data: parsedEval } = await generateStructuredJson({
        model,
        repairModel,
        prompt,
        schema: feynmanSchema,
        expectedType: "object",
        temperature: 0.3,
        maxOutputTokens: 2048,
      });

      const finalScore = Math.round(parsedEval.score);

      // Persist Feynman check score for Study Coach mastery tracking
      db.insert(schema.feynmanChecks)
        .values({
          id: createId("feyn"),
          documentId: doc.id,
          noteId: parsed.noteId || null,
          unitIndex: parsed.unitIndex ?? contextChunks[0]?.unitIndex ?? null,
          unitLabel:
            parsed.unitLabel ||
            contextChunks[0]?.unitLabel ||
            (parsed.unitIndex ? `Mục ${parsed.unitIndex}` : ""),
          score: finalScore,
          verdict: parsedEval.verdict,
          feedbackMarkdown: parsedEval.feedbackMarkdown.trim(),
          createdAt: Date.now(),
        })
        .run();

      return NextResponse.json({
        action: "feynman_check",
        score: finalScore,
        verdict: parsedEval.verdict,
        markdown: parsedEval.feedbackMarkdown.trim(),
      });
    }

    // action === "generate_flashcards"
    const langPrompt =
      parsed.locale === "vi"
        ? `Hãy chuyển hóa ghi chú học tập sau thành tối đa ${parsed.count} thẻ ghi nhớ (Flashcards) chất lượng cao bằng Tiếng Việt (kết hợp Q&A và Cloze {{c1::...}} nếu phù hợp) để ôn tập theo phương pháp Active Recall.
${profilePrompt}
Chỉ trả về JSON hợp lệ dạng mảng: [{"front": "Câu hỏi ngắn gọn, rõ ràng", "back": "Đáp án chính xác, cô đọng", "cardType": "qa"}]. Không giải thích thêm ngoài JSON.`
        : `Convert the following study note into up to ${parsed.count} high-quality Active Recall flashcards in English (mixing Q&A and Cloze {{c1::...}} where appropriate).
${profilePrompt}
Return ONLY a valid JSON array: [{"front": "Clear concise question", "back": "Accurate concise answer", "cardType": "qa"}]. No extra commentary.`;

    const { data: generated } = await generateStructuredJson({
      model,
      repairModel,
      prompt: `${langPrompt}\n\nSTUDY NOTE:\n${noteText}`,
      schema: noteCardsSchema,
      expectedType: "array",
      temperature: 0.3,
      maxOutputTokens: 1600,
    });

    const now = Date.now();
    const initialFsrs = createInitialFsrsState(new Date(now));
    const unitIndex = parsed.unitIndex ?? 1;
    const unitLabel =
      parsed.unitLabel ||
      (parsed.unitIndex
        ? `Mục ${parsed.unitIndex}`
        : parsed.locale === "vi"
          ? "Ghi chú bài học"
          : "Lesson Note");

    const inserted = [];
    for (const item of generated) {
      const cardType =
        item.cardType === "cloze" || hasClozeSyntax(item.front) ? "cloze" : "qa";
      const record = {
        id: createId("card"),
        documentId: parsed.documentId,
        highlightId: null,
        front: item.front.trim(),
        back: item.back.trim(),
        cardType,
        unitIndex,
        unitLabel,
        ...initialFsrs,
        createdAt: now,
      };
      db.insert(schema.flashcards).values(record).run();
      inserted.push(record);
    }

    return NextResponse.json(
      { action: "generate_flashcards", flashcards: inserted },
      { status: 201 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "AI note action failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
