import { z } from "zod";
import type { CrossDocCitation } from "./schemas";
export const planInput = z.object({
  locale: z.enum(["vi", "en"]).default("vi"),
  weights: z.record(z.string(), z.number().min(1).max(5)).default({}),
});
export const planPatch = z.object({ id: z.string().min(1), status: z.enum(["todo", "in_progress", "done"]) });
export interface StudyPlan {
  examDate: string | null;
  weights: Record<string, number>;
  generatedAt: number;
  ai: boolean;
  steps: (z.infer<typeof planPatch> & {
    date: string;
    documentId: string;
    unitIndex: number;
    end: number;
    goal: string;
    practice: string;
  })[];
}
export const graphInput = z.object({ locale: z.enum(["vi", "en"]).default("vi"), force: z.boolean().default(false) });
const index = z.number().int().positive();
export const graphSchema = z.object({
  concepts: z
    .array(z.object({ name: z.string().min(1).max(100), definition: z.string().max(1000), sources: z.array(index).min(1) }))
    .min(1)
    .max(40),
  edges: z
    .array(
      z.object({ from: index, to: index, type: z.enum(["builds_on", "contrasts_with", "contradicts", "example_of", "requires"]) }),
    )
    .max(100),
  contradictions: z.array(z.object({ claim: z.string().max(1200), a: index, b: index })).max(30),
});
export type KnowledgeGraph = z.infer<typeof graphSchema> & { citations: CrossDocCitation[]; signature: string; locale: string };
