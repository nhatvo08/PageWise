"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  fetchDashboardApi,
  openTodayDailyNoteApi,
  updateDailyGoalApi,
} from "../api";
import type { DashboardSummary } from "../schemas";

export function useDashboard(locale: "vi" | "en") {
  const router = useRouter();
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingGoal, setSavingGoal] = useState(false);
  const [openingDailyNote, setOpeningDailyNote] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const summary = await fetchDashboardApi();
      setData(summary);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load dashboard"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleUpdateDailyGoal = useCallback(
    async (minutes: number): Promise<boolean> => {
      const clamped = Math.max(5, Math.min(480, Math.round(minutes)));
      if (!Number.isFinite(clamped)) return false;

      const prevData = data;
      setSavingGoal(true);
      setData((curr) => {
        if (!curr) return curr;
        const goalSeconds = clamped * 60;
        return {
          ...curr,
          kpis: {
            ...curr.kpis,
            dailyGoalMinutes: clamped,
          },
          activityDays: curr.activityDays.map((day) => ({
            ...day,
            goalMet: day.readingSeconds >= goalSeconds,
          })),
        };
      });

      try {
        await updateDailyGoalApi(clamped);
        return true;
      } catch {
        setData(prevData);
        return false;
      } finally {
        setSavingGoal(false);
      }
    },
    [data]
  );

  const handleOpenDailyNote = useCallback(async () => {
    if (openingDailyNote) return;
    if (data?.todayDailyNoteId) {
      router.push(`/notes?noteId=${encodeURIComponent(data.todayDailyNoteId)}`);
      return;
    }
    setOpeningDailyNote(true);
    try {
      const res = await openTodayDailyNoteApi(locale);
      if (res.note?.id) {
        router.push(`/notes?noteId=${encodeURIComponent(res.note.id)}`);
      } else {
        router.push("/notes");
      }
    } catch {
      router.push("/notes");
    } finally {
      setOpeningDailyNote(false);
    }
  }, [data?.todayDailyNoteId, locale, openingDailyNote, router]);

  return {
    data,
    loading,
    error,
    savingGoal,
    openingDailyNote,
    refresh: load,
    handleUpdateDailyGoal,
    handleOpenDailyNote,
  };
}
