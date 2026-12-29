import { z } from "zod";
import type { ProvenanceOrigin } from "@/core";

export const EPISTEMIC_MODES = [
  "critique",
  "assumptions",
  "steelman",
  "contradictions",
  "self_explain",
] as const;
export type EpistemicMode = (typeof EPISTEMIC_MODES)[number];

export const INDEPENDENCE_EVENT_KINDS = [
  "think_first_draft",
  "self_explanation",
  "epistemic_critique",
  "contradiction_resolved",
  "ai_offload",
  "escape_hatch",
] as const;
export type IndependenceEventKind = (typeof INDEPENDENCE_EVENT_KINDS)[number];

export const INDEPENDENCE_SURFACES = [
  "reader",
  "notes",
  "chat",
  "mastery",
  "study",
] as const;
export type IndependenceSurface = (typeof INDEPENDENCE_SURFACES)[number];

export const runEpistemicAnalysisSchema = z.object({
  mode: z.enum(EPISTEMIC_MODES),
  userArgument: z.string().trim().min(8).max(8000),
  documentId: z.string().trim().min(1).nullable().optional(),
  noteId: z.string().trim().min(1).nullable().optional(),
  claimId: z.string().trim().min(1).nullable().optional(),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
  preferAi: z.boolean().optional().default(true),
});

export const recordIndependenceEventSchema = z.object({
  eventKind: z.enum(INDEPENDENCE_EVENT_KINDS),
  surface: z.enum(INDEPENDENCE_SURFACES).optional().default("mastery"),
  entityId: z.string().trim().min(1).nullable().optional(),
  userChars: z.number().int().min(0).max(200_000).optional().default(0),
  aiChars: z.number().int().min(0).max(200_000).optional().default(0),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const aiEpistemicStructuredSchema = z.object({
  facts: z.array(z.string().trim().min(2)).max(8).default([]),
  inferences: z.array(z.string().trim().min(2)).max(8).default([]),
  speculations: z.array(z.string().trim().min(2)).max(8).default([]),
  knowledgeLimits: z.array(z.string().trim().min(2)).max(8).default([]),
  findings: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(160),
        detail: z.string().trim().min(4).max(800),
        challengeQuestion: z.string().trim().max(400).optional().default(""),
      })
    )
    .max(6)
    .default([]),
  selfExplainPrompt: z.string().trim().max(500).default(""),
});

export type RunEpistemicAnalysisInput = z.input<typeof runEpistemicAnalysisSchema>;
export type RecordIndependenceEventInput = z.input<
  typeof recordIndependenceEventSchema
>;

export interface EpistemicFinding {
  title: string;
  detail: string;
  challengeQuestion?: string;
}

export interface ContradictionMatch {
  claimId: string;
  claimStatement: string;
  claimStance: string;
  tensionScore: number;
  sharedTerms: string[];
  reason: string;
}

export interface EpistemicAnalysisItem {
  id: string;
  mode: EpistemicMode;
  userArgument: string;
  documentId: string | null;
  noteId: string | null;
  claimId: string | null;
  sourceType: "ai" | "offline_heuristic";
  facts: string[];
  inferences: string[];
  speculations: string[];
  knowledgeLimits: string[];
  findings: EpistemicFinding[];
  contradictions: ContradictionMatch[];
  selfExplainPrompt: string;
  provenanceOrigin: ProvenanceOrigin;
  createdAt: number;
}

export interface CognitiveIndependenceSummary {
  windowDays: number;
  independenceIndex: number | null; // 0..100
  status: "insufficient" | "independent" | "balanced" | "over_reliant";
  independentEventsCount: number;
  offloadEventsCount: number;
  totalEventsCount: number;
  avgUserDraftChars: number;
}

export interface EpistemicOverview {
  independence: CognitiveIndependenceSummary;
  recentAnalyses: EpistemicAnalysisItem[];
}
