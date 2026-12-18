"use client";

import { useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Brain,
  Check,
  Clock,
  Flame,
  Layers,
  Pencil,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { CardLimitSummary } from "@/components/shared/CardLimitSummary";
import { formatDuration } from "@/lib/utils";
import type { DashboardKpis } from "../schemas";

const GOAL_PRESETS = [15, 30, 45, 60];

interface DashboardKpiGridProps {
  kpis: DashboardKpis;
  savingGoal: boolean;
  onUpdateDailyGoal: (minutes: number) => Promise<boolean>;
}

export function DashboardKpiGrid({
  kpis,
  savingGoal,
  onUpdateDailyGoal,
}: DashboardKpiGridProps) {
  const { t, locale } = useApp();
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState(String(kpis.dailyGoalMinutes));
  const [goalError, setGoalError] = useState<string | null>(null);

  const goalSeconds = Math.max(60, kpis.dailyGoalMinutes * 60);
  const goalPct = Math.min(
    100,
    Math.round((kpis.todaySeconds / goalSeconds) * 100)
  );
  const goalReached = kpis.todaySeconds >= goalSeconds;
  const remainingMinutes = Math.max(
    0,
    Math.ceil((goalSeconds - kpis.todaySeconds) / 60)
  );

  const openEditor = () => {
    setGoalDraft(String(kpis.dailyGoalMinutes));
    setGoalError(null);
    setEditingGoal(true);
  };

  const commitGoal = async (minutes: number) => {
    setGoalError(null);
    const ok = await onUpdateDailyGoal(minutes);
    if (ok) {
      setEditingGoal(false);
    } else {
      setGoalError(
        locale === "vi"
          ? "Không thể lưu mục tiêu. Vui lòng thử lại."
          : "Could not save daily goal. Please try again."
      );
    }
  };

  const handleSubmitCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Math.trunc(Number(goalDraft));
    if (!Number.isFinite(parsed) || parsed < 5 || parsed > 480) {
      setGoalError(
        locale === "vi"
          ? "Nhập số phút từ 5 đến 480."
          : "Enter a value between 5 and 480 minutes."
      );
      return;
    }
    await commitGoal(parsed);
  };

  return (
    <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
      {/* 1. Today's Study & Inline Daily Goal */}
      <div
        className="relative rounded-2xl border p-4 flex flex-col justify-between gap-2.5"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div
          className="flex items-center justify-between text-xs font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          <span>{t("dashKpiToday")}</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (editingGoal) {
                  setEditingGoal(false);
                  setGoalError(null);
                } else {
                  openEditor();
                }
              }}
              title={t("dashKpiEditGoal")}
              aria-label={t("dashKpiEditGoal")}
              className="rounded-md p-1 transition-colors hover:opacity-80 cursor-pointer"
              style={{
                backgroundColor: editingGoal
                  ? "var(--accent-soft)"
                  : "transparent",
                color: editingGoal ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              {editingGoal ? (
                <X className="h-3.5 w-3.5" />
              ) : (
                <Pencil className="h-3.5 w-3.5" />
              )}
            </button>
            <Clock className="h-4 w-4" style={{ color: "var(--accent)" }} />
          </div>
        </div>

        <div className="flex items-baseline gap-1.5 tabular-nums">
          <span className="text-2xl font-bold tracking-tight">
            {formatDuration(kpis.todaySeconds, locale)}
          </span>
          <span className="text-xs" style={{ color: "var(--text-muted)" }}>
            / {kpis.dailyGoalMinutes} {t("minutes")}
          </span>
        </div>

        <div className="space-y-1.5">
          <div
            className="h-1.5 w-full rounded-full overflow-hidden"
            style={{ backgroundColor: "var(--bg-secondary)" }}
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${goalPct}%`,
                backgroundColor: "var(--accent)",
              }}
            />
          </div>
          <div
            className="flex items-center justify-between text-[11px] tabular-nums"
            style={{ color: "var(--text-muted)" }}
          >
            <span>
              {goalReached
                ? t("dashKpiGoalReached")
                : `${t("dashKpiGoalRemaining")} ${remainingMinutes} ${t("minutes")}`}
            </span>
            <span className="font-medium">{goalPct}%</span>
          </div>
        </div>

        {editingGoal && (
          <div
            className="absolute left-0 right-0 top-[calc(100%+6px)] z-20 rounded-xl border p-3 shadow-lg space-y-2.5"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
            }}
          >
            <p
              className="text-[11px] font-semibold"
              style={{ color: "var(--text-secondary)" }}
            >
              {t("dashKpiGoalPresetLabel")}
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {GOAL_PRESETS.map((preset) => {
                const active = kpis.dailyGoalMinutes === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    disabled={savingGoal}
                    onClick={() => void commitGoal(preset)}
                    className="rounded-lg border py-1 text-xs font-medium tabular-nums transition-colors cursor-pointer disabled:opacity-50"
                    style={{
                      backgroundColor: active
                        ? "var(--accent-soft)"
                        : "var(--bg-primary)",
                      borderColor: active
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                      color: active ? "var(--accent)" : "var(--text-primary)",
                    }}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
            <form onSubmit={handleSubmitCustom} className="flex gap-1.5">
              <input
                type="number"
                min={5}
                max={480}
                value={goalDraft}
                onChange={(e) => {
                  setGoalDraft(e.target.value);
                  if (goalError) setGoalError(null);
                }}
                placeholder={t("dashKpiGoalCustomPlaceholder")}
                className="min-w-0 flex-1 rounded-lg border px-2.5 py-1 text-xs tabular-nums outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              />
              <button
                type="submit"
                disabled={savingGoal}
                className="inline-flex items-center justify-center rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
                aria-label={t("save")}
              >
                <Check className="h-3.5 w-3.5" />
              </button>
            </form>
            {goalError && (
              <p
                role="alert"
                className="text-[11px] font-medium"
                style={{ color: "var(--danger)" }}
              >
                {goalError}
              </p>
            )}
          </div>
        )}
      </div>

      {/* 2. Study Streak */}
      <div
        className="rounded-2xl border p-4 flex flex-col justify-between gap-2.5"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div
          className="flex items-center justify-between text-xs font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          <span>{t("dashKpiStreak")}</span>
          <Flame className="h-4 w-4 text-amber-500" />
        </div>
        <div className="flex items-baseline gap-1.5 tabular-nums">
          <span className="text-2xl font-bold tracking-tight">
            {kpis.streakDays}
          </span>
          <span className="text-xs" style={{ color: "var(--text-muted)" }}>
            {t("days")}
          </span>
        </div>
        <div
          className="flex items-center justify-between text-[11px] tabular-nums"
          style={{ color: "var(--text-muted)" }}
        >
          <span>
            {t("dashKpiBestStreak")}: {kpis.bestStreakDays} {t("days")}
          </span>
          <span>
            {kpis.totalHighlights} {t("dashKpiHighlightsCount")}
          </span>
        </div>
      </div>

      {/* 3. Due Flashcards */}
      <Link
        href="/flashcards"
        className="rounded-2xl border p-4 flex flex-col justify-between gap-2.5 transition-colors hover:opacity-95"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor:
            kpis.dueFlashcards > 0 ? "var(--accent)" : "var(--border-subtle)",
        }}
      >
        <div
          className="flex items-center justify-between text-xs font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          <span>{t("dueCards")}</span>
          <Layers className="h-4 w-4" style={{ color: "var(--accent)" }} />
        </div>
        <div className="flex items-baseline gap-1.5 tabular-nums">
          <span className="text-2xl font-bold tracking-tight">
            {kpis.dueFlashcards}
          </span>
          <span className="text-xs" style={{ color: "var(--text-muted)" }}>
            / {kpis.totalFlashcards} {t("cardsCount")}
          </span>
        </div>
        <div
          className="flex items-center justify-between gap-2 text-[11px]"
          style={{ color: "var(--accent)" }}
        >
          <span className="truncate">
            <CardLimitSummary limits={kpis.cardLimits} />
          </span>
          <span className="font-medium shrink-0">{t("reviewNow")} →</span>
        </div>
      </Link>

      {/* 4. 7-day FSRS Retention (or Library Overview fallback) */}
      <div
        className="rounded-2xl border p-4 flex flex-col justify-between gap-2.5"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div
          className="flex items-center justify-between text-xs font-medium"
          style={{ color: "var(--text-secondary)" }}
        >
          <span>
            {kpis.retentionRate7d !== null
              ? t("dashKpiRetention")
              : t("totalBooks")}
          </span>
          {kpis.retentionRate7d !== null ? (
            <Brain className="h-4 w-4" style={{ color: "var(--accent)" }} />
          ) : (
            <BookOpen className="h-4 w-4" style={{ color: "var(--accent)" }} />
          )}
        </div>

        {kpis.retentionRate7d !== null ? (
          <>
            <div className="flex items-baseline gap-1.5 tabular-nums">
              <span className="text-2xl font-bold tracking-tight">
                {kpis.retentionRate7d}%
              </span>
              <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                · {kpis.reviews7d} {t("dashKpiReviewsCount")}
              </span>
            </div>
            <div
              className="flex items-center justify-between text-[11px] tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              <span>
                {kpis.totalDocuments} {t("dashKpiDocsShort")}
              </span>
              <span>FSRS</span>
            </div>
          </>
        ) : (
          <>
            <div className="text-2xl font-bold tracking-tight tabular-nums">
              {kpis.totalDocuments}
            </div>
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              {t("dashKpiNoReviewsYet")}
            </p>
          </>
        )}
      </div>
    </section>
  );
}
