"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Brain,
  Layers,
  Loader2,
  NotebookPen,
  Plus,
  Sparkles,
  Zap,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { DashboardKpis } from "../schemas";

interface DashboardHeaderProps {
  todayKey: string;
  kpis: DashboardKpis;
  openingDailyNote: boolean;
  onOpenDailyNote: () => void;
}

function getGreetingKey(hour: number) {
  if (hour < 12) return "dashGreetingMorning" as const;
  if (hour < 18) return "dashGreetingAfternoon" as const;
  return "dashGreetingEvening" as const;
}

function formatTodayDate(dateKey: string, locale: "vi" | "en"): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  const date = new Date(y, m - 1, d, 12, 0, 0);
  const formatted = date.toLocaleDateString(
    locale === "vi" ? "vi-VN" : "en-US",
    {
      weekday: "long",
      day: "numeric",
      month: "long",
    }
  );
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function DashboardHeader({
  todayKey,
  kpis,
  openingDailyNote,
  onOpenDailyNote,
}: DashboardHeaderProps) {
  const { t, locale, defaultLearningMode, setDefaultLearningMode } = useApp();
  const [hour, setHour] = useState<number | null>(null);

  useEffect(() => {
    setHour(new Date().getHours());
  }, []);

  const greeting =
    hour === null ? t("navDashboard") : t(getGreetingKey(hour));
  const formattedDate = formatTodayDate(todayKey, locale);

  return (
    <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <p className="text-xs font-medium text-text-muted">{formattedDate}</p>
          <button
            type="button"
            data-testid="dashboard-learning-mode-toggle"
            onClick={() =>
              setDefaultLearningMode(
                defaultLearningMode === "deep_mastery"
                  ? "exam_cram"
                  : "deep_mastery"
              )
            }
            title={
              defaultLearningMode === "deep_mastery"
                ? t("learnModeDeepDesc")
                : t("learnModeCramDesc")
            }
            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium cursor-pointer transition-opacity hover:opacity-85"
            style={{
              backgroundColor:
                defaultLearningMode === "exam_cram"
                  ? "rgba(217, 119, 6, 0.12)"
                  : "var(--accent-soft)",
              borderColor:
                defaultLearningMode === "exam_cram"
                  ? "rgba(217, 119, 6, 0.35)"
                  : "color-mix(in srgb, var(--accent) 30%, transparent)",
              color:
                defaultLearningMode === "exam_cram"
                  ? "#d97706"
                  : "var(--accent)",
            }}
          >
            {defaultLearningMode === "exam_cram" ? (
              <Zap className="h-3 w-3" />
            ) : (
              <Brain className="h-3 w-3" />
            )}
            <span>
              {defaultLearningMode === "exam_cram"
                ? t("learnModeCram")
                : t("learnModeDeep")}
            </span>
          </button>
          {!kpis.hasAiProvider && (
            <Link
              href="/settings"
              className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-bg-elevated px-2 py-0.5 text-[11px] font-medium text-text-secondary hover:border-border-strong transition-colors"
            >
              <Sparkles className="h-3 w-3 text-accent" />
              <span>{t("dashAiNotConfigured")}</span>
              <span className="text-accent hover:underline">
                {t("dashAiConfigureCta")}
              </span>
            </Link>
          )}
        </div>
        <h1 className="text-[24px] font-semibold tracking-tight text-text-primary leading-tight">
          {greeting}
        </h1>
        <p className="text-[13px] text-text-secondary">
          {t("dashSubtitle")}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/flashcards"
          className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-xs font-semibold text-accent-foreground hover:bg-accent-hover transition-colors"
        >
          <Layers className="h-3.5 w-3.5" />
          <span>{t("dashQuickReview")}</span>
          {kpis.dueFlashcards > 0 && (
            <span className="ml-0.5 rounded bg-black/15 px-1.5 py-0.5 text-[10px] font-bold tabular-nums">
              {kpis.dueFlashcards}
            </span>
          )}
        </Link>

        <button
          type="button"
          disabled={openingDailyNote}
          onClick={onOpenDailyNote}
          className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-elevated px-3 text-xs font-medium text-text-primary hover:bg-bg-hover hover:border-border-strong transition-colors cursor-pointer disabled:opacity-60"
        >
          {openingDailyNote ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <NotebookPen className="h-3.5 w-3.5 text-text-secondary" />
          )}
          <span>{t("dashQuickDailyNote")}</span>
        </button>

        <Link
          href="/library?upload=1"
          className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-elevated px-3 text-xs font-medium text-text-primary hover:bg-bg-hover hover:border-border-strong transition-colors"
        >
          <Plus className="h-3.5 w-3.5 text-accent" />
          <span>{t("dashQuickAddDoc")}</span>
        </Link>
      </div>
    </section>
  );
}
