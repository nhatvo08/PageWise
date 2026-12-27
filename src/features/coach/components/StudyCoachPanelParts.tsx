"use client";

import {
  AlertCircle,
  ClipboardCheck,
  Layers,
  RefreshCw,
  Target,
  X,
} from "lucide-react";
import type { useApp } from "@/components/providers/AppProvider";
import type { DocumentMasteryReport } from "@/lib/learning/mastery";

type AppTranslator = ReturnType<typeof useApp>["t"];

export function CoachHeader({
  t,
  loading,
  onRefresh,
}: {
  t: AppTranslator;
  loading: boolean;
  onRefresh: () => void;
}) {
  return (
    <div
      className="flex items-center justify-between gap-2 border-b px-3.5 py-2.5 shrink-0"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <Target className="h-4 w-4" style={{ color: "var(--accent)" }} />
          <h3 className="text-xs font-bold">{t("coachTitle")}</h3>
        </div>
        <p
          className="text-[10px] truncate"
          style={{ color: "var(--text-muted)" }}
        >
          {t("coachSubtitle")}
        </p>
      </div>

      <button
        type="button"
        onClick={onRefresh}
        disabled={loading}
        className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-50"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
        <span>{t("coachRefresh")}</span>
      </button>
    </div>
  );
}

export function CoachLoadErrorCard({
  loadError,
  t,
  onRetry,
}: {
  loadError: string;
  t: AppTranslator;
  onRetry: () => void;
}) {
  return (
    <div
      className="rounded-xl border p-4 text-xs space-y-2"
      style={{
        backgroundColor: "var(--danger-soft)",
        borderColor: "var(--danger)",
        color: "var(--danger)",
      }}
    >
      <div className="flex items-center gap-2 font-medium">
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span>{loadError}</span>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--danger)",
        }}
      >
        {t("coachRetry")}
      </button>
    </div>
  );
}

export function CoachStaleWarning({
  loadError,
  t,
  onRetry,
  onDismiss,
}: {
  loadError: string;
  t: AppTranslator;
  onRetry: () => void;
  onDismiss: () => void;
}) {
  return (
    <div
      role="status"
      className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px]"
      style={{
        backgroundColor: "var(--danger-soft)",
        borderColor: "var(--danger)",
        color: "var(--danger)",
      }}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{loadError}</span>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onRetry}
          className="underline font-semibold cursor-pointer"
        >
          {t("coachRetry")}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss warning"
          className="rounded p-0.5 cursor-pointer hover:opacity-75"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}

export function CoachKpiGrid({
  report,
  t,
}: {
  report: DocumentMasteryReport;
  t: AppTranslator;
}) {
  const isTentative =
    report.testedUnitsCount === 1 &&
    report.units.some(
      (u) =>
        u.quizTotal === 1 &&
        !u.flashcardsReviewed &&
        u.latestFeynmanScore === null
    );

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
      <div
        className="rounded-xl border p-2.5"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
          {t(isTentative ? "coachTentative" : "coachKpiMastery")}
        </div>
        <div className="text-lg font-bold" style={{ color: "var(--accent)" }}>
          {report.overallScore !== null ? `${report.overallScore}%` : "—"}
        </div>
      </div>

      <div
        className="rounded-xl border p-2.5"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
          {t("coachKpiCoverage")}
        </div>
        <div className="text-lg font-bold">{report.coveragePercent}%</div>
        <div className="text-[9px]" style={{ color: "var(--text-muted)" }}>
          {report.testedUnitsCount}/{report.totalUnits}
        </div>
      </div>

      <div
        className="rounded-xl border p-2.5"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor:
            report.weakSpotCount > 0
              ? "var(--danger)"
              : "var(--border-subtle)",
        }}
      >
        <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
          {t("coachKpiWeakSpots")}
        </div>
        <div
          className="text-lg font-bold"
          style={{
            color:
              report.weakSpotCount > 0
                ? "var(--danger)"
                : "var(--text-primary)",
          }}
        >
          {report.weakSpotCount}
        </div>
      </div>

      <div
        className="rounded-xl border p-2.5"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
          {t("coachKpiDueCards")}
        </div>
        <div className="text-lg font-bold">{report.dueFlashcardsCount}</div>
        {report.delayedRetention7d && report.delayedRetention7d.eligible > 0 ? (
          <div className="text-[9px]" style={{ color: "var(--accent)" }}>
            {t("coachDelayedRetention7d")}: {report.delayedRetention7d.rate}% (
            {report.delayedRetention7d.passed}/
            {report.delayedRetention7d.eligible})
          </div>
        ) : report.retentionRate7d !== null ? (
          <div
            className="text-[9px]"
            style={{ color: "var(--text-muted)" }}
            title={t("coachDelayedRetentionNoData")}
          >
            {t("coachRetention7d")}: {report.retentionRate7d}%
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function CoachQuickCtas({
  report,
  t,
  onLaunchRemedialQuiz,
  onStartFlashcardReview,
}: {
  report: DocumentMasteryReport;
  t: AppTranslator;
  onLaunchRemedialQuiz: (unitIndex?: number, remedial?: boolean) => void;
  onStartFlashcardReview: () => void;
}) {
  if (report.weakSpotCount <= 0 && report.dueFlashcardsCount <= 0) {
    return null;
  }

  return (
    <div className="flex flex-wrap gap-2">
      {report.hasChatProvider && report.weakSpotCount > 0 && (
        <button
          type="button"
          onClick={() => onLaunchRemedialQuiz()}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer hover:opacity-90"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          <ClipboardCheck className="h-3.5 w-3.5" />
          <span>{t("coachLaunchRemedialAll")}</span>
        </button>
      )}
      {report.dueFlashcardsCount > 0 && (
        <button
          type="button"
          onClick={onStartFlashcardReview}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer hover:opacity-85"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--accent)",
            color: "var(--accent)",
          }}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>
            {t("coachReviewDueNow")} ({report.dueFlashcardsCount})
          </span>
        </button>
      )}
    </div>
  );
}
