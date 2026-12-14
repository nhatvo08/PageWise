import { z } from "zod";

export const generateSummarySchema = z.object({
  documentId: z.string().min(1),
  scope: z.enum(["unit", "book"]).optional().default("book"),
  format: z
    .enum(["overview", "study_guide", "glossary", "cheatsheet"])
    .optional()
    .default("overview"),
  unitIndex: z.number().int().min(1).optional().default(1),
  forceRegenerate: z.boolean().optional().default(false),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export const repairMermaidSchema = z.object({
  action: z.literal("repair_mermaid"),
  summaryId: z.string().min(1),
  errorMessage: z.string().max(1000).optional().default("Syntax error"),
});

export const summaryOutSchema = z.object({
  summaryMarkdown: z.string().min(20),
  mermaidCode: z.string().min(10),
});

export type GenerateSummaryInput = z.infer<typeof generateSummarySchema>;
export type RepairMermaidInput = z.infer<typeof repairMermaidSchema>;
