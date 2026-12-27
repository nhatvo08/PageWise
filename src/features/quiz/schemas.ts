import { z } from "zod";
import type { BloomLevel } from "@/contracts";
import { openAiSafeRecord } from "@/lib/ai/json-schema-compat";

export interface QuizQuestion {
  sourceVerified?: boolean;
  id: string;
  type: "mcq" | "open";
  question: string;
  options?: string[];
  optionExplanations?: Record<string, string>;
  correctAnswer: string;
  explanation: string;
  hint?: string;
  bloomLevel?: BloomLevel;
  unitIndex: number;
  unitLabel: string;
}

export const generateQuizSchema = z.object({
  documentId: z.string().min(1),
  startUnit: z.number().int().min(1).optional().default(1),
  endUnit: z.number().int().min(1).optional().default(1),
  remedial: z.boolean().optional(),
  wholeBook: z.boolean().optional().default(false),
  scope: z.enum(["unit", "range", "book", "notes", "mistakes"]).optional(),
  bloomLevel: z
    .enum(["understand", "apply", "case_study", "adaptive_mix"])
    .optional()
    .default("adaptive_mix"),
  count: z.number().int().min(2).max(12).optional().default(5),
  quizType: z.enum(["mcq", "open", "mixed"]).optional().default("mixed"),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export const quizResponseSchema = z.object({
  title: z.string().optional(),
  questions: z
    .array(
      z.object({
        id: z.string().optional(),
        type: z.enum(["mcq", "open"]),
        question: z.string().min(4),
        options: z.array(z.string()).optional(),
        optionExplanations: openAiSafeRecord(z.string()).optional(),
        correctAnswer: z.string().min(1),
        explanation: z.string().optional().default(""),
        hint: z.string().optional().default(""),
        bloomLevel: z
          .enum(["understand", "apply", "case_study", "adaptive_mix"])
          .optional(),
        documentId: z.string().optional(),
        unitIndex: z.number().int().optional(),
        unitLabel: z.string().optional(),
      })
    )
    .min(1),
});

export const gradeQuizSchema = z.object({
  quizId: z.string().min(1),
  retryAttemptId: z.string().min(1).optional(),
  answers: z.record(z.string(), z.string()),
  confidences: z
    .record(z.string(), z.union([z.literal(1), z.literal(2), z.literal(3)]))
    .optional(),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export const openGradeArraySchema = z.array(
  z.object({
    id: z.string(),
    score: z.number().min(0).max(1),
    isCorrect: z.boolean(),
    feedback: z.string(),
  })
);

export type GenerateQuizInput = z.infer<typeof generateQuizSchema>;
export type GradeQuizInput = z.infer<typeof gradeQuizSchema>;
