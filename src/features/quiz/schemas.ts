import { z } from "zod";
import type { BloomLevel } from "@/contracts";
import { openAiSafeRecord } from "@/lib/ai/json-schema-compat";

export interface QuizQuestion {
  sourceVerified?: boolean;
  sourceQuote?: string;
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

export const quizQuestionSchema = z.object({
  id: z.string().min(1).optional(),
  type: z.enum(["mcq", "open"]),
  question: z.string().trim().min(3).max(2000),
  options: z.array(z.string().trim().min(1).max(600)).min(2).max(6).optional(),
  optionExplanations: z.record(z.string(), z.string()).optional(),
  correctAnswer: z.string().trim().min(1).max(2000),
  explanation: z.string().max(3000).optional().default(""),
  hint: z.string().max(1000).optional(),
  sourceQuote: z.string().max(1000).optional(),
  sourceVerified: z.boolean().optional(),
  bloomLevel: z
    .enum(["understand", "apply", "case_study", "adaptive_mix"])
    .optional(),
  unitIndex: z.number().int().min(1).optional().default(1),
  unitLabel: z.string().max(120).optional().default(""),
});

export const offlineQuizSchema = z.object({
  mode: z.literal("offline").optional(),
  documentId: z.string().min(1),
  scope: z.enum(["unit", "book"]).optional().default("book"),
  unitIndex: z.number().int().min(1).optional(),
  sources: z
    .array(z.enum(["flashcards", "highlights", "concepts"]))
    .min(1)
    .optional()
    .default(["flashcards", "highlights", "concepts"]),
  count: z.number().int().min(1).max(30).optional().default(10),
  quizType: z.enum(["mcq", "open", "mixed"]).optional().default("mixed"),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export const manualQuizSchema = z.object({
  mode: z.literal("manual").optional(),
  documentId: z.string().min(1),
  title: z.string().trim().min(1).max(200),
  scopeLabel: z.string().max(120).optional().default(""),
  questions: z.array(quizQuestionSchema).min(1).max(50),
});

export const updateManualQuizSchema = z.object({
  action: z.literal("update_manual"),
  quizId: z.string().min(1),
  title: z.string().trim().min(1).max(200).optional(),
  scopeLabel: z.string().max(120).optional(),
  questions: z.array(quizQuestionSchema).min(1).max(50),
});

export const upgradeQuizSchema = z.object({
  mode: z.literal("upgrade"),
  quizId: z.string().min(1),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export const selfGradeSchema = z.object({
  action: z.literal("submit_self_grade"),
  quizId: z.string().min(1),
  attemptId: z.string().min(1),
  grades: z.record(
    z.string(),
    z.union([z.literal(0), z.literal(0.5), z.literal(1)])
  ),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export type OfflineQuizInput = z.infer<typeof offlineQuizSchema>;
export type ManualQuizInput = z.input<typeof manualQuizSchema>;
export type UpdateManualQuizInput = z.input<typeof updateManualQuizSchema>;
export type UpgradeQuizInput = z.infer<typeof upgradeQuizSchema>;
export type SelfGradeInput = z.infer<typeof selfGradeSchema>;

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
  selfGradeMode: z.boolean().optional(),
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
