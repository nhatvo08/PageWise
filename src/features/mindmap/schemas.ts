import { z } from "zod";

export const generateSummarySchema = z.object({
  mode: z.enum(["ai", "deterministic", "upgrade"]).optional().default("ai"),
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

export const deterministicSummarySchema = z.object({
  mode: z.literal("deterministic").optional(),
  documentId: z.string().min(1),
  scope: z.enum(["unit", "book"]).optional().default("book"),
  format: z
    .enum(["overview", "study_guide", "glossary", "cheatsheet"])
    .optional()
    .default("overview"),
  unitIndex: z.number().int().min(1).optional().default(1),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export const updateSummaryManualSchema = z.object({
  action: z.literal("update_manual").optional(),
  summaryId: z.string().min(1),
  summaryMarkdown: z.string().max(120000).optional(),
  mermaidCode: z.string().max(40000).optional(),
});

export const upgradeSummarySchema = z.object({
  mode: z.literal("upgrade"),
  summaryId: z.string().min(1),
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
export type DeterministicSummaryInput = z.infer<typeof deterministicSummarySchema>;
export type UpdateSummaryManualInput = z.infer<typeof updateSummaryManualSchema>;
export type UpgradeSummaryInput = z.infer<typeof upgradeSummarySchema>;
export type RepairMermaidInput = z.infer<typeof repairMermaidSchema>;
