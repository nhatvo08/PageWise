import { NextResponse } from "next/server";
import { streamText } from "ai";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  createLanguageModelFromConfig,
  getActiveFastProvider,
  getEffectiveMaxTokens,
} from "@/lib/ai/provider-factory";
import {
  applyModelSystemPrefix,
  buildGenerationCallParams,
} from "@/lib/ai/provider-options";
import {
  getChunksMatchingSelection,
  truncateByBudget,
} from "@/lib/ai/retrieval";
import { generateStructuredJson } from "@/lib/ai/structured";
import {
  buildLearnerProfilePrompt,
  getLearnerProfile,
} from "@/lib/ai/learner-profile";
import { hasClozeSyntax } from "@/lib/learning/cloze";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";

const quickAiSchema = z.object({
  documentId: z.string().min(1),
  action: z.enum(["explain", "summarize", "translate", "flashcard"]),
  selectedText: z.string().trim().min(1).max(4000),
  unitIndex: z.number().int().min(1).optional().default(1),
  unitLabel: z.string().max(120).optional().default(""),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

const cardsOutSchema = z.object({
  cards: z
    .array(
      z.object({
        front: z.string().min(3).max(1800),
        back: z.string().min(2).max(3600),
        cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
      })
    )
    .min(1)
    .max(3),
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = quickAiSchema.parse(body);

  const providerCfg = getActiveFastProvider();
  if (!providerCfg) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm API Key."
        : "No AI Provider configured. Please add one in Settings."
    );
  }

  const db = getDb();
  const doc = db
    .select({ id: schema.documents.id, title: schema.documents.title })
    .from(schema.documents)
    .where(eq(schema.documents.id, parsed.documentId))
    .get();

  if (!doc) {
    throw new ApiError(404, "Document not found");
  }

  const surroundingChunks = truncateByBudget(
    getChunksMatchingSelection(doc.id, parsed.unitIndex, parsed.selectedText, 2)
      .map((c) => c.content)
      .join("\n\n"),
    3000
  );

  const profilePrompt = buildLearnerProfilePrompt(
    getLearnerProfile(),
    parsed.locale
  );
  const model = createLanguageModelFromConfig(providerCfg);
  const unitDisplay =
    parsed.unitLabel ||
    (parsed.locale === "vi"
      ? `Mục ${parsed.unitIndex}`
      : `Unit ${parsed.unitIndex}`);

  // Non-streaming AI Flashcard preview distillation
  if (parsed.action === "flashcard") {
    const lang = parsed.locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";
    const { data } = await generateStructuredJson({
      model,
      providerType: providerCfg.providerType,
      schema: cardsOutSchema,
      expectedType: "object",
      temperature: 0.3,
      maxOutputTokens: getEffectiveMaxTokens(providerCfg, 900),
      abortSignal: req.signal,
      prompt: `Distill 1 to 3 atomic, high-yield Active Recall flashcards in ${lang} from the highlighted passage below (from "${doc.title}", ${unitDisplay}).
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

    const sanitizedCards = data.cards.map((c) => ({
      front: c.front.trim(),
      back: c.back.trim(),
      cardType: hasClozeSyntax(c.front) ? ("cloze" as const) : ("qa" as const),
    }));

    return NextResponse.json({ cards: sanitizedCards });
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
      en: "Translate the highlighted passage accurately and naturally into English (or into the learner's primary language if already English), followed by a brief glossary of 2–4 key technical terms.",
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

  const userPrompt =
    parsed.locale === "vi"
      ? `${actionPrompts[parsed.action].vi}

ĐOẠN ĐANG CHỌN (${unitDisplay}):
"""
${parsed.selectedText}
"""

NGỮ CẢNH XUNG QUANH (tham khảo để hiểu đúng nghĩa):
${surroundingChunks || "(không có)"}`
      : `${actionPrompts[parsed.action].en}

SELECTED PASSAGE (${unitDisplay}):
"""
${parsed.selectedText}
"""

SURROUNDING CONTEXT (for reference):
${surroundingChunks || "(none)"}`;

  const callParams = buildGenerationCallParams(providerCfg, {
    temperature: Math.min(0.3, providerCfg.temperature),
  });
  const result = streamText({
    model,
    system: applyModelSystemPrefix(systemPrompt, providerCfg),
    prompt: userPrompt,
    ...callParams,
    maxOutputTokens: getEffectiveMaxTokens(providerCfg, 1024),
    abortSignal: req.signal,
  });

  return result.toTextStreamResponse();
});
