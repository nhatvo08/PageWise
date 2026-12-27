"use client";

import { AlertCircle } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { useDashboard } from "../hooks/useDashboard";
import { DailySessionCard } from "./DailySessionCard";
import { DashboardHeader } from "./DashboardHeader";
import { GetStartedCard } from "./GetStartedCard";
import { LearningModeOnboardingCard } from "./LearningModeOnboardingCard";
import { DashboardKpiGrid } from "./DashboardKpiGrid";
import { NorthStarKpiGrid } from "./NorthStarKpiGrid";
import { ContinueReadingSection } from "./ContinueReadingSection";
import { StudyActivityCard } from "./StudyActivityCard";
import { FocusRail } from "./FocusRail";

function DashboardSkeleton() {
  return (
    <main className="mx-auto w-full max-w-[1180px] flex-1 px-5 py-8 sm:px-9 space-y-6 animate-pulse">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="h-3.5 w-32 rounded bg-bg-secondary" />
          <div className="h-7 w-52 rounded-lg bg-bg-secondary" />
          <div className="h-3.5 w-72 rounded bg-bg-secondary/70" />
        </div>
        <div className="flex gap-2">
          <div className="h-8.5 w-28 rounded-lg bg-bg-secondary" />
          <div className="h-8.5 w-28 rounded-lg bg-bg-secondary" />
          <div className="h-8.5 w-28 rounded-lg bg-bg-secondary" />
        </div>
      </div>

      <div className="h-[104px] rounded-xl border border-border-subtle bg-bg-elevated" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
        <div className="lg:col-span-8 space-y-6">
          <div className="h-56 rounded-xl border border-border-subtle bg-bg-elevated" />
          <div className="h-64 rounded-xl border border-border-subtle bg-bg-elevated" />
        </div>
        <div className="lg:col-span-4 space-y-5">
          <div className="h-36 rounded-xl bg-bg-secondary/50" />
          <div className="h-32 rounded-xl bg-bg-secondary/50" />
          <div className="h-44 rounded-xl bg-bg-secondary/50" />
        </div>
      </div>
    </main>
  );
}

export function DashboardWorkspace() {
  const { t, locale, workspaceMode } = useApp();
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
      <main className="mx-auto w-full max-w-[1180px] flex-1 px-5 py-16 sm:px-9">
        <div
          role="alert"
          className="mx-auto max-w-md rounded-xl border border-border-subtle bg-bg-elevated p-6 text-center space-y-3"
        >
          <AlertCircle className="mx-auto h-6 w-6 text-danger" />
          <p className="text-sm font-medium text-text-primary">
            {t("dashLoadError")}
          </p>
          <button
            type="button"
            onClick={() => void refresh()}
            className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-foreground hover:bg-accent-hover transition-colors cursor-pointer"
          >
            {t("dashRetry")}
          </button>
        </div>
      </main>
    );
  }

  if (!data) return null;

  return (
    <main className="mx-auto w-full max-w-[1180px] flex-1 px-5 py-8 sm:px-9 space-y-6">
      <DashboardHeader
        todayKey={data.todayKey}
        kpis={data.kpis}
        openingDailyNote={openingDailyNote}
        onOpenDailyNote={() => void handleOpenDailyNote()}
      />

      {/* Full-width KPI strip: North Star evidence metrics in Study Mode, classic KPIs in Workspace Mode */}
      {workspaceMode === "study" && data.northStar ? (
        <NorthStarKpiGrid
          kpis={data.kpis}
          northStar={data.northStar}
          savingGoal={savingGoal}
          onUpdateDailyGoal={handleUpdateDailyGoal}
        />
      ) : (
        <DashboardKpiGrid
          kpis={data.kpis}
          savingGoal={savingGoal}
          onUpdateDailyGoal={handleUpdateDailyGoal}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Left Column: Primary Workspace Cards */}
        <div className="lg:col-span-8 space-y-6 min-w-0">
          <DailySessionCard summary={data} />
          <LearningModeOnboardingCard />
          <GetStartedCard
            kpis={data.kpis}
            hasNotes={data.recentNotes.length > 0}
          />

          <ContinueReadingSection documents={data.recentDocuments} />

          <StudyActivityCard
            activityDays={data.activityDays}
            dailyGoalMinutes={data.kpis.dailyGoalMinutes}
          />
        </div>

        {/* Right Column: Clean River-style Editorial Rail */}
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
