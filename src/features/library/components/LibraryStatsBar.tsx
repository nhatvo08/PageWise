"use client";

import { CardLimitSummary } from "@/components/shared/CardLimitSummary";

import Link from "next/link";
import { BookOpen, Clock, Flame, Layers } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { formatDuration } from "@/lib/utils";
import type { LibraryStats } from "../types";

export function LibraryStatsBar({ stats }: { stats: LibraryStats }) {
  const { t, locale } = useApp();
  const goalPct = Math.min(
    100,
    Math.round(
      (stats.todaySeconds / Math.max(1, stats.dailyGoalMinutes * 60)) * 100
    )
  );

  return (
    <section className="grid grid-cols-2 lg:grid-cols-4 rounded-xl border border-border-subtle bg-bg-elevated divide-y lg:divide-y-0 lg:divide-x divide-border-subtle">
      <div className="p-4 space-y-2">
        <div className="flex items-center justify-between text-xs text-text-secondary">
          <span>{t("todayStudy")}</span>
          <Clock className="h-3.5 w-3.5 text-text-muted" />
        </div>
        <div className="flex items-baseline gap-2 tabular-nums">
          <span className="text-xl font-semibold text-text-primary">
            {formatDuration(stats.todaySeconds, locale)}
          </span>
          <span className="text-[11px] text-text-muted">
            / {stats.dailyGoalMinutes} {t("minutes")}
          </span>
        </div>
        <div className="h-1 w-full rounded-full bg-bg-secondary overflow-hidden">
          <div
            className="h-full rounded-full bg-accent transition-all"
            style={{ width: `${goalPct}%` }}
          />
        </div>
      </div>

      <div className="p-4 space-y-1.5">
        <div className="flex items-center justify-between text-xs text-text-secondary">
          <span>{t("streak")}</span>
          <Flame className="h-3.5 w-3.5 text-amber-400" />
        </div>
        <div className="text-xl font-semibold tabular-nums text-text-primary">
          {stats.streakDays}{" "}
          <span className="text-[11px] font-normal text-text-muted">
            {t("days")}
          </span>
        </div>
        <p className="text-[11px] text-text-muted">
          {stats.totalHighlights} highlights
        </p>
      </div>

      <Link
        href="/flashcards"
        className="p-4 space-y-1.5 transition-colors hover:bg-bg-hover/40"
      >
        <div className="flex items-center justify-between text-xs text-text-secondary">
          <span>{t("dueCards")}</span>
          <Layers className="h-3.5 w-3.5 text-accent" />
        </div>
        <div className="text-xl font-semibold tabular-nums text-text-primary">
          {stats.dueFlashcards}{" "}
          <span className="text-[11px] font-normal text-text-muted">
            / {stats.totalFlashcards} {t("cardsCount")}
          </span>
        </div>
        <p className="text-[11px] text-accent">
          <CardLimitSummary limits={stats.cardLimits} />
          {t("reviewNow")} →
        </p>
      </Link>

      <div className="p-4 space-y-1.5">
        <div className="flex items-center justify-between text-xs text-text-secondary">
          <span>{t("totalBooks")}</span>
          <BookOpen className="h-3.5 w-3.5 text-text-muted" />
        </div>
        <div className="text-xl font-semibold tabular-nums text-text-primary">
          {stats.totalDocuments}
        </div>
        <p className="text-[11px] text-text-muted">
          PDF · Office · EPUB · Web · CSV · PNG · MP3 · MP4 · Code · ZIP · …
        </p>
      </div>
    </section>
  );
}
