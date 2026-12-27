import { z } from "zod";
import type { LearningMode } from "@/contracts";

export const masteryTierSchema = z.enum([
  "unseen",
  "fragile",
  "practicing",
  "cram_ready",
  "verified",
]);
export type MasteryTier = z.infer<typeof masteryTierSchema>;

export const conceptRelationTypeSchema = z.enum([
  "prerequisite",
  "confusable",
  "part_of",
  "transfers_to",
]);
export type ConceptRelationType = z.infer<typeof conceptRelationTypeSchema>;

export const extractionSourceSchema = z.enum([
  "lazy_ai",
  "toc_fallback",
  "manual",
  "highlight",
]);
export type ExtractionSource = z.infer<typeof extractionSourceSchema>;

export const evidenceEventTypeSchema = z.enum([
  "flashcard_review",
  "quiz_item",
  "feynman",
  "transfer_probe",
  "micro_retrieval",
  "escape_hatch",
  "diagnostic_repair",
]);
export type EvidenceEventType = z.infer<typeof evidenceEventTypeSchema>;

export const misconceptionSourceSchema = z.enum([
  "quiz",
  "feynman",
  "chat",
  "leech_card",
  "transfer",
  "manual",
]);
export type MisconceptionSourceType = z.infer<typeof misconceptionSourceSchema>;

export const misconceptionStatusSchema = z.enum([
  "active",
  "probing",
  "resolved",
]);
export type MisconceptionStatus = z.infer<typeof misconceptionStatusSchema>;

export const createConceptSchema = z.object({
  documentId: z.string().min(1),
  courseId: z.string().min(1).nullable().optional(),
  title: z.string().trim().min(1).max(160),
  shortDefinition: z.string().max(1000).optional().default(""),
  unitIndex: z.number().int().min(1).optional().default(1),
  unitLabel: z.string().max(120).optional().default(""),
  sourceQuote: z.string().max(1000).optional().default(""),
  importanceWeight: z.number().min(0.2).max(5).optional().default(1),
});
export type CreateConceptInput = z.input<typeof createConceptSchema>;

export const updateConceptSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  shortDefinition: z.string().max(1000).optional(),
  importanceWeight: z.number().min(0.2).max(5).optional(),
  unitIndex: z.number().int().min(1).optional(),
  unitLabel: z.string().max(120).optional(),
});
export type UpdateConceptInput = z.infer<typeof updateConceptSchema>;

export const extractConceptsRequestSchema = z.object({
  documentId: z.string().min(1),
  unitIndex: z.number().int().min(1).optional(),
  courseId: z.string().min(1).optional(),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
  mode: z.enum(["lazy_ai", "toc_fallback"]).optional().default("lazy_ai"),
  force: z.boolean().optional().default(false),
  providerId: z.string().optional(),
});
export type ExtractConceptsRequest = z.input<typeof extractConceptsRequestSchema>;

export const recordEvidenceSchema = z.object({
  conceptId: z.string().min(1).nullable().optional(),
  documentId: z.string().min(1),
  courseId: z.string().min(1).nullable().optional(),
  sessionId: z.string().min(1).nullable().optional(),
  eventType: evidenceEventTypeSchema,
  assisted: z.boolean().optional().default(false),
  confidenceLevel: z.union([z.literal(1), z.literal(2), z.literal(3)]).nullable().optional(),
  outcomeScore: z.number().min(0).max(1).nullable().optional(),
  delayHoursSincePrev: z.number().min(0).nullable().optional(),
  responseMs: z.number().int().min(0).max(3_600_000).nullable().optional(),
  learningMode: z.enum(["deep_mastery", "exam_cram"]).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});
export type RecordEvidenceInput = z.input<typeof recordEvidenceSchema>;

export const recordMisconceptionSchema = z.object({
  conceptId: z.string().min(1),
  documentId: z.string().min(1),
  patternSummary: z.string().trim().min(2).max(400),
  learnerBelief: z.string().max(800).optional().default(""),
  correctModel: z.string().max(800).optional().default(""),
  sourceType: misconceptionSourceSchema.optional().default("manual"),
  sourceRefId: z.string().nullable().optional(),
  severity: z.enum(["low", "medium", "high"]).optional().default("medium"),
});
export type RecordMisconceptionInput = z.input<typeof recordMisconceptionSchema>;

export const updateMisconceptionSchema = z.object({
  misconceptionId: z.string().min(1),
  status: misconceptionStatusSchema,
});

export const extractedUnitConceptsAiSchema = z.object({
  concepts: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(140),
        shortDefinition: z.string().trim().min(4).max(400),
        sourceQuote: z.string().trim().max(320).optional().default(""),
        importanceWeight: z.number().min(0.5).max(3).optional().default(1),
      })
    )
    .min(1)
    .max(8),
  edges: z
    .array(
      z.object({
        sourceTitle: z.string().trim().min(1),
        targetTitle: z.string().trim().min(1),
        relationType: conceptRelationTypeSchema,
        rationale: z.string().max(240).optional().default(""),
      })
    )
    .max(16)
    .optional()
    .default([]),
});

export interface ConceptItem {
  id: string;
  documentId: string;
  documentTitle?: string;
  courseId: string | null;
  canonicalConceptId: string | null;
  slug: string;
  title: string;
  shortDefinition: string;
  unitIndex: number;
  unitLabel: string;
  sourceQuote: string;
  extractionSource: ExtractionSource;
  importanceWeight: number;
  stabilityDays: number;
  difficulty: number;
  retrievabilityCache: number;
  nextReviewAt: number | null;
  lastUnassistedAt: number | null;
  masteryTier: MasteryTier;
  scaffoldLevel: number;
  unassistedStreak: number;
  transferPassedCount: number;
  verifiedAt: number | null;
  calibrationSamples: number;
  brierScoreEma: number | null;
  calibrationKappa: number | null;
  overconfidenceBias: number;
  activeMisconceptionsCount: number;
  prerequisiteGapsCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface ConceptEdgeItem {
  id: string;
  sourceConceptId: string;
  targetConceptId: string;
  sourceTitle?: string;
  targetTitle?: string;
  relationType: ConceptRelationType;
  weight: number;
  rationale: string;
  createdAt: number;
}

export interface MisconceptionItem {
  id: string;
  conceptId: string;
  conceptTitle?: string;
  documentId: string;
  documentTitle?: string;
  patternSummary: string;
  learnerBelief: string;
  correctModel: string;
  sourceType: MisconceptionSourceType;
  sourceRefId: string | null;
  severity: "low" | "medium" | "high";
  status: MisconceptionStatus;
  occurrences: number;
  lastSeenAt: number;
  resolvedAt: number | null;
  createdAt: number;
}

export interface EvidenceEventItem {
  id: string;
  conceptId: string | null;
  documentId: string;
  courseId: string | null;
  sessionId: string | null;
  eventType: EvidenceEventType;
  assisted: boolean;
  confidenceLevel: number | null;
  outcomeScore: number | null;
  delayHoursSincePrev: number | null;
  responseMs: number | null;
  learningModeSnapshot: LearningMode;
  createdAt: number;
}

export interface ConceptMasteryOverview {
  totalConcepts: number;
  tierCounts: Record<MasteryTier, number>;
  activeMisconceptionsCount: number;
  avgCalibrationKappa: number | null;
  overconfidentConceptsCount: number;
  concepts: ConceptItem[];
  activeMisconceptions: MisconceptionItem[];
  documents: Array<{ id: string; title: string; totalUnits: number }>;
  courses: Array<{ id: string; title: string; learningMode: LearningMode }>;
}

export interface ConceptDetailResponse {
  concept: ConceptItem;
  edges: ConceptEdgeItem[];
  misconceptions: MisconceptionItem[];
  recentEvidence: EvidenceEventItem[];
}
