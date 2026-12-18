import { z } from "zod";

export const tocSourceSchema = z.enum([
  "native",
  "structure",
  "heuristic",
  "ai",
  "manual",
]);

export const tocItemSchema = z.object({
  id: z.string().min(1).max(120),
  title: z.string().trim().min(1).max(200),
  unitIndex: z.number().int().min(1),
  level: z.number().int().min(1).max(4),
  source: tocSourceSchema.optional(),
  anchor: z.string().max(160).optional(),
});

export const redetectTocSchema = z.object({
  mode: z.enum(["algorithm", "ai"]),
  locale: z.enum(["vi", "en"]).optional(),
});

export const updateTocSchema = z.object({
  toc: z.array(tocItemSchema).max(1000),
});

export const aiTocResponseSchema = z.object({
  items: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(160),
        unitIndex: z.number().int().min(1),
        level: z.number().int().min(1).max(4),
      })
    )
    .max(300),
});

export type RedetectTocInput = z.infer<typeof redetectTocSchema>;
export type UpdateTocInput = z.infer<typeof updateTocSchema>;
export type AiTocResponse = z.infer<typeof aiTocResponseSchema>;
