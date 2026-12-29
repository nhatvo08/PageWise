import type { LongitudinalLearnerSnapshot } from "@/core";
import { apiFetch } from "@/shared/api/http-client";
import type {
  ConceptDetailResponse,
  ConceptItem,
  ConceptMasteryOverview,
  CreateConceptInput,
  ExtractConceptsRequest,
  MasteryTier,
  MisconceptionStatus,
  RecordEvidenceInput,
  RecordMisconceptionInput,
} from "./schemas";

export function fetchMasteryOverviewApi(params?: {
  documentId?: string;
  courseId?: string;
  tier?: MasteryTier | "all";
}) {
  const qs = new URLSearchParams();
  if (params?.documentId) qs.set("documentId", params.documentId);
  if (params?.courseId) qs.set("courseId", params.courseId);
  if (params?.tier && params.tier !== "all") qs.set("tier", params.tier);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiFetch<ConceptMasteryOverview>(`/api/concepts${suffix}`);
}

export function createManualConceptApi(payload: CreateConceptInput) {
  return apiFetch<{ concept: ConceptItem }>("/api/concepts", {
    method: "POST",
    body: payload,
  });
}

export function extractConceptsApi(payload: ExtractConceptsRequest) {
  return apiFetch<{
    concepts: ConceptItem[];
    source: "cache" | "lazy_ai" | "toc_fallback";
    linkedCount?: number;
  }>("/api/concepts/extract", {
    method: "POST",
    body: payload,
  });
}

export function fetchConceptDetailApi(conceptId: string) {
  return apiFetch<ConceptDetailResponse>(
    `/api/concepts/${encodeURIComponent(conceptId)}`
  );
}

export function deleteConceptApi(conceptId: string) {
  return apiFetch<{ ok: boolean }>(
    `/api/concepts/${encodeURIComponent(conceptId)}`,
    { method: "DELETE" }
  );
}

export function recordEvidenceApi(payload: RecordEvidenceInput) {
  return apiFetch<{ ok: boolean; concept: ConceptItem | null }>(
    "/api/concepts/evidence",
    {
      method: "POST",
      body: payload,
    }
  );
}

export function recordMisconceptionApi(payload: RecordMisconceptionInput) {
  return apiFetch<{ ok: boolean }>("/api/concepts/evidence", {
    method: "POST",
    body: { kind: "misconception", ...payload },
  });
}

export function updateMisconceptionStatusApi(
  conceptId: string,
  misconceptionId: string,
  status: MisconceptionStatus
) {
  return apiFetch<{ ok: boolean }>(
    `/api/concepts/${encodeURIComponent(conceptId)}`,
    {
      method: "PATCH",
      body: { misconceptionId, status },
    }
  );
}

export interface TransferProbePayload {
  conceptId: string;
  conceptTitle: string;
  scenario: string;
  taskPrompt: string;
  rubric: string[];
  confusableHint?: string;
}

export function generateTransferProbeApi(conceptId: string, locale: "vi" | "en") {
  return apiFetch<{ probe: TransferProbePayload; source: "ai" | "offline_template" }>(
    `/api/concepts/${encodeURIComponent(conceptId)}/transfer`,
    {
      method: "POST",
      body: { action: "generate", locale },
    }
  );
}

export function gradeTransferProbeApi(
  conceptId: string,
  payload: {
    scenario: string;
    taskPrompt: string;
    rubric: string[];
    learnerAnswer: string;
    confidenceLevel?: 1 | 2 | 3 | null;
    selfScore?: number | null;
    locale: "vi" | "en";
  }
) {
  return apiFetch<{
    score: number;
    passed: boolean;
    feedback: string;
    gradingMode: "ai" | "self_assessed";
    concept: ConceptItem | null;
  }>(`/api/concepts/${encodeURIComponent(conceptId)}/transfer`, {
    method: "POST",
    body: { action: "grade", ...payload },
  });
}

export interface DiagnosticsClientResponse {
  snapshot: LongitudinalLearnerSnapshot;
  availableEngines: Array<{
    id: string;
    name: string;
    version: string;
    description: string;
  }>;
  canonicalConcepts: Array<{
    id: string;
    slug: string;
    title: string;
    documentCount: number;
    courseCount: number;
    firstSeenAt: number;
    lastSeenAt: number;
  }>;
}

export interface LearnerBenchmarkClientReport {
  seed: number;
  cohortSize: number;
  totalEventsEvaluated: number;
  results: Array<{
    engineId: string;
    engineVersion: string;
    predictionsCount: number;
    aucRoc: number;
    brierScore: number;
    ece: number;
    prereqRootCauseRecall: number;
  }>;
}

export function fetchLongitudinalDiagnosticsApi(params?: {
  engineId?: string;
  documentId?: string;
  courseId?: string;
}) {
  const qs = new URLSearchParams();
  if (params?.engineId) qs.set("engineId", params.engineId);
  if (params?.documentId) qs.set("documentId", params.documentId);
  if (params?.courseId) qs.set("courseId", params.courseId);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiFetch<DiagnosticsClientResponse>(`/api/concepts/diagnostics${suffix}`);
}

export function syncCanonicalConceptsApi() {
  return apiFetch<{ canonicalCount: number; linkedConceptsCount: number }>(
    "/api/concepts/diagnostics",
    { method: "POST", body: JSON.stringify({ action: "sync_canonical" }) }
  );
}

export function runLearnerBenchmarkApi(seed = 42) {
  return apiFetch<LearnerBenchmarkClientReport>("/api/concepts/diagnostics", {
    method: "POST",
    body: JSON.stringify({ action: "benchmark", seed }),
  });
}
