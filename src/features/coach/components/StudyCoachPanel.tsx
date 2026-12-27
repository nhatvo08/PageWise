"use client";

import { CardLimitSummary } from "@/components/shared/CardLimitSummary";

import { useEffect, useState, useCallback, useRef } from "react";
import { Loader2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { DocumentMasteryReport } from "@/lib/learning/mastery";
import { StudyPlanCard } from "./StudyPlanCard";
import { UnitMasteryMap } from "./UnitMasteryMap";
import { RagEmbeddingCard } from "./RagEmbeddingCard";
import {
  CoachHeader,
  CoachKpiGrid,
  CoachLoadErrorCard,
  CoachQuickCtas,
  CoachStaleWarning,
} from "./StudyCoachPanelParts";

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
    const refresh = () => {
      if (!document.hidden) void loadMastery();
    };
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
      <CoachHeader t={t} loading={loading} onRefresh={() => void loadMastery()} />

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {loading && !report ? (
          <div className="py-12 flex justify-center">
            <Loader2
              className="h-5 w-5 animate-spin"
              style={{ color: "var(--accent)" }}
            />
          </div>
        ) : loadError && !report ? (
          <CoachLoadErrorCard
            loadError={loadError}
            t={t}
            onRetry={() => void loadMastery()}
          />
        ) : report ? (
          <>
            {loadError && (
              <CoachStaleWarning
                loadError={loadError}
                t={t}
                onRetry={() => void loadMastery()}
                onDismiss={() => setLoadError(null)}
              />
            )}

            <CoachKpiGrid report={report} t={t} />

            <CoachQuickCtas
              report={report}
              t={t}
              onLaunchRemedialQuiz={onLaunchRemedialQuiz}
              onStartFlashcardReview={onStartFlashcardReview}
            />

            <CardLimitSummary limits={report.cardLimits} />
            {!report.hasChatProvider && (
              <a href="/settings" className="block text-xs underline">
                {t("coachNoAI")}
              </a>
            )}
            <p className="text-xs">
              {report.remainingMinutes > 0
                ? t("coachAvailable") +
                  " · " +
                  report.remainingMinutes +
                  " / " +
                  report.dailyGoalMinutes +
                  " " +
                  t("coachPlanMin")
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

            <UnitMasteryMap
              offline={!report.hasChatProvider}
              units={report.units}
              weakSpots={report.weakSpots}
              onNavigate={onNavigate}
              onLaunchRemedialQuiz={onLaunchRemedialQuiz}
              onAskTutor={onAskTutor}
            />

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
