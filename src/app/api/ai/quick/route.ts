import { NextResponse } from "next/server";
import { streamText } from "ai";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  createLanguageModelFromConfig,
  getActiveFastProvider,
} from "@/lib/ai/provider-factory";
import { getChunksForUnit } from "@/lib/ai/retrieval";
import { generateStructuredJson } from "@/lib/ai/structured";
import {
  buildLearnerProfilePrompt,
  getLearnerProfile,
} from "@/lib/ai/learner-profile";

const quickAiSchema = z.object({
  documentId: z.string().min(1),
  action: z.enum(["explain", "summarize", "translate", "flashcard"]),
  selectedText: z.string().min(1).max(4000),
  unitIndex: z.number().int().min(1).optional().default(1),
  unitLabel: z.string().max(120).optional().default(""),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

const cardsOutSchema = z.object({
  cards: z
    .array(
      z.object({
        front: z.string().min(3),
        back: z.string().min(2),
        cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
      })
    )
    .min(1)
    .max(3),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = quickAiSchema.parse(body);

    const providerCfg = getActiveFastProvider();
    if (!providerCfg) {
      return NextResponse.json(
        {
          error:
            parsed.locale === "vi"
              ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm API Key."
              : "No AI Provider configured. Please add one in Settings.",
        },
        { status: 400 }
      );
    }

    const db = getDb();
    const doc = db
      .select({ id: schema.documents.id, title: schema.documents.title })
      .from(schema.documents)
      .where(eq(schema.documents.id, parsed.documentId))
      .get();

    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    const surroundingChunks = getChunksForUnit(doc.id, parsed.unitIndex)
      .slice(0, 2)
      .map((c) => c.content)
      .join("\n\n")
      .slice(0, 3000);

    const profilePrompt = buildLearnerProfilePrompt(
      getLearnerProfile(),
      parsed.locale
    );
    const model = createLanguageModelFromConfig(providerCfg);

    // Non-streaming AI Flashcard preview distillation
    if (parsed.action === "flashcard") {
      const lang = parsed.locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";
      const { data } = await generateStructuredJson({
        model,
        schema: cardsOutSchema,
        expectedType: "object",
        temperature: 0.3,
        maxOutputTokens: 900,
        prompt: `Distill 1 to 3 atomic, high-yield Active Recall flashcards in ${lang} from the highlighted passage below (from "${doc.title}", ${parsed.unitLabel || `Unit ${parsed.unitIndex}`}).
Rules:
- Focus on understanding & key concepts, not trivial copying.
- Use "qa" for clear question/answer cards or "cloze" with {{c1::term}} syntax if a definition/formula fits better.
- Keep front concise and back crisp & accurate (Markdown/$LaTeX$ supported).
${profilePrompt}

Return ONLY valid JSON:
{"cards":[{"front":"...","back":"...","cardType":"qa"}]}

HIGHLIGHTED PASSAGE:
"""
${parsed.selectedText}
"""

SURROUNDING CONTEXT:
${surroundingChunks || "(none)"}`,
      });

      return NextResponse.json({ cards: data.cards });
    }

    const actionPrompts: Record<
      "explain" | "summarize" | "translate",
      { vi: string; en: string }
    > = {
      explain: {
        vi: "Giải thích đoạn văn bản được bôi đen một cách rõ ràng, súc tích, dễ hiểu ngay trong ngữ cảnh tài liệu và kèm 1 ví dụ cụ thể nếu hữu ích.",
        en: "Explain the highlighted passage clearly and concisely in the document's context, adding a concrete example if helpful.",
      },
      summarize: {
        vi: "Tóm gọn đoạn văn bản được bôi đen thành 3–5 gạch đầu dòng cốt lõi, sắc nét và dễ nhớ.",
        en: "Condense the highlighted passage into 3–5 crisp, high-yield bullet points.",
      },
      translate: {
        vi: "Dịch tự nhiên, chuẩn xác đoạn văn bản được bôi đen sang Tiếng Việt (nếu bản gốc là Tiếng Việt thì dịch sang Tiếng Anh), sau đó liệt kê nhanh 2–4 thuật ngữ chuyên ngành quan trọng kèm giải nghĩa ngắn.",
        en: "Translate the highlighted passage accurately and naturally (into English, or Vietnamese if already English), followed by a brief glossary of 2–4 key technical terms.",
      },
    };

    const systemPrompt =
      parsed.locale === "vi"
        ? `Bạn là trợ lý đọc hiểu nhanh của PageWise cho tài liệu "${doc.title}".
Trả lời ngắn gọn, sắc nét bằng Markdown (hỗ trợ $LaTeX$) để hiển thị trong thẻ nổi ngay cạnh văn bản. Không dài dòng lời chào.
${profilePrompt}`
        : `You are PageWise's instant reading companion for "${doc.title}".
Respond concisely and clearly in Markdown ($LaTeX$ supported) for a compact floating reading card. No filler preamble.
${profilePrompt}`;

    const userPrompt = `${actionPrompts[parsed.action][parsed.locale]}

ĐOẠN ĐANG CHỌN (${parsed.unitLabel || `Mục ${parsed.unitIndex}`}):
"""
${parsed.selectedText}
"""

NGỮ CẢNH XUNG QUANH (tham khảo để hiểu đúng nghĩa):
${surroundingChunks || "(không có)"}`;

    const result = streamText({
      model,
      system: systemPrompt,
      prompt: userPrompt,
      temperature: 0.3,
      maxOutputTokens: 1024,
      abortSignal: req.signal,
    });

    return result.toTextStreamResponse();
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Quick AI request failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
