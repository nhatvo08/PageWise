import { z } from "zod";

export const createFlashcardSchema = z.object({
  documentId: z.string().min(1),
  highlightId: z.string().optional(),
  front: z.string().min(1).max(2000),
  back: z.string().min(1).max(4000),
  cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
  unitIndex: z.number().int().min(1).optional().default(1),
  unitLabel: z.string().max(100).optional().default(""),
});

export const batchCreateFlashcardsSchema = z.object({
  action: z.literal("batch-create"),
  documentId: z.string().min(1),
  cards: z
    .array(
      z.object({
        front: z.string().min(1).max(2000),
        back: z.string().min(1).max(4000),
        cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
        unitIndex: z.number().int().min(1).optional().default(1),
        unitLabel: z.string().max(100).optional().default(""),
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

export type CreateFlashcardInput = z.infer<typeof createFlashcardSchema>;
export type BatchCreateFlashcardsInput = z.infer<
  typeof batchCreateFlashcardsSchema
>;
export type AiGenerateFlashcardsInput = z.infer<
  typeof aiGenerateFlashcardsSchema
>;
