"use client";

import {
  Check,
  CheckCircle2,
  Layers,
  Lightbulb,
  Loader2,
  MapPin,
  MessageSquare,
  XCircle,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ConfidenceTapBar } from "@/components/shared/ConfidenceTapBar";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import type { ConfidenceLevel } from "@/lib/learning/calibration";
import type { QuizQuestion } from "../types";

interface QuizQuestionCardProps {
  question: QuizQuestion;
  index: number;
  answer: string;
  confidence?: ConfidenceLevel | null;
  showingResults: boolean;
  result?: {
    questionId: string;
    isCorrect: boolean;
    score: number;
    feedback: string;
    gradingStatus?: "graded" | "failed";
  };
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
  const result = outcome?.gradingStatus === "failed" ? undefined : outcome;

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
        ) : <button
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
        </button>}
      </div>

      {q.hint && !showingResults && (
        <div>
          <button
            type="button"
            onClick={onToggleHint}
            className="inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer hover:opacity-80"
            style={{ color: "var(--accent)" }}
          >
            <Lightbulb className="h-3 w-3" />
            <span>
              {hintVisible
                ? locale === "vi"
                  ? "Ẩn gợi ý"
                  : "Hide hint"
                : locale === "vi"
                  ? "Xem gợi ý"
                  : "Show hint"}
            </span>
          </button>
          {hintVisible && (
            <div
              className="mt-1.5 rounded-lg border px-2.5 py-1.5 text-[11px]"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <NoteMarkdown content={q.hint} onNavigate={onNavigate} compact />
            </div>
          )}
        </div>
      )}

      {q.type === "mcq" && q.options ? (
        <div className="space-y-1.5">
          {q.options.map((opt, optIdx) => {
            const checked = answer === opt;
            const isCorrectOpt = showingResults && opt === q.correctAnswer;
            const isWrongChosen = showingResults && checked && !isCorrectOpt;
            const optReason = showingResults
              ? q.optionExplanations?.[opt]
              : undefined;
            return (
              <label
                key={`${q.id}-opt-${optIdx}`}
                className={`flex flex-col gap-1 rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                  showingResults ? "cursor-default" : "cursor-pointer"
                }`}
                style={{
                  backgroundColor: isCorrectOpt
                    ? "rgba(22, 163, 74, 0.12)"
                    : isWrongChosen
                      ? "var(--danger-soft)"
                      : checked
                        ? "var(--accent-soft)"
                        : "var(--bg-primary)",
                  borderColor: isCorrectOpt
                    ? "#16a34a"
                    : isWrongChosen
                      ? "var(--danger)"
                      : checked
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                }}
              >
                <div className="flex items-start gap-2">
                  <input
                    type="radio"
                    name={q.id}
                    disabled={showingResults}
                    checked={checked}
                    onChange={() => !showingResults && onAnswerChange(opt)}
                    className="mt-0.5 accent-[var(--accent)]"
                  />
                  <div className="flex-1 min-w-0">
                    <NoteMarkdown
                      content={opt}
                      onNavigate={onNavigate}
                      compact
                    />
                  </div>
                </div>
                {optReason && (
                  <p
                    className="pl-5 text-[11px] leading-snug"
                    style={{
                      color: isCorrectOpt
                        ? "#15803d"
                        : isWrongChosen
                          ? "var(--danger)"
                          : "var(--text-muted)",
                    }}
                  >
                    {optReason}
                  </p>
                )}
              </label>
            );
          })}
        </div>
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

      {outcome?.gradingStatus === "failed" && (
        <p role="status" className="rounded-lg p-3 text-xs" style={{ backgroundColor: "var(--bg-secondary)" }}>
          {t("quizUnscored")}
        </p>
      )}
      {result && (
        <div
          className="rounded-lg p-2.5 text-xs space-y-2"
          style={{
            backgroundColor: result.isCorrect
              ? "var(--accent-soft)"
              : "var(--danger-soft)",
          }}
        >
          <div className="flex items-center gap-1.5 font-semibold">
            {result.isCorrect ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-green-600" />
            ) : (
              <XCircle
                className="h-3.5 w-3.5"
                style={{ color: "var(--danger)" }}
              />
            )}
            <span>
              {t("quizExplanation")} ({result.score}/1)
            </span>
          </div>
          {!result.isCorrect && (
            <div className="font-medium">
              <span>
                {locale === "vi" ? "Đáp án chuẩn: " : "Reference answer: "}
              </span>
              <NoteMarkdown
                content={q.correctAnswer}
                onNavigate={onNavigate}
                compact
              />
            </div>
          )}
          <div style={{ color: "var(--text-secondary)" }}>
            <NoteMarkdown
              content={result.feedback || q.explanation}
              onNavigate={onNavigate}
              compact
            />
          </div>

          {!result.isCorrect && (
            <div
              className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t"
              style={{ borderColor: "rgba(0,0,0,0.08)" }}
            >
              <button
                type="button"
                disabled={cardSaved || savingMistake}
                onClick={onCreateFlashcardFromMistake}
                className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-75"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: cardSaved
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: cardSaved ? "var(--accent)" : "var(--text-primary)",
                }}
              >
                {savingMistake ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : cardSaved ? (
                  <Check className="h-3 w-3" />
                ) : (
                  <Layers className="h-3 w-3" />
                )}
                <span>
                  {cardSaved
                    ? locale === "vi"
                      ? "Đã lưu Flashcard"
                      : "Flashcard Saved"
                    : locale === "vi"
                      ? "Tạo Flashcard từ câu sai"
                      : "Turn mistake into Flashcard"}
                </span>
              </button>

              {onAskTutor && (
                <button
                  type="button"
                  onClick={() => {
                    const userAns =
                      answer ||
                      (locale === "vi" ? "(bỏ trống)" : "(blank)");
                    const prompt =
                      locale === "vi"
                        ? `Mình vừa làm sai câu Quiz này tại ${q.unitLabel}:\n- **Câu hỏi:** ${q.question}\n- **Mình trả lời:** ${userAns}\n- **Đáp án chuẩn:** ${q.correctAnswer}\n\nHãy giúp mình hiểu rõ mình đang nhầm ở đâu, bản chất đúng là gì và cho 1 ví dụ ngắn để nhớ lâu nhé.`
                        : `I missed this quiz question from ${q.unitLabel}:\n- **Question:** ${q.question}\n- **My answer:** ${userAns}\n- **Reference answer:** ${q.correctAnswer}\n\nPlease help me see the misconception, explain the core principle clearly, and give a short example to remember it.`;
                    onAskTutor(prompt, q.unitIndex);
                  }}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-foreground)",
                  }}
                >
                  <MessageSquare className="h-3 w-3" />
                  <span>
                    {locale === "vi"
                      ? "Hỏi Gia sư AI giải thích"
                      : "Ask AI Tutor why"}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
