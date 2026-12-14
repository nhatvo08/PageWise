import { z } from "zod";

export const createNoteSchema = z.object({
  documentId: z.string().min(1),
  title: z.string().max(300).optional().default(""),
  content: z.string().max(100000).optional().default(""),
  category: z
    .enum(["general", "key_idea", "question", "review"])
    .optional()
    .default("general"),
  tags: z
    .array(z.string().trim().min(1).max(40))
    .max(20)
    .optional()
    .default([]),
  unitIndex: z.number().int().min(1).nullable().optional().default(null),
  unitLabel: z.string().max(120).optional().default(""),
  isPinned: z.boolean().optional().default(false),
  sourceType: z
    .enum(["manual", "ai_chat", "summary", "merged_highlights"])
    .optional()
    .default("manual"),
});

export const updateNoteSchema = z.object({
  title: z.string().max(300).optional(),
  content: z.string().max(100000).optional(),
  category: z.enum(["general", "key_idea", "question", "review"]).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  unitIndex: z.number().int().min(1).nullable().optional(),
  unitLabel: z.string().max(120).optional(),
  isPinned: z.boolean().optional(),
});

export const noteAiSchema = z.object({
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

export const feynmanSchema = z.object({
  score: z.number().min(0).max(100).optional().default(75),
  verdict: z.string().optional().default(""),
  feedbackMarkdown: z.string().min(10),
});

export const noteCardsSchema = z.array(
  z.object({
    front: z.string().min(3),
    back: z.string().min(1),
    cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
  })
);

export type CreateNoteInput = z.infer<typeof createNoteSchema>;
export type UpdateNoteInput = z.infer<typeof updateNoteSchema>;
export type NoteAiInput = z.infer<typeof noteAiSchema>;
export type NoteAiAction = NoteAiInput["action"];

export interface NoteAiResultState {
  action: "refine" | "summarize" | "feynman_check" | "draft_from_unit";
  markdown: string;
  score?: number | null;
  verdict?: string;
}
