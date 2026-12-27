"use client";

import { CardLimitSummary } from "@/components/shared/CardLimitSummary";

import { useEffect, useState, useCallback, useRef } from "react";
import {
  AlertCircle,
  ClipboardCheck,
  Layers,
  Loader2,
  RefreshCw,
  Target,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { DocumentMasteryReport } from "@/lib/learning/mastery";
import { StudyPlanCard } from "./StudyPlanCard";
import { UnitMasteryMap } from "./UnitMasteryMap";
import { RagEmbeddingCard } from "./RagEmbeddingCard";

export interface StudyCoachPanelProps {
  documentId: string;
  onNavigate: (unitIndex: number) => void;
  onLaunchRemedialQuiz: (unitIndex?: number, remedial?: boolean) => void;
  onStartFlashcardReview: () => void;
  onAskTutor: (prompt: string, unitIndex: number) => void;
  onOpenNotesForUnit?: (unitIndex: number) => void;
  onWeakSpotCountChange?: (count: number) => void;
}

export function StudyCoachPanel({
  documentId,
  onNavigate,
  onLaunchRemedialQuiz,
  onStartFlashcardReview,
  onAskTutor,
  onOpenNotesForUnit,
  onWeakSpotCountChange,
}: StudyCoachPanelProps) {
  const { t, locale } = useApp();
  const [report, setReport] = useState<DocumentMasteryReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reindexing, setReindexing] = useState(false);
  const [reindexMsg, setReindexMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const loadMastery = useCallback(async () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch(`/api/learning/mastery?documentId=${documentId}`, {
        signal: ctrl.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || t("coachLoadError"));
      }
      setReport(data.mastery || null);
      onWeakSpotCountChange?.(data.mastery?.weakSpotCount || 0);
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return;
      setLoadError(
        err instanceof Error ? err.message : t("coachLoadError")
      );
    } finally {
      if (abortRef.current === ctrl) {
        setLoading(false);
      }
    }
  }, [documentId, onWeakSpotCountChange, t]);

  useEffect(() => {
    void loadMastery();
    const refresh = () => { if (!document.hidden) void loadMastery(); };
    window.addEventListener("pagewise-study-logged", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("pagewise-study-logged", refresh);
      window.removeEventListener("focus", refresh);
      abortRef.current?.abort();
    };
  }, [loadMastery]);

  const handleReindexEmbeddings = async (missingOnly = false) => {
    setReindexing(true);
    setReindexMsg(null);
    try {
      const res = await fetch(`/api/documents/${documentId}/embeddings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ missingOnly }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Embedding re-index failed");
      }
      setReindexMsg({
        ok: true,
        text:
          locale === "vi"
            ? `Đã nhúng Vector thành công: ${data.embeddedChunks}/${data.totalChunks} chunks (${data.embeddingModel}).`
            : `Vector indexing complete: ${data.embeddedChunks}/${data.totalChunks} chunks (${data.embeddingModel}).`,
      });
      await loadMastery();
    } catch (err) {
      setReindexMsg({
        ok: false,
        text: err instanceof Error ? err.message : "Re-index failed",
      });
    } finally {
      setReindexing(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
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
          onClick={() => void loadMastery()}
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

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {loading && !report ? (
          <div className="py-12 flex justify-center">
            <Loader2
              className="h-5 w-5 animate-spin"
              style={{ color: "var(--accent)" }}
            />
          </div>
        ) : loadError && !report ? (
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
              onClick={() => void loadMastery()}
              className="rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--danger)",
              }}
            >
              {t("coachRetry")}
            </button>
          </div>
        ) : report ? (
          <>
            {loadError && (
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
                    onClick={() => void loadMastery()}
                    className="underline font-semibold cursor-pointer"
                  >
                    {t("coachRetry")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLoadError(null)}
                    aria-label="Dismiss warning"
                    className="rounded p-0.5 cursor-pointer hover:opacity-75"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              </div>
            )}
            {/* 4 Compact KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div
                className="rounded-xl border p-2.5"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div
                  className="text-[10px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  {t(report.testedUnitsCount === 1 && report.units.some(u =>
                    u.quizTotal === 1 && !u.flashcardsReviewed && u.latestFeynmanScore === null
                  ) ? "coachTentative" : "coachKpiMastery")}
                </div>
                <div
                  className="text-lg font-bold"
                  style={{ color: "var(--accent)" }}
                >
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
                <div
                  className="text-[10px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  {t("coachKpiCoverage")}
                </div>
                <div className="text-lg font-bold">
                  {report.coveragePercent}%
                </div>
                <div
                  className="text-[9px]"
                  style={{ color: "var(--text-muted)" }}
                >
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
                <div
                  className="text-[10px]"
                  style={{ color: "var(--text-muted)" }}
                >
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
                <div
                  className="text-[10px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  {t("coachKpiDueCards")}
                </div>
                <div className="text-lg font-bold">
                  {report.dueFlashcardsCount}
                </div>
                {report.delayedRetention7d && report.delayedRetention7d.eligible > 0 ? (
                  <div
                    className="text-[9px]"
                    style={{ color: "var(--accent)" }}
                  >
                    {t("coachDelayedRetention7d")}: {report.delayedRetention7d.rate}% ({report.delayedRetention7d.passed}/{report.delayedRetention7d.eligible})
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

            {/* Quick CTAs */}
            {(report.weakSpotCount > 0 || report.dueFlashcardsCount > 0) && (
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
            )}

            {/* Proactive Daily Adaptive Study Plan */}
            <CardLimitSummary limits={report.cardLimits} />
            {!report.hasChatProvider && (
              <a href="/settings" className="block text-xs underline">{t("coachNoAI")}</a>
            )}
            <p className="text-xs">
              {report.remainingMinutes > 0
                ? t("coachAvailable") + " · " + report.remainingMinutes + " / " + report.dailyGoalMinutes + " " + t("coachPlanMin")
                : t(report.goalReached ? "coachGoalReached" : "coachAlmost")}
            </p>
            {[report.studyPlan, report.optionalSteps].map((steps, i) => (
              <StudyPlanCard
                key={i}
                optional={i === 1}
                offline={!report.hasChatProvider}
                steps={steps}
                dailyGoalMinutes={report.remainingMinutes}
                onStartFlashcardReview={onStartFlashcardReview}
                onLaunchRemedialQuiz={onLaunchRemedialQuiz}
                onAskTutor={onAskTutor}
                onNavigate={onNavigate}
                onOpenNotesForUnit={onOpenNotesForUnit}
              />
            ))}

            {/* Whole-book Feynman summary if present */}
            {report.documentFeynmanScore !== null && (
              <div
                className="rounded-xl border px-3 py-2 text-xs flex items-center justify-between gap-2"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <span className="font-medium truncate">
                  {t("coachDocFeynman")}
                  {report.documentFeynmanVerdict
                    ? `: ${report.documentFeynmanVerdict}`
                    : ""}
                </span>
                <span
                  className="font-bold shrink-0"
                  style={{ color: "var(--accent)" }}
                >
                  {report.documentFeynmanScore}/100
                </span>
              </div>
            )}

            {/* Priority Weak Spots & Unit Mastery Map */}
            <UnitMasteryMap
              offline={!report.hasChatProvider}
              units={report.units}
              weakSpots={report.weakSpots}
              onNavigate={onNavigate}
              onLaunchRemedialQuiz={onLaunchRemedialQuiz}
              onAskTutor={onAskTutor}
            />

            {/* Vector RAG Embeddings Card */}
            <RagEmbeddingCard
              embeddings={report.embeddings}
              reindexing={reindexing}
              reindexMsg={reindexMsg}
              onReindex={(missingOnly) =>
                void handleReindexEmbeddings(missingOnly)
              }
            />
          </>
        ) : null}
      </div>
    </div>
  );
}
