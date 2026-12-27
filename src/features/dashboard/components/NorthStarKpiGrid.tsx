"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Brain,
  Check,
  Clock,
  Gauge,
  Pencil,
  ShieldCheck,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { formatDuration } from "@/lib/utils";
import type { DashboardKpis, DashboardNorthStar } from "../schemas";

const GOAL_PRESETS = [10, 20, 30, 45];

interface NorthStarKpiGridProps {
  kpis: DashboardKpis;
  northStar: DashboardNorthStar;
  savingGoal: boolean;
  onUpdateDailyGoal: (minutes: number) => Promise<boolean>;
}

export function NorthStarKpiGrid({
  kpis,
  northStar,
  savingGoal,
  onUpdateDailyGoal,
}: NorthStarKpiGridProps) {
  const { locale, defaultLearningMode } = useApp();
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState(String(kpis.dailyGoalMinutes));

  const goalSeconds = Math.max(60, kpis.dailyGoalMinutes * 60);
  const goalPct = Math.min(100, Math.round((kpis.todaySeconds / goalSeconds) * 100));

  const commitGoal = async (minutes: number) => {
    const ok = await onUpdateDailyGoal(minutes);
    if (ok) setEditingGoal(false);
  };

  const calStatusLabel = () => {
    const s = northStar.calibration.status;
    if (s === "overconfident") {
      return locale === "vi" ? "Nguy cơ ảo giác thông thạo" : "Illusion of fluency risk";
    }
    if (s === "underconfident") {
      return locale === "vi" ? "Đánh giá thấp bản thân" : "Underconfident";
    }
    if (s === "calibrated") {
      return locale === "vi" ? "Hiệu chuẩn tốt" : "Well calibrated";
    }
    return locale === "vi"
      ? `Cần ≥5 mẫu (${northStar.calibration.sampleCount}/5)`
      : `Need ≥5 samples (${northStar.calibration.sampleCount}/5)`;
  };

  const calColor =
    northStar.calibration.status === "overconfident"
      ? "var(--danger)"
      : northStar.calibration.status === "calibrated"
        ? "var(--success)"
        : "var(--text-secondary)";

  return (
    <section
      data-testid="north-star-kpi-grid"
      className="grid grid-cols-2 lg:grid-cols-4 rounded-xl border border-border-subtle bg-bg-elevated divide-y lg:divide-y-0 lg:divide-x divide-border-subtle"
    >
      {/* 1. Durable Competency Yield (ΔC / t) */}
      <Link
        href="/mastery"
        className="p-4 flex flex-col justify-between gap-2 hover:bg-bg-hover/40 transition-colors"
      >
        <div className="flex items-center justify-between text-xs font-medium text-text-secondary">
          <span>
            {locale === "vi" ? "Khái niệm đã chứng thực" : "Verified concepts"}
          </span>
          <ShieldCheck className="h-4 w-4 text-success" />
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold tabular-nums text-text-primary">
            {northStar.verifiedConceptsCount}
          </span>
          <span className="text-xs text-text-muted">
            / {northStar.totalConceptsCount}
          </span>
        </div>
        <div className="text-[11px] text-text-secondary truncate">
          {northStar.durableConceptsPerHour !== null
            ? locale === "vi"
              ? `${northStar.durableConceptsPerHour} khái niệm bền / giờ (14 ngày)`
              : `${northStar.durableConceptsPerHour} durable / hr (14d)`
            : defaultLearningMode === "exam_cram" && northStar.cramReadyConceptsCount > 0
              ? locale === "vi"
                ? `${northStar.cramReadyConceptsCount} khái niệm sẵn sàng thi`
                : `${northStar.cramReadyConceptsCount} exam-ready`
              : locale === "vi"
                ? "Chuẩn: truy xuất ≥7 ngày + chuyển giao"
                : "Requires ≥7d unassisted recall + transfer"}
        </div>
      </Link>

      {/* 2. True 30-day Unassisted Retention */}
      <div className="p-4 flex flex-col justify-between gap-2">
        <div className="flex items-center justify-between text-xs font-medium text-text-secondary">
          <span>
            {locale === "vi" ? "Tỷ lệ nhớ thực 30 ngày" : "True 30d retention"}
          </span>
          <Brain className="h-4 w-4 text-accent" />
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold tabular-nums text-text-primary">
            {northStar.retention30d.rate !== null
              ? `${northStar.retention30d.rate}%`
              : "—"}
          </span>
          {northStar.retention30d.eligible > 0 && (
            <span className="text-xs text-text-muted tabular-nums">
              ({northStar.retention30d.passed}/{northStar.retention30d.eligible})
            </span>
          )}
        </div>
        <div className="text-[11px] text-text-secondary truncate">
          {northStar.retention30d.eligible > 0
            ? northStar.retention90d.eligible > 0
              ? locale === "vi"
                ? `90 ngày: ${northStar.retention90d.rate}% (${northStar.retention90d.passed}/${northStar.retention90d.eligible})`
                : `90d: ${northStar.retention90d.rate}% (${northStar.retention90d.passed}/${northStar.retention90d.eligible})`
              : locale === "vi"
                ? "Lượt đầu không gợi ý sau ≥28 ngày"
                : "First unassisted recall after ≥28d"
            : locale === "vi"
              ? "Chưa đủ mẫu không gợi ý sau 30 ngày"
              : "No ≥28d unassisted samples yet"}
        </div>
      </div>

      {/* 3. Calibration Score (κ) */}
      <Link
        href="/mastery"
        className="p-4 flex flex-col justify-between gap-2 hover:bg-bg-hover/40 transition-colors"
      >
        <div className="flex items-center justify-between text-xs font-medium text-text-secondary">
          <span>
            {locale === "vi" ? "Độ hiệu chuẩn (κ)" : "Calibration (κ)"}
          </span>
          <Gauge className="h-4 w-4" style={{ color: calColor }} />
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold tabular-nums text-text-primary">
            {northStar.calibration.kappa !== null
              ? `${Math.round(northStar.calibration.kappa * 100)}%`
              : "—"}
          </span>
          {northStar.calibration.sampleCount > 0 && (
            <span className="text-xs text-text-muted tabular-nums">
              n={northStar.calibration.sampleCount}
            </span>
          )}
        </div>
        <div
          className="text-[11px] font-medium truncate"
          style={{ color: calColor }}
        >
          {calStatusLabel()}
        </div>
      </Link>

      {/* 4. Today's Budget & Active Misconceptions */}
      <div className="relative p-4 flex flex-col justify-between gap-2">
        <div className="flex items-center justify-between text-xs font-medium text-text-secondary">
          <span>
            {locale === "vi" ? "Hôm nay & Ngộ nhận" : "Today & Gaps"}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setGoalDraft(String(kpis.dailyGoalMinutes));
                setEditingGoal((v) => !v);
              }}
              aria-label={locale === "vi" ? "Sửa mục tiêu" : "Edit goal"}
              className="rounded p-1 text-text-muted hover:text-accent cursor-pointer"
            >
              {editingGoal ? <X className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
            </button>
            <Clock className="h-4 w-4 text-accent" />
          </div>
        </div>

        {editingGoal ? (
          <div className="space-y-1.5">
            <div className="flex flex-wrap gap-1">
              {GOAL_PRESETS.map((m) => (
                <button
                  key={m}
                  type="button"
                  disabled={savingGoal}
                  onClick={() => void commitGoal(m)}
                  className="rounded border border-border-subtle px-1.5 py-0.5 text-[10.5px] font-medium hover:border-accent cursor-pointer"
                >
                  {m}p
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <input
                type="number"
                min={5}
                max={480}
                value={goalDraft}
                onChange={(e) => setGoalDraft(e.target.value)}
                className="w-16 rounded border border-border-subtle bg-bg-primary px-1.5 py-0.5 text-xs"
              />
              <button
                type="button"
                disabled={savingGoal}
                onClick={() => {
                  const n = Math.trunc(Number(goalDraft));
                  if (Number.isFinite(n) && n >= 5 && n <= 480) void commitGoal(n);
                }}
                className="rounded bg-accent p-1 text-accent-foreground cursor-pointer"
              >
                <Check className="h-3 w-3" />
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-bold tabular-nums text-text-primary">
                {formatDuration(kpis.todaySeconds, locale)}
              </span>
              <span className="text-xs text-text-muted">
                / {kpis.dailyGoalMinutes}{locale === "vi" ? "p" : "m"} ({goalPct}%)
              </span>
            </div>
            <Link
              href="/mastery"
              className="inline-flex items-center gap-1 text-[11px] truncate hover:underline"
              style={{
                color:
                  northStar.activeMisconceptionsCount > 0
                    ? "var(--danger)"
                    : "var(--text-secondary)",
              }}
            >
              {northStar.activeMisconceptionsCount > 0 && (
                <AlertTriangle className="h-3 w-3 shrink-0" />
              )}
              <span>
                {northStar.activeMisconceptionsCount > 0
                  ? locale === "vi"
                    ? `${northStar.activeMisconceptionsCount} ngộ nhận cần vá`
                    : `${northStar.activeMisconceptionsCount} active misconceptions`
                  : locale === "vi"
                    ? `${kpis.dueFlashcards} thẻ sẵn sàng ôn`
                    : `${kpis.dueFlashcards} cards ready`}
              </span>
            </Link>
          </>
        )}
      </div>
    </section>
  );
}
