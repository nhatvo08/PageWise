import { z } from "zod";
import type { ImageOcclusionData } from "@/contracts";

export const occlusionMaskSchema = z.object({
  id: z.string().min(1).max(64),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  w: z.number().min(0.005).max(1),
  h: z.number().min(0.005).max(1),
  label: z.string().max(300).optional().default(""),
});

export const createOcclusionFlashcardsSchema = z.object({
  action: z.literal("create-occlusion"),
  documentId: z.string().min(1),
  unitIndex: z.number().int().min(1).optional().default(1),
  unitLabel: z.string().max(100).optional().default(""),
  title: z.string().max(240).optional().default(""),
  imageDataUrl: z.string().min(32).max(8_000_000),
  hideMode: z
    .enum(["hide_all_guess_one", "hide_one_guess_one"])
    .optional()
    .default("hide_all_guess_one"),
  masks: z.array(occlusionMaskSchema).min(1).max(25),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export function parseImageOcclusionData(
  raw: string | null | undefined
): ImageOcclusionData | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ImageOcclusionData>;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      typeof parsed.imageAssetUrl !== "string" ||
      !Array.isArray(parsed.masks) ||
      typeof parsed.activeMaskId !== "string"
    ) {
      return null;
    }
    return {
      version: 1,
      imageAssetUrl: parsed.imageAssetUrl,
      masks: parsed.masks,
      activeMaskId: parsed.activeMaskId,
      hideMode:
        parsed.hideMode === "hide_one_guess_one"
          ? "hide_one_guess_one"
          : "hide_all_guess_one",
    };
  } catch {
    return null;
  }
}

export const createFlashcardSchema = z.object({
  documentId: z.string().min(1),
  highlightId: z.string().optional(),
  siblingGroupId: z.string().max(120).optional(),
  sourceQuizAttemptId: z.string().max(120).optional(),
  front: z.string().trim().min(1).max(2000),
  back: z.string().trim().min(1).max(4000),
  cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
  unitIndex: z.number().int().min(1).optional().default(1),
  unitLabel: z.string().max(100).optional().default(""),
});

export const batchCreateFlashcardsSchema = z.object({
  action: z.literal("batch-create"),
  documentId: z.string().min(1),
  siblingGroupId: z.string().max(120).optional(),
  sourceQuizAttemptId: z.string().max(120).optional(),
  deduplicate: z.boolean().optional().default(false),
  cards: z
    .array(
      z.object({
        front: z.string().trim().min(1).max(2000),
        back: z.string().trim().min(1).max(4000),
        cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
        unitIndex: z.number().int().min(1).optional().default(1),
        unitLabel: z.string().max(100).optional().default(""),
        siblingGroupId: z.string().max(120).optional(),
      })
    )
    .min(1)
    .max(30),
});

export const aiGenerateFlashcardsSchema = z.object({
  action: z.literal("ai-generate"),
  documentId: z.string().min(1),
  source: z
    .enum(["unit", "range", "highlights", "notes"])
    .optional()
    .default("unit"),
  unitIndex: z.number().int().min(1).optional().default(1),
  startUnit: z.number().int().min(1).optional(),
  endUnit: z.number().int().min(1).optional(),
  cardStyle: z.enum(["qa", "cloze", "mixed"]).optional().default("mixed"),
  selectedText: z.string().max(4000).optional(),
  count: z.number().int().min(1).max(12).optional().default(5),
  previewOnly: z.boolean().optional().default(false),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export const generatedFlashcardsArraySchema = z.array(
  z.object({
    front: z.string().min(3),
    back: z.string().min(1),
    cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
    unitIndex: z.number().int().optional(),
    unitLabel: z.string().optional(),
  })
);

export const fsrsSnapshotSchema = z.object({
  stability: z.number(),
  difficulty: z.number(),
  scheduledDays: z.number().int(),
  reps: z.number().int(),
  lapses: z.number().int(),
  learningSteps: z.number().int(),
  state: z.number().int(),
  dueAt: z.number(),
  lastReviewAt: z.number().nullable(),
});

export const patchFlashcardSchema = z
  .object({
    action: z.enum(["undo_review", "unbury"]).optional(),
    front: z.string().trim().min(1).max(2000).optional(),
    back: z.string().trim().min(1).max(4000).optional(),
    rating: z.enum(["again", "hard", "good", "easy"]).optional(),
    isSuspended: z.boolean().optional(),
    isLeech: z.boolean().optional(),
    hintUsed: z.boolean().optional(),
    recallScore: z.number().min(0).max(1).optional(),
    confidenceLevel: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
    responseMs: z.number().int().min(0).max(3_600_000).optional(),
    reviewId: z.string().optional(),
    buriedSiblingIds: z.array(z.string()).optional(),
    previousIsLeech: z.boolean().optional(),
    previousState: fsrsSnapshotSchema.optional(),
  })
  .refine(
    (v) =>
      v.action === "undo_review" ||
      v.action === "unbury" ||
      v.front !== undefined ||
      v.back !== undefined ||
      v.rating !== undefined ||
      v.isSuspended !== undefined ||
      v.isLeech !== undefined,
    { message: "At least one update field or rating must be provided" }
  );

export type CreateFlashcardInput = z.infer<typeof createFlashcardSchema>;
export type BatchCreateFlashcardsInput = z.infer<
  typeof batchCreateFlashcardsSchema
>;
export type AiGenerateFlashcardsInput = z.infer<
  typeof aiGenerateFlashcardsSchema
>;
export type PatchFlashcardInput = z.infer<typeof patchFlashcardSchema>;
export type CreateOcclusionFlashcardsInput = z.infer<
  typeof createOcclusionFlashcardsSchema
>;
