import type { BloomLevel, StudyArtifactSource } from "@/contracts";
import type { QuizQuestion } from "./schemas";

export type { QuizQuestion };

export interface QuizQuestionResult {
  questionId: string;
  isCorrect: boolean;
  score: number;
  feedback: string;
  gradingStatus?: "graded" | "failed" | "self_grade_pending";
  suggestedScore?: number;
  matchedKeywords?: string[];
  missedKeywords?: string[];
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
  sourceType?: StudyArtifactSource;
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
