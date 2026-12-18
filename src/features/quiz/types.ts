import type { BloomLevel } from "@/contracts";
import type { QuizQuestion } from "./schemas";

export type { QuizQuestion };

export interface QuizQuestionResult {
  questionId: string;
  isCorrect: boolean;
  score: number;
  feedback: string;
  gradingStatus?: "graded" | "failed";
}

export interface QuizAttempt {
  id: string;
  score: number;
  maxScore: number;
  answers: Record<string, string>;
  results: QuizQuestionResult[];
}

export interface QuizItem {
  id: string;
  title: string;
  scopeLabel: string;
  questions: QuizQuestion[];
  attemptCount?: number;
  latestAttempt: QuizAttempt | null;
}

export interface QuizExternalTrigger {
  scope: "unit" | "range" | "book" | "notes" | "mistakes";
  startUnit?: number;
  endUnit?: number;
  bloomLevel?: BloomLevel;
  autoGenerate?: boolean;
  remedial?: boolean;
  nonce: number;
}
