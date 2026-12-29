import { apiFetch } from "@/shared/api/http-client";
import type {
  EpistemicAnalysisItem,
  EpistemicOverview,
  RecordIndependenceEventInput,
  RunEpistemicAnalysisInput,
} from "./schemas";

export function fetchEpistemicOverviewApi(): Promise<EpistemicOverview> {
  return apiFetch<EpistemicOverview>("/api/epistemic");
}

export function runEpistemicAnalysisApi(
  input: RunEpistemicAnalysisInput
): Promise<EpistemicAnalysisItem> {
  return apiFetch<EpistemicAnalysisItem>("/api/epistemic", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function recordIndependenceEventApi(
  input: RecordIndependenceEventInput
): Promise<{ id: string; eventKind: string; createdAt: number }> {
  return apiFetch("/api/epistemic/independence", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
