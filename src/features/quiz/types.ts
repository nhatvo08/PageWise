import type { BloomLevel } from "@/contracts";
import type { QuizQuestion } from "./schemas";

export type { QuizQuestion };

export interface QuizAttempt {
  id: string;
  score: number;
  maxScore: number;
  answers: Record<string, string>;
  results: Array<{
    questionId: string;
    isCorrect: boolean;
    score: number;
    feedback: string;
  }>;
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
  nonce: number;
}
