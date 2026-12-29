import { z } from "zod";

export const HIGHER_ORDER_STAGES = ["analyze", "evaluate", "create"] as const;
export type HigherOrderStage = (typeof HIGHER_ORDER_STAGES)[number];

export const LEARNING_METHOD_TAGS = [
  "fsrs_qa",
  "cloze",
  "occlusion",
  "quiz_mcq",
  "quiz_open",
  "feynman",
  "socratic",
  "retrieval_first",
  "transfer",
  "analyze",
  "evaluate",
  "create",
] as const;
export type LearningMethodTag = (typeof LEARNING_METHOD_TAGS)[number];

export const EXPERIMENT_METRICS = [
  "outcome_score",
  "retention_30d",
  "transfer_score",
  "calibration_kappa",
] as const;
export type ExperimentMetricTarget = (typeof EXPERIMENT_METRICS)[number];

export const EXPERIMENT_STATUSES = ["draft", "running", "completed"] as const;
export type ExperimentStatus = (typeof EXPERIMENT_STATUSES)[number];

export const generateBloomTaskSchema = z.object({
  action: z.literal("generate"),
  stage: z.enum(HIGHER_ORDER_STAGES),
  conceptIds: z.array(z.string().trim().min(1)).min(1).max(5),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export const submitBloomWorkSchema = z.object({
  action: z.literal("submit"),
  stage: z.enum(HIGHER_ORDER_STAGES),
  conceptIds: z.array(z.string().trim().min(1)).min(1).max(5),
  documentId: z.string().trim().min(1).nullable().optional(),
  courseId: z.string().trim().min(1).nullable().optional(),
  promptText: z.string().trim().min(5).max(3000),
  rubric: z.array(z.string().trim().min(2).max(400)).min(1).max(6),
  learnerResponse: z.string().trim().min(20).max(12000),
  selfRubricScores: z.array(z.number().min(0).max(2)).min(1).max(6),
  selfConfidence: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  promoteToClaim: z.boolean().optional().default(false),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export const bloomActionSchema = z.discriminatedUnion("action", [
  generateBloomTaskSchema,
  submitBloomWorkSchema,
]);

export const createExperimentSchema = z
  .object({
    title: z.string().trim().min(3).max(200),
    hypothesis: z.string().trim().max(1000).optional().default(""),
    scopeType: z.enum(["global", "course", "document"]).optional().default("global"),
    scopeId: z.string().trim().min(1).nullable().optional(),
    methodA: z.enum(LEARNING_METHOD_TAGS),
    methodB: z.enum(LEARNING_METHOD_TAGS),
    metricTarget: z.enum(EXPERIMENT_METRICS).optional().default("outcome_score"),
    assignmentSeed: z.number().int().min(1).max(100_000).optional().default(42),
  })
  .refine((v) => v.methodA !== v.methodB, {
    message: "Method A and Method B must be different",
  });

export const patchExperimentSchema = z.object({
  id: z.string().trim().min(1).max(200),
  status: z.enum(EXPERIMENT_STATUSES),
});

export type GenerateBloomTaskInput = z.input<typeof generateBloomTaskSchema>;
export type SubmitBloomWorkInput = z.input<typeof submitBloomWorkSchema>;
export type CreateExperimentInput = z.input<typeof createExperimentSchema>;

export interface GeneratedHigherOrderTask {
  stage: HigherOrderStage;
  bloomStageNumber: 5 | 6 | 7;
  conceptIds: string[];
  conceptTitles: string[];
  documentId: string | null;
  courseId: string | null;
  promptText: string;
  rubric: string[];
}

export interface HigherOrderSubmissionItem {
  id: string;
  stage: HigherOrderStage;
  bloomStageNumber: number;
  conceptIds: string[];
  promptText: string;
  rubric: string[];
  learnerResponse: string;
  selfRubricScores: number[];
  selfConfidence: 1 | 2 | 3 | null;
  evaluatedScore: number;
  feedbackMarkdown: string;
  gradingMode: "ai" | "self_rubric";
  linkedClaimId: string | null;
  createdAt: number;
}

export interface BloomLadderStageStat {
  stageNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  key: string;
  evidenceCount: number;
  avgScore: number | null;
}

export interface MethodAttributionRow {
  methodTag: string;
  sampleCount: number;
  avgOutcome: number;
  delayedRetention7d: number | null;
  delayedSampleCount: number;
  farTransferMean: number | null;
  calibrationKappa: number | null;
  liftVsBaseline: number;
  lowSampleWarning: boolean;
}

export interface ExperimentArmMetrics {
  method: string;
  assignedConceptCount: number;
  sampleCount: number;
  avgOutcome: number | null;
  delayedRetention7d: number | null;
  calibrationKappa: number | null;
}

export interface ExperimentEvaluationItem {
  id: string;
  title: string;
  hypothesis: string;
  scopeType: "global" | "course" | "document";
  scopeId: string | null;
  methodA: string;
  methodB: string;
  metricTarget: ExperimentMetricTarget;
  status: ExperimentStatus;
  assignmentSeed: number;
  startedAt: number;
  endedAt: number | null;
  armA: ExperimentArmMetrics;
  armB: ExperimentArmMetrics;
  winner: "methodA" | "methodB" | "tie" | "insufficient";
  deltaOutcome: number | null;
}

export interface EfficacyLabOverview {
  bloomLadder: BloomLadderStageStat[];
  methodAttribution: MethodAttributionRow[];
  experiments: ExperimentEvaluationItem[];
  recentSubmissions: HigherOrderSubmissionItem[];
  selectableConcepts: Array<{
    id: string;
    title: string;
    documentId: string;
    courseId: string | null;
    masteryTier: string;
  }>;
}
