import { z } from "zod";

export const createBookmarkSchema = z.object({
  documentId: z.string().min(1),
  unitIndex: z.number().int().min(1),
  unitLabel: z.string().max(120).optional().default(""),
  title: z.string().max(240).optional().default(""),
  note: z.string().max(2000).optional().default(""),
});

export const updateBookmarkSchema = z.object({
  title: z.string().max(240).optional(),
  note: z.string().max(2000).optional(),
});

export type CreateBookmarkInput = z.infer<typeof createBookmarkSchema>;
export type UpdateBookmarkInput = z.infer<typeof updateBookmarkSchema>;
