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
    <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
      <div
        className="rounded-xl border p-4 space-y-2"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div
          className="flex items-center justify-between text-xs"
          style={{ color: "var(--text-secondary)" }}
        >
          <span>{t("todayStudy")}</span>
          <Clock className="h-4 w-4" style={{ color: "var(--accent)" }} />
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-xl font-bold">
            {formatDuration(stats.todaySeconds, locale)}
          </span>
          <span className="text-xs" style={{ color: "var(--text-muted)" }}>
            / {stats.dailyGoalMinutes} {t("minutes")}
          </span>
        </div>
        <div
          className="h-1.5 w-full rounded-full overflow-hidden"
          style={{ backgroundColor: "var(--bg-secondary)" }}
        >
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${goalPct}%`,
              backgroundColor: "var(--accent)",
            }}
          />
        </div>
      </div>

      <div
        className="rounded-xl border p-4 space-y-1.5"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div
          className="flex items-center justify-between text-xs"
          style={{ color: "var(--text-secondary)" }}
        >
          <span>{t("streak")}</span>
          <Flame className="h-4 w-4 text-amber-500" />
        </div>
        <div className="text-xl font-bold">
          {stats.streakDays}{" "}
          <span
            className="text-xs font-normal"
            style={{ color: "var(--text-muted)" }}
          >
            {t("days")}
          </span>
        </div>
        <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          {stats.totalHighlights} highlights
        </p>
      </div>

      <Link
        href="/flashcards"
        className="rounded-xl border p-4 space-y-1.5 transition-colors hover:opacity-90"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor:
            stats.dueFlashcards > 0 ? "var(--accent)" : "var(--border-subtle)",
        }}
      >
        <div
          className="flex items-center justify-between text-xs"
          style={{ color: "var(--text-secondary)" }}
        >
          <span>{t("dueCards")}</span>
          <Layers className="h-4 w-4" style={{ color: "var(--accent)" }} />
        </div>
        <div className="text-xl font-bold">
          {stats.dueFlashcards}{" "}
          <span
            className="text-xs font-normal"
            style={{ color: "var(--text-muted)" }}
          >
            / {stats.totalFlashcards} {t("cardsCount")}
          </span>
        </div>
        <p className="text-[11px]" style={{ color: "var(--accent)" }}>
          <CardLimitSummary limits={stats.cardLimits} />
          {t("reviewNow")} →
        </p>
      </Link>

      <div
        className="rounded-xl border p-4 space-y-1.5"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div
          className="flex items-center justify-between text-xs"
          style={{ color: "var(--text-secondary)" }}
        >
          <span>{t("totalBooks")}</span>
          <BookOpen className="h-4 w-4" style={{ color: "var(--accent)" }} />
        </div>
        <div className="text-xl font-bold">{stats.totalDocuments}</div>
        <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          PDF · MD · DOCX · EPUB · WEB · PPTX
        </p>
      </div>
    </section>
  );
}
