import { z } from "zod";
import type { LearningMode } from "@/contracts";

export const studySessionScopeSchema = z.enum(["global", "course", "document"]);
export type StudySessionScope = z.infer<typeof studySessionScopeSchema>;

export const studyStepKindSchema = z.enum([
  "flashcard",
  "misconception_repair",
  "leech_repair",
  "transfer_probe",
]);
export type StudyStepKind = z.infer<typeof studyStepKindSchema>;

export const createStudySessionSchema = z.object({
  scopeType: studySessionScopeSchema.optional().default("global"),
  scopeId: z.string().min(1).nullable().optional(),
  learningMode: z.enum(["deep_mastery", "exam_cram"]).optional().default("deep_mastery"),
  budgetMinutes: z.coerce.number().int().min(5).max(90).optional().default(15),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
  forceNew: z.boolean().optional().default(false),
});
export type CreateStudySessionInput = z.input<typeof createStudySessionSchema>;

export const submitStudyStepSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("complete_step"),
    stepId: z.string().min(1),
    activeDeltaSeconds: z.number().int().min(0).max(3600).optional().default(0),
    confidenceLevel: z.union([z.literal(1), z.literal(2), z.literal(3)]).nullable().optional(),
    responseMs: z.number().int().min(0).max(3_600_000).nullable().optional(),
    // For flashcard step
    rating: z.enum(["again", "hard", "good", "easy"]).optional(),
    hintUsed: z.boolean().optional().default(false),
    // For misconception_repair / leech_repair / transfer_probe
    learnerAnswer: z.string().max(4000).optional(),
    selfScore: z.number().min(0).max(1).nullable().optional(),
    resolved: z.boolean().optional(),
    // For transfer_probe
    scenario: z.string().max(1200).optional(),
    taskPrompt: z.string().max(600).optional(),
    rubric: z.array(z.string()).max(6).optional(),
    locale: z.enum(["vi", "en"]).optional().default("vi"),
  }),
  z.object({
    action: z.literal("finish"),
    activeDeltaSeconds: z.number().int().min(0).max(3600).optional().default(0),
  }),
  z.object({
    action: z.literal("abandon"),
  }),
]);
export type SubmitStudyStepInput = z.input<typeof submitStudyStepSchema>;

export interface StudySessionPlanItem {
  id: string;
  kind: StudyStepKind;
  estimatedSeconds: number;
  priorityScore: number;
  reasonTag: "golden_zone" | "misconception" | "leech_diverted" | "transfer_verify" | "exam_priority" | "backlog_recovery";
  documentId: string;
  documentTitle: string;
  unitIndex: number;
  unitLabel: string;
  conceptId: string | null;
  conceptTitle: string;
  // Kind-specific payloads
  flashcardId?: string;
  front?: string;
  back?: string;
  cardType?: string;
  lapses?: number;
  shouldPromptConfidence?: boolean;
  misconceptionId?: string;
  patternSummary?: string;
  correctModel?: string;
}

export interface StudySessionStepRecord {
  stepId: string;
  kind: StudyStepKind;
  conceptId: string | null;
  outcomeScore: number;
  confidenceLevel: 1 | 2 | 3 | null;
  passed: boolean;
  promotedToTier?: string | null;
  resolvedMisconception?: boolean;
  repairedLeech?: boolean;
  feedback?: string;
  completedAt: number;
}

export interface StudySessionReceipt {
  completedCount: number;
  totalPlanned: number;
  deferredCount: number;
  activeSeconds: number;
  verifiedPromotedCount: number;
  cramReadyPromotedCount: number;
  misconceptionsResolvedCount: number;
  leechesRepairedCount: number;
  sessionKappa: number | null;
  avgOutcomeScore: number | null;
  nextRecommendedReviewAt: number | null;
}

export interface StudySessionState {
  id: string;
  scopeType: StudySessionScope;
  scopeId: string | null;
  learningMode: LearningMode;
  budgetMinutes: number;
  status: "active" | "completed" | "abandoned";
  deferredCount: number;
  estimatedTotalSeconds: number;
  items: StudySessionPlanItem[];
  completedSteps: StudySessionStepRecord[];
  activeSeconds: number;
  receipt: StudySessionReceipt | null;
  startedAt: number;
  completedAt: number | null;
}

export interface StudyLauncherContext {
  activeSession: StudySessionState | null;
  documents: Array<{ id: string; title: string; dueCount: number }>;
  courses: Array<{
    id: string;
    title: string;
    learningMode: LearningMode;
    examDate: string | null;
  }>;
  hasAiProvider: boolean;
}
