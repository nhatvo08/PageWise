"use client";

import { Check, Layers, Loader2, RotateCcw } from "lucide-react";
import { quizScoreLabel } from "../score";
import { useApp } from "@/components/providers/AppProvider";
import type { QuizItem } from "../types";

interface QuizResultsProps {
  t: ReturnType<typeof useApp>["t"];
  activeQuiz: QuizItem;
  locale: "vi" | "en";
  grading: boolean;
  submitAnswers: (retryAttemptId?: string) => Promise<void>;
  savedMistakeCards: Set<string>;
  batchSavingMistakes: boolean;
  handleBatchSaveMistakes: () => Promise<void>;
  setRetaking: React.Dispatch<React.SetStateAction<boolean>>;
  setAnswers: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setRevealedHints: React.Dispatch<React.SetStateAction<Set<string>>>;
}

export function QuizResults({
  t, activeQuiz, locale, grading, submitAnswers, savedMistakeCards, batchSavingMistakes,
  handleBatchSaveMistakes, setRetaking, setAnswers, setRevealedHints,
}: QuizResultsProps) {
  if (!activeQuiz.latestAttempt) return null;
  return (
    <div
      className="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold"
      style={{
        backgroundColor: "var(--accent-soft)",
        borderColor: "var(--accent)",
        color: "var(--accent)",
      }}
    >
      <div className="flex items-center gap-2">
        <span>{t("quizScore")}:</span>
        <span className="text-base">
          {quizScoreLabel(activeQuiz.latestAttempt, t)}
        </span>
        {activeQuiz.attemptCount && activeQuiz.attemptCount > 1 && (
          <span className="text-[10px] opacity-80">
            ({activeQuiz.attemptCount}{" "}
            {locale === "vi" ? "lần làm" : "attempts"})
          </span>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        {activeQuiz.latestAttempt.results.some(
          (r) => r.gradingStatus === "failed"
        ) && (
          <button
            type="button"
            disabled={grading}
            onClick={() => void submitAnswers(activeQuiz.latestAttempt?.id)}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer"
            style={{
              backgroundColor: "var(--danger-soft)",
              borderColor: "var(--danger)",
              color: "var(--danger)",
            }}
          >
            <span>
              {locale === "vi" ? "Chấm lại AI" : "Retry AI Grade"}
            </span>
          </button>
        )}
        {activeQuiz.latestAttempt.results.some(
          (r) => !r.isCorrect && r.gradingStatus !== "failed"
        ) && (() => {
          const wrongTotal = activeQuiz.latestAttempt.results.filter(
            (r) => !r.isCorrect && r.gradingStatus !== "failed"
          ).length;
          const unsavedWrong = activeQuiz.latestAttempt.results.filter(
            (r) =>
              !r.isCorrect &&
              r.gradingStatus !== "failed" &&
              !savedMistakeCards.has(`${activeQuiz.id}-${r.questionId}`)
          ).length;
          return (
            <>
              <button
                type="button"
                disabled={batchSavingMistakes || unsavedWrong === 0}
                onClick={() => void handleBatchSaveMistakes()}
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-60"
                style={{
                  backgroundColor: "var(--accent)",
                  borderColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                {batchSavingMistakes ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : unsavedWrong === 0 ? (
                  <Check className="h-3 w-3" />
                ) : (
                  <Layers className="h-3 w-3" />
                )}
                <span>
                  {unsavedWrong === 0
                    ? locale === "vi"
                      ? `Đã lưu ${wrongTotal} thẻ FSRS`
                      : `Saved ${wrongTotal} FSRS cards`
                    : locale === "vi"
                      ? `Lưu ${unsavedWrong} câu sai → FSRS`
                      : `Save ${unsavedWrong} mistakes → FSRS`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const wrongIds = new Set(
                    activeQuiz.latestAttempt?.results
                      .filter((r) => !r.isCorrect && r.gradingStatus !== "failed")
                      .map((r) => r.questionId) || []
                  );
                  setRetaking(true);
                  setAnswers((prev) => {
                    const next = { ...prev };
                    for (const wid of wrongIds) delete next[wid];
                    return next;
                  });
                  setRevealedHints(new Set());
                }}
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--accent)",
                  color: "var(--accent)",
                }}
              >
                <RotateCcw className="h-3 w-3" />
                <span>
                  {locale === "vi" ? "Làm lại câu sai" : "Retry Wrong"}
                </span>
              </button>
            </>
          );
        })()}
        <button
          type="button"
          onClick={() => {
            setRetaking(true);
            setAnswers({});
            setRevealedHints(new Set());
          }}
          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        >
          <RotateCcw className="h-3 w-3" />
          <span>{locale === "vi" ? "Làm lại" : "Retake"}</span>
        </button>
      </div>
    </div>
  );
}
