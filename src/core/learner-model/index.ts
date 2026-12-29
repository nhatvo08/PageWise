import { createRegistry, type RegistryEntry } from "../registry";

/**
 * Pure client-safe contracts & plugin socket for Pillar 3 (Longitudinal Learner Model).
 *
 * NEVER import `@/db`, `node:fs`, `better-sqlite3`, `@/features/*`, or `@/lib/*` here.
 */

export const ERROR_TAXONOMY_CATEGORIES = [
  "boundary_condition_miss",
  "causal_reversal",
  "confusable_swap",
  "overgeneralization",
  "premature_closure",
  "formula_without_model",
  "prerequisite_gap",
  "uncategorized",
] as const;

export type ErrorTaxonomyCategory = (typeof ERROR_TAXONOMY_CATEGORIES)[number];

export type TransferScope = "near" | "far";

export type ConceptDiagnosisTag =
  | "mastered"
  | "illusion_of_competence"
  | "prerequisite_blocked"
  | "weak_transfer"
  | "needs_review"
  | "unseen";

export interface LearnerConceptNode {
  id: string;
  canonicalKey: string;
  title: string;
  documentId: string;
  courseId: string | null;
  stabilityDays: number;
  difficulty: number;
  masteryTier: string;
  lastUnassistedAt: number | null;
  nextReviewAt: number | null;
  activeMisconceptionsCount: number;
  errorCategories: ErrorTaxonomyCategory[];
}

export interface LearnerGraphEdge {
  sourceConceptId: string;
  targetConceptId: string;
  relationType: "prerequisite" | "confusable" | "part_of" | "transfers_to";
  weight: number;
}

export interface LearnerEventRecord {
  id: string;
  conceptId: string;
  eventType: string;
  assisted: boolean;
  confidenceLevel: 1 | 2 | 3 | null;
  outcomeScore: number | null;
  delayHoursSincePrev: number | null;
  transferScope: TransferScope | null;
  createdAt: number;
}

export interface LearnerMisconceptionRecord {
  id: string;
  conceptId: string;
  patternSummary: string;
  errorCategory: ErrorTaxonomyCategory;
  severity: string;
  status: string;
  occurrences: number;
}

export interface LearnerModelInput {
  concepts: LearnerConceptNode[];
  edges: LearnerGraphEdge[];
  events: LearnerEventRecord[];
  misconceptions: LearnerMisconceptionRecord[];
  nowMs: number;
}

export interface ConceptBeliefEstimate {
  conceptId: string;
  canonicalKey: string;
  title: string;
  pKnow: number;
  pIllusion: number;
  predictedRetentionNow: number;
  nearTransferScore: number | null;
  farTransferScore: number | null;
  prerequisiteRisk: number;
  rootCausePrerequisiteIds: string[];
  reviewPriority: number;
  diagnosisTag: ConceptDiagnosisTag;
  evidenceCount: number;
}

export interface MissingPrerequisiteAlert {
  prerequisiteConceptId: string;
  prerequisiteTitle: string;
  pKnow: number;
  blockingConceptIds: string[];
  blockingTitles: string[];
  severityScore: number;
}

export interface RecurringErrorPattern {
  category: ErrorTaxonomyCategory;
  totalOccurrences: number;
  affectedConceptIds: string[];
  sampleSummaries: string[];
}

export interface LongitudinalLearnerSnapshot {
  engineId: string;
  engineVersion: string;
  evaluatedAt: number;
  estimates: ConceptBeliefEstimate[];
  missingPrerequisites: MissingPrerequisiteAlert[];
  illusionConcepts: ConceptBeliefEstimate[];
  recurringErrors: RecurringErrorPattern[];
  reviewQueue: ConceptBeliefEstimate[];
  summary: {
    totalConcepts: number;
    masteredCount: number;
    illusionCount: number;
    prerequisiteBlockedCount: number;
    weakTransferCount: number;
    avgPKnow: number;
    avgTransferCompetence: number | null;
  };
}

export interface LearnerModelEngine extends RegistryEntry {
  id: string;
  name: string;
  version: string;
  description: string;
  /**
   * Produces a full multidimensional longitudinal estimate across the learner's
   * concept graph at `input.nowMs`.
   */
  estimate(input: LearnerModelInput): LongitudinalLearnerSnapshot;
  /**
   * Predicts P(correct unassisted outcome) for `targetConceptId` at `nowMs`,
   * used by the Offline Replay & Research Benchmark Harness (AUC / Brier / ECE).
   */
  predictNextOutcome(
    input: LearnerModelInput,
    targetConceptId: string,
    nowMs: number
  ): number;
}

export const learnerModelRegistry = createRegistry<LearnerModelEngine>(
  "learnerModel",
  { allowOverride: true }
);

export function isErrorTaxonomyCategory(
  value: unknown
): value is ErrorTaxonomyCategory {
  return (
    typeof value === "string" &&
    (ERROR_TAXONOMY_CATEGORIES as readonly string[]).includes(value)
  );
}
