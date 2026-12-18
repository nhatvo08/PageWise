"use client";

import { AlertCircle } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { useDashboard } from "../hooks/useDashboard";
import { DashboardHeader } from "./DashboardHeader";
import { DashboardKpiGrid } from "./DashboardKpiGrid";
import { ContinueReadingSection } from "./ContinueReadingSection";
import { StudyActivityCard } from "./StudyActivityCard";
import { FocusRail } from "./FocusRail";

function DashboardSkeleton() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-7 sm:px-6 space-y-6 animate-pulse">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div
            className="h-3.5 w-36 rounded-md"
            style={{ backgroundColor: "var(--bg-secondary)" }}
          />
          <div
            className="h-7 w-52 rounded-lg"
            style={{ backgroundColor: "var(--bg-secondary)" }}
          />
        </div>
        <div className="flex gap-2">
          <div
            className="h-9 w-28 rounded-xl"
            style={{ backgroundColor: "var(--bg-secondary)" }}
          />
          <div
            className="h-9 w-28 rounded-xl"
            style={{ backgroundColor: "var(--bg-secondary)" }}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-28 rounded-2xl border"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          />
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-5">
          <div
            className="h-56 rounded-2xl border"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          />
          <div
            className="h-64 rounded-2xl border"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          />
        </div>
        <div className="lg:col-span-4 space-y-5">
          <div
            className="h-44 rounded-2xl border"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          />
          <div
            className="h-48 rounded-2xl border"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          />
        </div>
      </div>
    </main>
  );
}

export function DashboardWorkspace() {
  const { t, locale } = useApp();
  const {
    data,
    loading,
    error,
    savingGoal,
    openingDailyNote,
    refresh,
    handleUpdateDailyGoal,
    handleOpenDailyNote,
  } = useDashboard(locale);

  if (loading && !data) {
    return <DashboardSkeleton />;
  }

  if (error && !data) {
    return (
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-16 sm:px-6">
        <div
          role="alert"
          className="mx-auto max-w-md rounded-2xl border p-6 text-center space-y-3"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <AlertCircle
            className="mx-auto h-7 w-7"
            style={{ color: "var(--danger)" }}
          />
          <p className="text-sm font-medium">{t("dashLoadError")}</p>
          <button
            type="button"
            onClick={() => void refresh()}
            className="rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            {t("dashRetry")}
          </button>
        </div>
      </main>
    );
  }

  if (!data) return null;

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-7 sm:px-6 space-y-6">
      <DashboardHeader
        todayKey={data.todayKey}
        kpis={data.kpis}
        openingDailyNote={openingDailyNote}
        onOpenDailyNote={() => void handleOpenDailyNote()}
      />

      <DashboardKpiGrid
        kpis={data.kpis}
        savingGoal={savingGoal}
        onUpdateDailyGoal={handleUpdateDailyGoal}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-5 min-w-0">
          <ContinueReadingSection documents={data.recentDocuments} />
          <StudyActivityCard
            activityDays={data.activityDays}
            dailyGoalMinutes={data.kpis.dailyGoalMinutes}
          />
        </div>

        <div className="lg:col-span-4 min-w-0">
          <FocusRail
            weakSpots={data.weakSpots}
            courses={data.courses}
            recentNotes={data.recentNotes}
            todayKey={data.todayKey}
          />
        </div>
      </div>
    </main>
  );
}
