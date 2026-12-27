import { NextResponse } from "next/server";
import { streamText } from "ai";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  parseQuickAiSettings,
  resolveAiTaskRuntime,
  resolveQuickAiMaxTokens,
  type QuickAiDetailLevel,
  type QuickAiTranslateLang,
} from "@/features/settings/server";
import { createLanguageModelFromConfig } from "@/lib/ai/provider-factory";
import { applyModelSystemPrefix, buildGenerationCallParams } from "@/lib/ai/provider-options";
import { getChunksMatchingSelection, truncateByBudget } from "@/lib/ai/retrieval";
import { generateStructuredJson } from "@/lib/ai/structured";
import { buildLearnerProfilePrompt, getLearnerProfile } from "@/lib/ai/learner-profile";
import { hasClozeSyntax } from "@/lib/learning/cloze";
import { ApiError } from "@/shared/api/route-handler";

const askHistoryItemSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().max(12000),
});

export const quickAiRequestSchema = z.object({
  documentId: z.string().min(1),
  action: z.enum(["explain", "summarize", "translate", "ask", "flashcard"]),
  selectedText: z.string().trim().min(1).max(24000),
  question: z.string().trim().max(4000).optional(),
  history: z.array(askHistoryItemSchema).max(20).optional(),
  unitIndex: z.number().int().min(1).optional().default(1),
  unitLabel: z.string().max(120).optional().default(""),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

type QuickAiInput = z.infer<typeof quickAiRequestSchema>;

const cardsOutSchema = z.object({
  cards: z
    .array(
      z.object({
        front: z.string().min(3).max(2400),
        back: z.string().min(2).max(4800),
        cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
      })
    )
    .min(1)
    .max(5),
});

const TRANSLATE_LANG_LABEL: Record<
  Exclude<QuickAiTranslateLang, "auto">,
  { vi: string; en: string }
> = {
  vi: { vi: "Tiếng Việt", en: "Vietnamese" },
  en: { vi: "Tiếng Anh", en: "English" },
  ja: { vi: "Tiếng Nhật", en: "Japanese" },
  zh: { vi: "Tiếng Trung (Giản thể)", en: "Chinese (Simplified)" },
  fr: { vi: "Tiếng Pháp", en: "French" },
  ko: { vi: "Tiếng Hàn", en: "Korean" },
};

function buildDetailInstruction(level: QuickAiDetailLevel, locale: "vi" | "en"): string {
  if (locale === "vi") {
    if (level === "concise") return "Trả lời ngắn gọn, súc tích, đi thẳng vào ý chính.";
    if (level === "deep") {
      return "Trả lời chuyên sâu, toàn diện, phân tích kỹ bản chất, các hệ quả/ứng dụng liên quan và kèm ví dụ minh họa rõ ràng. Không tự cắt ngắn câu trả lời.";
    }
    return "Trả lời đầy đủ, trọn vẹn, mạch lạc bằng Markdown (hỗ trợ $LaTeX$) để người đọc hiểu sâu mà không bị cụt ý. Không dài dòng lời chào.";
  }
  if (level === "concise") return "Respond concisely and directly, focusing on the core points.";
  if (level === "deep") {
    return "Respond thoroughly and deeply, explaining underlying principles, implications/connections, and concrete examples. Do not truncate your explanation.";
  }
  return "Respond completely, clearly, and thoroughly in Markdown ($LaTeX$ supported) so the learner gets a full answer without abrupt truncation. No filler preamble.";
}

function loadQuickAiSettings() {
  const db = getDb();
  const row = db
    .select({ value: schema.appSettings.value })
    .from(schema.appSettings)
    .where(eq(schema.appSettings.key, "quickAiSettings"))
    .get();
  return parseQuickAiSettings(row?.value);
}

interface QuickAiContext {
  parsed: QuickAiInput;
  docTitle: string;
  selectedText: string;
  surroundingChunks: string;
  profilePrompt: string;
  unitDisplay: string;
  detailInstruction: string;
  maxOutputTokens: number;
  translateTargetLang: QuickAiTranslateLang;
  providerCfg: NonNullable<ReturnType<typeof resolveAiTaskRuntime>["config"]>;
  model: ReturnType<typeof createLanguageModelFromConfig>;
  abortSignal: AbortSignal;
}

async function handleFlashcardAction(ctx: QuickAiContext) {
  const lang = ctx.parsed.locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";
  const { data } = await generateStructuredJson({
    model: ctx.model,
    providerConfig: ctx.providerCfg,
    schema: cardsOutSchema,
    expectedType: "object",
    temperature: 0.3,
    maxOutputTokens: ctx.maxOutputTokens,
    abortSignal: ctx.abortSignal,
    prompt: `Distill 1 to 5 atomic, high-yield Active Recall flashcards in ${lang} from the highlighted passage below (from "${ctx.docTitle}", ${ctx.unitDisplay}).
Rules:
- Focus on understanding & key concepts, not trivial copying.
- Use "qa" for clear question/answer cards or "cloze" with {{c1::term}} syntax if a definition/formula fits better.
- Keep front concise and back complete & accurate (Markdown/$LaTeX$ supported).
${ctx.profilePrompt}

Return ONLY valid JSON:
{"cards":[{"front":"...","back":"...","cardType":"qa"}]}

HIGHLIGHTED PASSAGE:
"""
${ctx.selectedText}
"""

SURROUNDING CONTEXT:
${ctx.surroundingChunks || "(none)"}`,
  });

  const sanitizedCards = data.cards.map((c) => ({
    front: c.front.trim(),
    back: c.back.trim(),
    cardType: hasClozeSyntax(c.front) ? ("cloze" as const) : ("qa" as const),
  }));

  return NextResponse.json({ cards: sanitizedCards });
}

function handleAskAction(ctx: QuickAiContext) {
  const question = ctx.parsed.question?.trim();
  if (!question) {
    throw new ApiError(
      400,
      ctx.parsed.locale === "vi" ? "Vui lòng nhập câu hỏi." : "Please enter a question."
    );
  }

  const systemPrompt =
    ctx.parsed.locale === "vi"
      ? `Bạn là trợ lý đọc hiểu của PageWise cho tài liệu "${ctx.docTitle}".
${ctx.detailInstruction}
Người dùng đang đọc đoạn trích dưới đây (${ctx.unitDisplay}):
"""
${ctx.selectedText}
"""

Ngữ cảnh xung quanh:
${ctx.surroundingChunks || "(không có)"}
${ctx.profilePrompt}`
      : `You are PageWise's reading assistant for "${ctx.docTitle}".
${ctx.detailInstruction}
The learner is reading this highlighted passage (${ctx.unitDisplay}):
"""
${ctx.selectedText}
"""

Surrounding context:
${ctx.surroundingChunks || "(none)"}
${ctx.profilePrompt}`;

  const messages = [
    ...(ctx.parsed.history ?? []).map((m) => ({ role: m.role, content: m.content })),
    { role: "user" as const, content: question },
  ];

  const callParams = buildGenerationCallParams(ctx.providerCfg, {
    temperature: Math.min(0.4, ctx.providerCfg.temperature),
  });
  return streamText({
    maxRetries: 0,
    model: ctx.model,
    system: applyModelSystemPrefix(systemPrompt, ctx.providerCfg),
    messages,
    ...callParams,
    maxOutputTokens: ctx.maxOutputTokens,
    abortSignal: ctx.abortSignal,
  }).toTextStreamResponse();
}

function handleTextAction(
  ctx: QuickAiContext,
  action: "explain" | "summarize" | "translate"
) {
  const target = ctx.translateTargetLang;
  const translateVi =
    target === "auto"
      ? "Dịch tự nhiên, chuẩn xác toàn bộ đoạn văn bản được bôi đen sang Tiếng Việt (nếu bản gốc là Tiếng Việt thì dịch sang Tiếng Anh), sau đó liệt kê các thuật ngữ chuyên ngành quan trọng kèm giải nghĩa rõ ràng."
      : `Dịch tự nhiên, chuẩn xác toàn bộ đoạn văn bản được bôi đen sang ${TRANSLATE_LANG_LABEL[target].vi}, sau đó liệt kê các thuật ngữ chuyên ngành quan trọng kèm giải nghĩa rõ ràng.`;
  const translateEn =
    target === "auto"
      ? "Translate the entire highlighted passage accurately and naturally into English (or into the learner's primary language if already English), followed by a glossary of key technical terms."
      : `Translate the entire highlighted passage accurately and naturally into ${TRANSLATE_LANG_LABEL[target].en}, followed by a glossary of key technical terms.`;

  const actionPrompts: Record<"explain" | "summarize" | "translate", { vi: string; en: string }> = {
    explain: {
      vi: "Giải thích đoạn văn bản được bôi đen một cách rõ ràng, đầy đủ và dễ hiểu ngay trong ngữ cảnh tài liệu; phân tích các khái niệm chính và kèm ví dụ cụ thể nếu hữu ích.",
      en: "Explain the highlighted passage clearly and thoroughly in the document's context, breaking down key concepts and adding concrete examples where helpful.",
    },
    summarize: {
      vi: "Tóm tắt trọn vẹn các ý cốt lõi của đoạn văn bản được bôi đen thành các gạch đầu dòng mạch lạc, dễ nhớ, không bỏ sót luận điểm quan trọng.",
      en: "Summarize all core ideas of the highlighted passage into crisp, structured, high-yield bullet points without dropping important arguments.",
    },
    translate: { vi: translateVi, en: translateEn },
  };

  const systemPrompt =
    ctx.parsed.locale === "vi"
      ? `Bạn là trợ lý đọc hiểu của PageWise cho tài liệu "${ctx.docTitle}".\n${ctx.detailInstruction}\n${ctx.profilePrompt}`
      : `You are PageWise's reading companion for "${ctx.docTitle}".\n${ctx.detailInstruction}\n${ctx.profilePrompt}`;

  const userPrompt =
    ctx.parsed.locale === "vi"
      ? `${actionPrompts[action].vi}\n\nĐOẠN ĐANG CHỌN (${ctx.unitDisplay}):\n"""\n${ctx.selectedText}\n"""\n\nNGỮ CẢNH XUNG QUANH (tham khảo để hiểu đúng nghĩa):\n${ctx.surroundingChunks || "(không có)"}`
      : `${actionPrompts[action].en}\n\nSELECTED PASSAGE (${ctx.unitDisplay}):\n"""\n${ctx.selectedText}\n"""\n\nSURROUNDING CONTEXT (for reference):\n${ctx.surroundingChunks || "(none)"}`;

  const callParams = buildGenerationCallParams(ctx.providerCfg, {
    temperature: Math.min(0.3, ctx.providerCfg.temperature),
  });
  return streamText({
    maxRetries: 0,
    model: ctx.model,
    system: applyModelSystemPrefix(systemPrompt, ctx.providerCfg),
    prompt: userPrompt,
    ...callParams,
    maxOutputTokens: ctx.maxOutputTokens,
    abortSignal: ctx.abortSignal,
  }).toTextStreamResponse();
}

export async function runQuickAiRequest(parsed: QuickAiInput, abortSignal: AbortSignal) {
  const aiTask = resolveAiTaskRuntime("quickAi", {
    documentId: parsed.documentId,
    locale: parsed.locale,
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

  const db = getDb();
  const doc = db
    .select({ id: schema.documents.id, title: schema.documents.title })
    .from(schema.documents)
    .where(eq(schema.documents.id, parsed.documentId))
    .get();
  if (!doc) throw new ApiError(404, "Document not found");

  const quickSettings = loadQuickAiSettings();
  const selectedText = parsed.selectedText.slice(0, quickSettings.maxSelectedChars);
  const maxOutputTokens = resolveQuickAiMaxTokens(quickSettings, parsed.action);
  const surroundingChunks =
    quickSettings.maxContextChars > 0
      ? truncateByBudget(
          getChunksMatchingSelection(doc.id, parsed.unitIndex, selectedText, 4)
            .map((c) => c.content)
            .join("\n\n"),
          quickSettings.maxContextChars
        )
      : "";

  const ctx: QuickAiContext = {
    parsed,
    docTitle: doc.title,
    selectedText,
    surroundingChunks,
    profilePrompt: buildLearnerProfilePrompt(getLearnerProfile(), parsed.locale),
    unitDisplay:
      parsed.unitLabel ||
      (parsed.locale === "vi" ? `Mục ${parsed.unitIndex}` : `Unit ${parsed.unitIndex}`),
    detailInstruction: buildDetailInstruction(quickSettings.detailLevel, parsed.locale),
    maxOutputTokens,
    translateTargetLang: quickSettings.translateTargetLang,
    providerCfg,
    model: createLanguageModelFromConfig(providerCfg),
    abortSignal,
  };

  if (parsed.action === "flashcard") return handleFlashcardAction(ctx);
  if (parsed.action === "ask") return handleAskAction(ctx);
  return handleTextAction(ctx, parsed.action);
}
