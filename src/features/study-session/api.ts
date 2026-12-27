import { apiFetch } from "@/shared/api/http-client";
import type {
  CreateStudySessionInput,
  StudyLauncherContext,
  StudySessionScope,
  StudySessionState,
  SubmitStudyStepInput,
} from "./schemas";

export function fetchStudyLauncherApi(params?: {
  scopeType?: StudySessionScope;
  scopeId?: string;
}) {
  const qs = new URLSearchParams();
  if (params?.scopeType) qs.set("scopeType", params.scopeType);
  if (params?.scopeId) qs.set("scopeId", params.scopeId);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return apiFetch<StudyLauncherContext>(`/api/study-sessions${suffix}`);
}

export function startStudySessionApi(payload: CreateStudySessionInput) {
  return apiFetch<{ session: StudySessionState; resumed: boolean }>(
    "/api/study-sessions",
    {
      method: "POST",
      body: payload,
    }
  );
}

export function fetchStudySessionApi(sessionId: string) {
  return apiFetch<{ session: StudySessionState }>(
    `/api/study-sessions/${encodeURIComponent(sessionId)}`
  );
}

export function submitStudyStepApi(
  sessionId: string,
  payload: SubmitStudyStepInput
) {
  return apiFetch<{ session: StudySessionState }>(
    `/api/study-sessions/${encodeURIComponent(sessionId)}`,
    {
      method: "PATCH",
      body: payload,
    }
  );
}
