import { apiFetch } from "@/shared/api/http-client";
import type { DashboardSummary } from "./schemas";

export async function fetchDashboardApi(): Promise<DashboardSummary> {
  return apiFetch<DashboardSummary>("/api/dashboard");
}

export async function openTodayDailyNoteApi(
  locale: "vi" | "en"
): Promise<{ note: { id: string }; created: boolean }> {
  return apiFetch<{ note: { id: string }; created: boolean }>(
    "/api/notes/daily",
    {
      method: "POST",
      body: { locale },
    }
  );
}

export async function updateDailyGoalApi(
  dailyGoalMinutes: number
): Promise<void> {
  await apiFetch<{ ok: boolean }>("/api/settings/app", {
    method: "PUT",
    body: { dailyGoalMinutes },
  });
}
