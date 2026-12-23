import { resolveAiTaskRuntime } from "@/features/settings/server";
import { z } from "zod";
import { createFlashcard } from "@/features/flashcards/server";
import {
  createLanguageModelFromConfig,
  getEffectiveMaxTokens,
} from "@/lib/ai/provider-factory";
import {
  getChunksForUnit,
  getStratifiedDocumentChunks,
  truncateByBudget,
} from "@/lib/ai/retrieval";
import { generateStructuredJson } from "@/lib/ai/structured";
import { ApiError } from "@/shared/api/route-handler";
import { buildCourseFlashcardsPrompt } from "./prompts";
import type { CourseFlashcardDraft } from "./schemas";
import { getCourseDetail } from "./service";

const generatedCardsSchema = z.object({
  cards: z
    .array(
      z.object({
        front: z.string().min(2),
        back: z.string().min(1),
        cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
        sourceDocumentId: z.string().optional().default(""),
        unitIndex: z.number().int().min(1).optional().default(1),
        unitLabel: z.string().optional().default(""),
      })
    )
    .min(1),
});

export async function previewCourseFlashcards(
  courseId: string,
  opts: {
    count: number;
    cardStyle: "mixed" | "qa" | "cloze";
    focusWeakSpots: boolean;
    documentIds?: string[];
    providerId?: string;
    locale: "vi" | "en";
  }
): Promise<CourseFlashcardDraft[]> {
  const aiTask = resolveAiTaskRuntime("flashcards", { courseId, locale: opts.locale, explicitProviderId: opts.providerId });
  const providerCfg = aiTask.config;
  if (!providerCfg) {
    throw new ApiError(
      400,
      opts.locale === "vi"
        ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm API Key."
        : "No AI Provider configured. Please add one in Settings."
    );
  }

  const course = getCourseDetail(courseId);
  const allDocIds = course.documents.map((d) => d.id);
  const targetDocIds =
    opts.documentIds && opts.documentIds.length > 0
      ? opts.documentIds.filter((id) => allDocIds.includes(id))
      : allDocIds;

  if (targetDocIds.length === 0) {
    throw new ApiError(
      400,
      opts.locale === "vi"
        ? "Vui lòng chọn ít nhất một tài liệu trong môn học."
        : "Select at least one document in this course."
    );
  }

  const docTitleMap = new Map(course.documents.map((d) => [d.id, d.title]));
  const parts: string[] = [];

  if (opts.focusWeakSpots && course.mastery.weakSpots.length > 0) {
    for (const ws of course.mastery.weakSpots
      .filter((w) => targetDocIds.includes(w.documentId))
      .slice(0, 4)) {
      const chunks = getChunksForUnit(ws.documentId, ws.unitIndex).slice(0, 1);
      for (const c of chunks) {
        parts.push(
          `[WEAK SPOT | docId=${ws.documentId} | "${ws.documentTitle}" | unitIndex=${c.unitIndex} | ${c.unitLabel}]\n${c.content}`
        );
      }
    }
  }

  const perDoc = Math.max(1, Math.ceil(8 / targetDocIds.length));
  for (const docId of targetDocIds.slice(0, 8)) {
    const title = docTitleMap.get(docId) || "Document";
    const sampled = getStratifiedDocumentChunks(docId, perDoc);
    for (const c of sampled) {
      parts.push(
        `[docId=${docId} | "${title}" | unitIndex=${c.unitIndex} | ${c.unitLabel}]\n${c.content}`
      );
    }
  }

  const fastCfg = aiTask.repairConfig;
  const model = createLanguageModelFromConfig(providerCfg);
  const repairModel = fastCfg ? createLanguageModelFromConfig(fastCfg) : model;

  const { data } = await generateStructuredJson({
    model,
    repairModel,
    providerType: providerCfg.providerType,
    providerConfig: providerCfg,
    schema: generatedCardsSchema,
    expectedType: "object",
    temperature: 0.35,
    maxOutputTokens: getEffectiveMaxTokens(providerCfg, 2200),
    prompt: buildCourseFlashcardsPrompt({
      courseTitle: course.title,
      count: opts.count,
      cardStyle: opts.cardStyle,
      contextBlock: truncateByBudget(parts.join("\n\n"), 14_000),
      locale: opts.locale,
    }),
  });

  const validDocSet = new Set(targetDocIds);
  const fallbackDocId = targetDocIds[0];

  return data.cards.slice(0, opts.count).map((c) => {
    const resolvedDocId = validDocSet.has(c.sourceDocumentId)
      ? c.sourceDocumentId
      : fallbackDocId;
    const unitIndex = Math.max(1, c.unitIndex || 1);
    return {
      front: c.front.trim(),
      back: c.back.trim(),
      cardType: c.cardType === "cloze" ? "cloze" : "qa",
      documentId: resolvedDocId,
      documentTitle: docTitleMap.get(resolvedDocId) || "Document",
      unitIndex,
      unitLabel: c.unitLabel.trim() || `Mục ${unitIndex}`,
    };
  });
}

export function commitCourseFlashcards(
  courseId: string,
  cards: CourseFlashcardDraft[]
): { createdCount: number; cardIds: string[] } {
  const course = getCourseDetail(courseId);
  const validDocSet = new Set(course.documents.map((d) => d.id));
  if (validDocSet.size === 0) {
    throw new ApiError(400, "Course has no source documents");
  }
  const fallbackDocId = course.documents[0].id;

  const cardIds: string[] = [];
  for (const card of cards) {
    const docId = validDocSet.has(card.documentId)
      ? card.documentId
      : fallbackDocId;
    const created = createFlashcard({
      documentId: docId,
      front: card.front,
      back: card.back,
      cardType: card.cardType,
      unitIndex: card.unitIndex,
      unitLabel: card.unitLabel || `Mục ${card.unitIndex}`,
    });
    cardIds.push(created.id);
  }

  return { createdCount: cardIds.length, cardIds };
}
