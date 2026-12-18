import { z } from "zod";

export const visionActionSchema = z.enum([
  "explain_diagram",
  "extract_table_latex",
  "create_flashcard",
  "custom",
]);

export type VisionAction = z.infer<typeof visionActionSchema>;

export const visionRequestSchema = z.object({
  documentId: z.string().min(1),
  unitIndex: z.number().int().min(1).optional().default(1),
  unitLabel: z.string().max(120).optional().default(""),
  action: visionActionSchema.optional().default("explain_diagram"),
  imageDataUrl: z.string().min(32).max(6_000_000),
  customPrompt: z.string().max(2000).optional().default(""),
  providerId: z.string().optional(),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export type VisionRequestInput = z.infer<typeof visionRequestSchema>;

export const visionFlashcardSchema = z.object({
  front: z.string().min(4),
  back: z.string().min(1),
});

export interface VisionCaptureRequest {
  imageDataUrl: string;
  unitIndex: number;
  unitLabel: string;
  initialAction?: VisionAction;
}

export const pdfPageOcrRequestSchema = z.object({
  unitIndex: z.number().int().min(1),
  unitLabel: z.string().max(120).optional().default(""),
  imageDataUrl: z.string().min(32).max(8_000_000),
  providerId: z.string().optional(),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export type PdfPageOcrRequestInput = z.infer<typeof pdfPageOcrRequestSchema>;
