"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Layers,
  Loader2,
  NotebookPen,
  Plus,
  Sparkles,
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
  const { t, locale } = useApp();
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
          <p
            className="text-xs font-medium tracking-wide"
            style={{ color: "var(--text-muted)" }}
          >
            {formattedDate}
          </p>
          {!kpis.hasAiProvider && (
            <Link
              href="/settings"
              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-opacity hover:opacity-80"
              style={{
                borderColor: "var(--border-strong)",
                backgroundColor: "var(--bg-secondary)",
                color: "var(--text-secondary)",
              }}
            >
              <Sparkles className="h-3 w-3" style={{ color: "var(--accent)" }} />
              <span>{t("dashAiNotConfigured")}</span>
              <span
                className="underline underline-offset-2"
                style={{ color: "var(--accent)" }}
              >
                {t("dashAiConfigureCta")}
              </span>
            </Link>
          )}
        </div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-[26px]">
          {greeting}
        </h1>
        <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
          {t("dashSubtitle")}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Link
          href="/flashcards"
          className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-opacity hover:opacity-90"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>{t("dashQuickReview")}</span>
          {kpis.dueFlashcards > 0 && (
            <span
              className="ml-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums"
              style={{
                backgroundColor: "rgba(255, 255, 255, 0.2)",
              }}
            >
              {kpis.dueFlashcards}
            </span>
          )}
        </Link>

        <button
          type="button"
          disabled={openingDailyNote}
          onClick={onOpenDailyNote}
          className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer disabled:opacity-60"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        >
          {openingDailyNote ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <NotebookPen
              className="h-3.5 w-3.5"
              style={{ color: "var(--accent)" }}
            />
          )}
          <span>{t("dashQuickDailyNote")}</span>
        </button>

        <Link
          href="/library"
          className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        >
          <Plus className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span>{t("dashQuickAddDoc")}</span>
        </Link>
      </div>
    </section>
  );
}
