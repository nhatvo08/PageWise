import { inArray, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { resolveAiTaskRuntime } from "@/features/settings/server";
import { createLanguageModelFromConfig } from "@/lib/ai/provider-factory";
import { generateStructuredJson } from "@/lib/ai/structured";
import { createInitialFsrsState } from "@/lib/learning/fsrs";
import { hasClozeSyntax } from "@/lib/learning/cloze";
import { createId } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";

export const upgradeManualFlashcardsSchema = z.object({
  action: z.literal("upgrade-manual").optional(),
  cardIds: z.array(z.string().min(1)).min(1).max(20),
  createTransferVariants: z.boolean().optional().default(true),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export type UpgradeManualFlashcardsInput = z.infer<
  typeof upgradeManualFlashcardsSchema
>;

const upgradedCardsSchema = z.object({
  upgraded: z
    .array(
      z.object({
        id: z.string().min(1),
        front: z.string().min(3).max(1800),
        back: z.string().min(1).max(3000),
        cardType: z.enum(["qa", "cloze"]).optional(),
        transferFront: z.string().max(1800).optional(),
        transferBack: z.string().max(3000).optional(),
      })
    )
    .min(1),
});

/**
 * Two-way AI Flywheel (Strong AI -> Manual / Highlight Flashcards):
 * Refines user-captured cards using the Minimum Information Principle,
 * preserves `highlightId` and FSRS progress, and optionally generates transfer variants.
 */
export async function upgradeManualFlashcardsWithAi(
  input: UpgradeManualFlashcardsInput,
  abortSignal?: AbortSignal
) {
  const db = getDb();
  const rows = db
    .select()
    .from(schema.flashcards)
    .where(inArray(schema.flashcards.id, input.cardIds))
    .all();

  if (rows.length === 0) {
    throw new ApiError(404, "No flashcards found to upgrade");
  }

  const documentId = rows[0].documentId;
  const aiTask = resolveAiTaskRuntime("flashcardAssist", {
    documentId,
    locale: input.locale,
  });
  const providerCfg = aiTask.config;
  if (!providerCfg) {
    throw new ApiError(
      400,
      input.locale === "vi"
        ? "Chưa cấu hình AI Provider để nâng cấp thẻ Flashcard."
        : "No AI provider configured to upgrade flashcards."
    );
  }

  const model = createLanguageModelFromConfig(providerCfg);
  const repairModel = aiTask.repairConfig
    ? createLanguageModelFromConfig(aiTask.repairConfig)
    : model;

  const langPrompt =
    input.locale === "vi"
      ? `Tinh chỉnh các thẻ Flashcard tự tạo dưới đây theo Nguyên tắc Thông tin Tối thiểu (Minimum Information Principle):
- Mỗi thẻ chỉ kiểm tra 1 ý cốt lõi, ngắn gọn, rõ ràng, không mơ hồ (dùng "qa" hoặc "cloze" với {{c1::...}}).
- Giữ đúng id gốc của từng thẻ.
${input.createTransferVariants ? "- Với tối đa 2 thẻ quan trọng nhất, gợi ý thêm 1 biến thể vận dụng (transferFront, transferBack) kiểm tra khả năng áp dụng vào tình huống mới." : ""}
Trả về JSON { "upgraded": [{ "id", "front", "back", "cardType", "transferFront"?, "transferBack"? }] }.`
      : `Refine the learner-created flashcards below using the Minimum Information Principle:
- Make each card atomic, crisp, and unambiguous ("qa" or "cloze" with {{c1::...}}).
- Preserve each card's exact original id.
${input.createTransferVariants ? "- For up to 2 key cards, also suggest an applied transfer variant (transferFront, transferBack) testing application in a new context." : ""}
Return JSON { "upgraded": [{ "id", "front", "back", "cardType", "transferFront"?, "transferBack"? }] }.`;

  const prompt = `${langPrompt}

CARDS:
${JSON.stringify(
  rows.map((r) => ({
    id: r.id,
    cardType: r.cardType,
    front: r.front,
    back: r.back,
    unitLabel: r.unitLabel,
  })),
  null,
  2
)}`;

  const { data } = await generateStructuredJson({
    model,
    repairModel,
    providerConfig: providerCfg,
    prompt,
    schema: upgradedCardsSchema,
    expectedType: "object",
    temperature: 0.3,
    maxOutputTokens: 2400,
    abortSignal,
  });

  const byId = new Map(rows.map((r) => [r.id, r]));
  const updatedCards: Array<typeof schema.flashcards.$inferSelect> = [];
  const transferCards: Array<typeof schema.flashcards.$inferSelect> = [];
  const now = Date.now();
  const initialFsrs = createInitialFsrsState(new Date(now));

  for (const item of data.upgraded) {
    const orig = byId.get(item.id);
    if (!orig) continue;

    const cleanFront = item.front.trim();
    const cleanBack = item.back.trim();
    const nextType =
      item.cardType === "cloze" || hasClozeSyntax(cleanFront) ? "cloze" : "qa";

    db.update(schema.flashcards)
      .set({
        front: cleanFront,
        back: cleanBack,
        cardType: nextType,
      })
      .where(eq(schema.flashcards.id, orig.id))
      .run();

    updatedCards.push({
      ...orig,
      front: cleanFront,
      back: cleanBack,
      cardType: nextType,
    });

    if (
      input.createTransferVariants &&
      item.transferFront?.trim() &&
      item.transferBack?.trim() &&
      transferCards.length < 2
    ) {
      const tFront = item.transferFront.trim();
      const tBack = item.transferBack.trim();
      const transferCard = {
        id: createId("card"),
        documentId: orig.documentId,
        highlightId: orig.highlightId,
        front: tFront,
        back: tBack,
        cardType: hasClozeSyntax(tFront) ? "cloze" : "qa",
        occlusionJson: null,
        unitIndex: orig.unitIndex,
        unitLabel: orig.unitLabel,
        ...initialFsrs,
        siblingGroupId: orig.siblingGroupId ?? orig.id,
        buriedUntil: null,
        isSuspended: 0,
        isLeech: 0,
        sourceQuizAttemptId: null,
        conceptId: orig.conceptId,
        isTransferVariant: 1,
        createdAt: now,
      };
      db.insert(schema.flashcards).values(transferCard).run();
      transferCards.push(transferCard);
    }
  }

  return {
    updatedCards,
    transferCards,
  };
}
