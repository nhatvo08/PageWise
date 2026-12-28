"use client";

import { MapPin } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ConfidenceTapBar } from "@/components/shared/ConfidenceTapBar";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import type { ConfidenceLevel } from "@/lib/learning/calibration";
import type { QuizQuestion, QuizQuestionResult } from "../types";
import {
  QuizMcqOptions,
  QuizQuestionFeedback,
  QuizQuestionHint,
} from "./QuizQuestionCardParts";
import { RubricSelfGradeBox } from "./RubricSelfGradeBox";

interface QuizQuestionCardProps {
  question: QuizQuestion;
  index: number;
  answer: string;
  confidence?: ConfidenceLevel | null;
  showingResults: boolean;
  result?: QuizQuestionResult;
  selfGrading?: boolean;
  onSelfGrade?: (score: 0 | 0.5 | 1) => void;
  hintVisible: boolean;
  cardSaved: boolean;
  savingMistake: boolean;
  onAnswerChange: (val: string) => void;
  onConfidenceChange?: (level: ConfidenceLevel) => void;
  onToggleHint: () => void;
  onCreateFlashcardFromMistake: () => void;
  onNavigate: (unitIndex: number) => void;
  onAskTutor?: (prompt: string, unitIndex: number) => void;
}

export function QuizQuestionCard({
  question: q,
  index,
  answer,
  confidence = null,
  showingResults,
  result: outcome,
  selfGrading = false,
  onSelfGrade,
  hintVisible,
  cardSaved,
  savingMistake,
  onAnswerChange,
  onConfidenceChange,
  onToggleHint,
  onCreateFlashcardFromMistake,
  onNavigate,
  onAskTutor,
}: QuizQuestionCardProps) {
  const { t, locale } = useApp();
  const isPendingRubric = outcome?.gradingStatus === "self_grade_pending";
  const result =
    outcome?.gradingStatus === "failed" || isPendingRubric
      ? undefined
      : outcome;

  return (
    <div
      className="rounded-xl border p-3.5 space-y-3"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: result
          ? result.isCorrect
            ? "#16a34a"
            : "var(--danger)"
          : "var(--border-subtle)",
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="text-xs font-semibold leading-relaxed flex-1 min-w-0">
          <span className="mr-1">{index + 1}.</span>
          <div className="inline-block align-top">
            <NoteMarkdown
              content={q.question}
              onNavigate={onNavigate}
              compact
            />
          </div>
        </div>
        {q.sourceVerified === false ? (
          <span className="text-xs text-amber-600">{t("examUnverified")}</span>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate(q.unitIndex)}
            className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-medium shrink-0 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-secondary)",
              color: "var(--accent)",
            }}
          >
            <MapPin className="h-2.5 w-2.5" />
            <span>{q.unitLabel}</span>
          </button>
        )}
      </div>

      {q.hint && !showingResults && (
        <QuizQuestionHint
          hint={q.hint}
          locale={locale}
          hintVisible={hintVisible}
          onToggleHint={onToggleHint}
          onNavigate={onNavigate}
        />
      )}

      {q.type === "mcq" && q.options ? (
        <QuizMcqOptions
          question={q}
          answer={answer}
          showingResults={showingResults}
          onAnswerChange={onAnswerChange}
          onNavigate={onNavigate}
        />
      ) : (
        <textarea
          rows={3}
          disabled={showingResults}
          value={answer}
          onChange={(e) => onAnswerChange(e.target.value)}
          placeholder={
            locale === "vi"
              ? "Nhập câu trả lời của bạn..."
              : "Type your answer..."
          }
          className="w-full rounded-lg border px-2.5 py-2 text-xs outline-none disabled:opacity-80"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        />
      )}

      {!showingResults && onConfidenceChange && (
        <ConfidenceTapBar
          compact
          value={confidence}
          onChange={onConfidenceChange}
        />
      )}

      {(isPendingRubric || outcome?.gradingStatus === "failed") &&
        outcome &&
        onSelfGrade && (
          <RubricSelfGradeBox
            question={q}
            outcome={outcome}
            submitting={selfGrading}
            onSelfGrade={onSelfGrade}
            onNavigate={onNavigate}
          />
        )}
      {outcome?.gradingStatus === "failed" && !onSelfGrade && (
        <p
          role="status"
          className="rounded-lg p-3 text-xs"
          style={{ backgroundColor: "var(--bg-secondary)" }}
        >
          {t("quizUnscored")}
        </p>
      )}
      {result && (
        <QuizQuestionFeedback
          question={q}
          answer={answer}
          result={result}
          cardSaved={cardSaved}
          savingMistake={savingMistake}
          locale={locale}
          explanationLabel={t("quizExplanation")}
          onCreateFlashcardFromMistake={onCreateFlashcardFromMistake}
          onNavigate={onNavigate}
          onAskTutor={onAskTutor}
        />
      )}
    </div>
  );
}
