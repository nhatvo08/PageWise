import type { CardLimits } from "@/contracts/card-limits";
import { type EmbeddingStats } from "@/lib/ai/retrieval";
import type { DelayedRetentionMetric } from "./retention";

export type MasteryStatus = "weak" | "developing" | "strong" | "untested";

export interface QuizQuestionLite {
  sourceVerified?: boolean;
  id: string;
  question: string;
  unitIndex?: number;
  unitLabel?: string;
}

export interface UnitMasteryItem {
  unitIndex: number;
  unitLabel: string;
  fallbackQuizAt?: number;
  quizCorrect: number;
  quizTotal: number;
  flashcardsTotal: number;
  flashcardsReviewed: number;
  flashcardsDue: number;
  flashcardsLapses: number;
  avgFlashcardStability: number | null;
  latestFeynmanScore: number | null;
  feynmanVerdict: string;
  notesCount: number;
  highlightsCount: number;
  masteryScore: number | null;
  status: MasteryStatus;
  missedTopics: string[];
}

export type StudyPlanStepKind =
  | "review_flashcards"
  | "remedial_quiz"
  | "socratic_drill"
  | "feynman_check"
  | "revisit"
  | "continue_reading"
  | "build_quiz";

export interface StudyPlanStep {
  id: string;
  kind: StudyPlanStepKind;
  estimatedMinutes: number;
  unitIndex?: number;
  unitLabel?: string;
  count?: number;
  score?: number | null;
  topicPreview?: string;
}

export interface DocumentMasteryReport {
  documentId: string;
  overallScore: number | null;
  coveragePercent: number;
  testedUnitsCount: number;
  totalUnits: number;
  currentUnit: number;
  dailyGoalMinutes: number;
  remainingMinutes: number;
  goalReached: boolean;
  optionalSteps: StudyPlanStep[];
  hasChatProvider: boolean;
  retentionRate7d: number | null;
  delayedRetention7d?: DelayedRetentionMetric;
  documentFeynmanScore: number | null;
  documentFeynmanVerdict: string;
  weakSpotCount: number;
  dueFlashcardsCount: number;
  cardLimits?: CardLimits;
  waitingFlashcardsCount: number;
  totalQuizAttempts: number;
  totalFeynmanChecks: number;
  units: UnitMasteryItem[];
  weakSpots: UnitMasteryItem[];
  studyPlan: StudyPlanStep[];
  embeddings: EmbeddingStats;
}

export interface QuizDecayConfig {
  graceDays?: number;
  ratePerDay?: number;
  floor?: number;
}
