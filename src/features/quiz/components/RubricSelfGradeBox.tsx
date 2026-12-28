"use client";

import { CheckCircle2, HelpCircle, Loader2, XCircle } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import type { QuizQuestion, QuizQuestionResult } from "../types";

interface RubricSelfGradeBoxProps {
  question: QuizQuestion;
  outcome: QuizQuestionResult;
  submitting: boolean;
  onSelfGrade: (score: 0 | 0.5 | 1) => void;
  onNavigate: (unitIndex: number) => void;
}

export function RubricSelfGradeBox({
  question,
  outcome,
  submitting,
  onSelfGrade,
  onNavigate,
}: RubricSelfGradeBoxProps) {
  const { t, locale } = useApp();
  const matched = outcome.matchedKeywords ?? [];
  const missed = outcome.missedKeywords ?? [];
  const totalKw = matched.length + missed.length;
  const overlapPct = totalKw > 0 ? Math.round((matched.length / totalKw) * 100) : null;

  return (
    <div
      className="rounded-lg border p-3 text-xs space-y-2.5"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--accent)",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold" style={{ color: "var(--accent)" }}>
          {t("quizRubricSelfGradeTitle")}
        </span>
        {overlapPct !== null && (
          <span
            className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            {locale === "vi"
              ? `Khớp ${overlapPct}% từ khóa`
              : `${overlapPct}% keyword match`}
          </span>
        )}
      </div>

      <div className="space-y-1">
        <div className="text-[11px] font-semibold" style={{ color: "var(--text-secondary)" }}>
          {t("quizRubricReferenceLabel")}
        </div>
        <div
          className="rounded-md border px-2.5 py-1.5"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <NoteMarkdown content={question.correctAnswer} onNavigate={onNavigate} compact />
        </div>
      </div>

      {question.sourceQuote && (
        <p
          className="border-l-2 pl-2 text-[11px] italic"
          style={{
            borderColor: "var(--accent)",
            color: "var(--text-muted)",
          }}
        >
          “{question.sourceQuote}”
        </p>
      )}

      {(matched.length > 0 || missed.length > 0) && (
        <div className="flex flex-wrap gap-1 text-[10px]">
          {matched.slice(0, 6).map((kw) => (
            <span
              key={`m-${kw}`}
              className="rounded-full px-1.5 py-0.5 font-medium"
              style={{ backgroundColor: "rgba(22, 163, 74, 0.14)", color: "#15803d" }}
            >
              ✓ {kw}
            </span>
          ))}
          {missed.slice(0, 6).map((kw) => (
            <span
              key={`x-${kw}`}
              className="rounded-full px-1.5 py-0.5 font-medium"
              style={{ backgroundColor: "var(--bg-primary)", color: "var(--text-muted)" }}
            >
              ○ {kw}
            </span>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        <button
          type="button"
          disabled={submitting}
          onClick={() => onSelfGrade(1)}
          className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
          style={{
            backgroundColor:
              outcome.suggestedScore === 1 ? "rgba(22, 163, 74, 0.16)" : "var(--bg-elevated)",
            borderColor: "#16a34a",
            color: "#15803d",
          }}
        >
          {submitting ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />}
          <span>{t("quizSelfGradeFull")}</span>
        </button>

        <button
          type="button"
          disabled={submitting}
          onClick={() => onSelfGrade(0.5)}
          className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
          style={{
            backgroundColor:
              outcome.suggestedScore === 0.5 ? "rgba(217, 119, 6, 0.16)" : "var(--bg-elevated)",
            borderColor: "#d97706",
            color: "#b45309",
          }}
        >
          <HelpCircle className="h-3 w-3" />
          <span>{t("quizSelfGradePartial")}</span>
        </button>

        <button
          type="button"
          disabled={submitting}
          onClick={() => onSelfGrade(0)}
          className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
          style={{
            backgroundColor:
              outcome.suggestedScore === 0 ? "var(--danger-soft)" : "var(--bg-elevated)",
            borderColor: "var(--danger)",
            color: "var(--danger)",
          }}
        >
          <XCircle className="h-3 w-3" />
          <span>{t("quizSelfGradeZero")}</span>
        </button>
      </div>
    </div>
  );
}
