import { z } from "zod";
import {
  PRIVACY_SCOPES,
  PROVENANCE_ORIGINS,
  type PrivacyScope,
  type ProvenanceOrigin,
} from "@/core";

export const CLAIM_STANCES = [
  "believe",
  "tentative",
  "questioning",
  "rejected",
] as const;
export type ClaimStance = (typeof CLAIM_STANCES)[number];

export const CLAIM_STATUSES = ["active", "superseded", "archived"] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const CLAIM_CHANGE_TYPES = [
  "refinement",
  "correction",
  "reversal",
  "evidence_update",
] as const;
export type ClaimChangeType = (typeof CLAIM_CHANGE_TYPES)[number];

export const READING_INTENTS = [
  "explore",
  "solve_problem",
  "verify_claim",
  "exam_prep",
  "deep_synthesis",
] as const;
export type ReadingIntent = (typeof READING_INTENTS)[number];

export const MEMORY_ENTITY_TYPES = [
  "document",
  "note",
  "concept",
  "claim",
] as const;
export type MemoryEntityType = (typeof MEMORY_ENTITY_TYPES)[number];

export const KNOWLEDGE_EDGE_RELATIONS = [
  "supports",
  "contradicts",
  "refines",
  "supersedes",
  "inspired_by",
  "evidence_for",
] as const;
export type KnowledgeEdgeRelation = (typeof KNOWLEDGE_EDGE_RELATIONS)[number];

export const createClaimSchema = z.object({
  statement: z.string().trim().min(3).max(2000),
  stance: z.enum(CLAIM_STANCES).optional().default("tentative"),
  confidence: z.number().min(0).max(1).optional().default(0.6),
  domainTag: z.string().trim().max(120).optional().default(""),
  originDocumentId: z.string().trim().min(1).nullable().optional(),
  originNoteId: z.string().trim().min(1).nullable().optional(),
  conceptId: z.string().trim().min(1).nullable().optional(),
  acquisitionContextId: z.string().trim().min(1).nullable().optional(),
  sourceExcerpt: z.string().trim().max(2000).optional().default(""),
  provenanceOrigin: z
    .enum(PROVENANCE_ORIGINS as [ProvenanceOrigin, ...ProvenanceOrigin[]])
    .optional()
    .default("human"),
  privacyMode: z
    .enum(PRIVACY_SCOPES as [PrivacyScope, ...PrivacyScope[]])
    .optional()
    .default("standard"),
});

export const reviseClaimSchema = z.object({
  statement: z.string().trim().min(3).max(2000).optional(),
  stance: z.enum(CLAIM_STANCES).optional(),
  confidence: z.number().min(0).max(1).optional(),
  status: z.enum(CLAIM_STATUSES).optional(),
  domainTag: z.string().trim().max(120).optional(),
  changeType: z.enum(CLAIM_CHANGE_TYPES).optional().default("refinement"),
  changeReason: z.string().trim().min(1).max(2000),
  triggerEvidenceRef: z.string().trim().max(500).optional().default(""),
});

export const upsertAcquisitionContextSchema = z.object({
  entityType: z.enum(["document", "note", "course", "claim"]),
  entityId: z.string().trim().min(1).max(200),
  projectOrGoal: z.string().trim().max(500).optional().default(""),
  guidingQuestion: z.string().trim().max(1000).optional().default(""),
  readingIntent: z.enum(READING_INTENTS).optional().default("explore"),
  mentalStateNote: z.string().trim().max(1000).optional().default(""),
});

export const createKnowledgeEdgeSchema = z
  .object({
    sourceType: z.enum(MEMORY_ENTITY_TYPES),
    sourceId: z.string().trim().min(1).max(200),
    targetType: z.enum(MEMORY_ENTITY_TYPES),
    targetId: z.string().trim().min(1).max(200),
    relationType: z.enum(KNOWLEDGE_EDGE_RELATIONS),
    rationale: z.string().trim().max(1000).optional().default(""),
    provenanceOrigin: z
      .enum(PROVENANCE_ORIGINS as [ProvenanceOrigin, ...ProvenanceOrigin[]])
      .optional()
      .default("human"),
  })
  .refine((v) => !(v.sourceType === v.targetType && v.sourceId === v.targetId), {
    message: "Cannot link an entity to itself",
  });

export const noteRevisionActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("snapshot"),
    noteId: z.string().trim().min(1).max(200),
    changeSummary: z.string().trim().max(300).optional().default(""),
  }),
  z.object({
    action: z.literal("restore"),
    noteId: z.string().trim().min(1).max(200),
    revisionId: z.string().trim().min(1).max(200),
  }),
]);

export type CreateClaimInput = z.infer<typeof createClaimSchema>;
export type ReviseClaimInput = z.infer<typeof reviseClaimSchema>;
export type UpsertAcquisitionContextInput = z.infer<
  typeof upsertAcquisitionContextSchema
>;
export type CreateKnowledgeEdgeInput = z.infer<typeof createKnowledgeEdgeSchema>;

export interface ClaimItem {
  id: string;
  statement: string;
  stance: ClaimStance;
  confidence: number;
  domainTag: string;
  originDocumentId: string | null;
  originNoteId: string | null;
  conceptId: string | null;
  acquisitionContextId: string | null;
  sourceExcerpt: string;
  provenanceOrigin: ProvenanceOrigin;
  privacyMode: PrivacyScope;
  status: ClaimStatus;
  revisionCount: number;
  createdAt: number;
  updatedAt: number;
  originDocumentTitle?: string;
  originNoteTitle?: string;
  conceptTitle?: string;
}

export interface ClaimRevisionItem {
  id: string;
  claimId: string;
  claimStatement?: string;
  previousStatement: string;
  newStatement: string;
  previousStance: ClaimStance;
  newStance: ClaimStance;
  previousConfidence: number;
  newConfidence: number;
  changeType: ClaimChangeType;
  changeReason: string;
  triggerEvidenceRef: string;
  createdAt: number;
}

export interface AcquisitionContextItem {
  id: string;
  entityType: "document" | "note" | "course" | "claim";
  entityId: string;
  projectOrGoal: string;
  guidingQuestion: string;
  readingIntent: ReadingIntent;
  mentalStateNote: string;
  capturedAt: number;
  updatedAt: number;
  entityTitle?: string;
}

export interface NoteRevisionItem {
  id: string;
  noteId: string;
  title: string;
  content: string;
  contentHash: string;
  triggerType: string;
  changeSummary: string;
  createdAt: number;
}

export interface KnowledgeEdgeItem {
  id: string;
  sourceType: MemoryEntityType;
  sourceId: string;
  sourceLabel?: string;
  targetType: MemoryEntityType;
  targetId: string;
  targetLabel?: string;
  relationType: KnowledgeEdgeRelation;
  rationale: string;
  provenanceOrigin: ProvenanceOrigin;
  createdAt: number;
}

export interface MemoryOverview {
  stats: {
    totalClaims: number;
    activeClaims: number;
    totalRevisions: number;
    correctionsCount: number;
    reversalsCount: number;
    totalEdges: number;
    contradictionsCount: number;
    totalContexts: number;
  };
  claims: ClaimItem[];
  timeline: ClaimRevisionItem[];
  edges: KnowledgeEdgeItem[];
  contexts: AcquisitionContextItem[];
  linkTargets: {
    documents: Array<{ id: string; title: string }>;
    notes: Array<{ id: string; title: string }>;
    concepts: Array<{ id: string; title: string }>;
  };
}
