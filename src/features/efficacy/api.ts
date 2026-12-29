import { apiFetch } from "@/shared/api/http-client";
import type {
  CreateExperimentInput,
  EfficacyLabOverview,
  ExperimentEvaluationItem,
  ExperimentStatus,
  GenerateBloomTaskInput,
  GeneratedHigherOrderTask,
  HigherOrderSubmissionItem,
  SubmitBloomWorkInput,
} from "./schemas";

export function fetchEfficacyLabOverviewApi(): Promise<EfficacyLabOverview> {
  return apiFetch<EfficacyLabOverview>("/api/efficacy");
}

export function generateHigherOrderTaskApi(
  input: Omit<GenerateBloomTaskInput, "action">
): Promise<GeneratedHigherOrderTask> {
  return apiFetch<GeneratedHigherOrderTask>("/api/efficacy/bloom", {
    method: "POST",
    body: JSON.stringify({ action: "generate", ...input }),
  });
}

export function submitHigherOrderWorkApi(
  input: Omit<SubmitBloomWorkInput, "action">
): Promise<HigherOrderSubmissionItem> {
  return apiFetch<HigherOrderSubmissionItem>("/api/efficacy/bloom", {
    method: "POST",
    body: JSON.stringify({ action: "submit", ...input }),
  });
}

export function createExperimentApi(
  input: CreateExperimentInput
): Promise<ExperimentEvaluationItem> {
  return apiFetch<ExperimentEvaluationItem>("/api/efficacy/experiments", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateExperimentStatusApi(
  id: string,
  status: ExperimentStatus
): Promise<ExperimentEvaluationItem> {
  return apiFetch<ExperimentEvaluationItem>("/api/efficacy/experiments", {
    method: "PATCH",
    body: JSON.stringify({ id, status }),
  });
}
