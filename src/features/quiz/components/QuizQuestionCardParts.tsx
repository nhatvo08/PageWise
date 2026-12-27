"use client";

import {
  Check,
  CheckCircle2,
  Layers,
  Lightbulb,
  Loader2,
  MessageSquare,
  XCircle,
} from "lucide-react";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import type { QuizQuestion } from "../types";

export function QuizQuestionHint({
  hint,
  locale,
  hintVisible,
  onToggleHint,
  onNavigate,
}: {
  hint: string;
  locale: "vi" | "en";
  hintVisible: boolean;
  onToggleHint: () => void;
  onNavigate: (unitIndex: number) => void;
}) {
  return (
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
          <NoteMarkdown content={hint} onNavigate={onNavigate} compact />
        </div>
      )}
    </div>
  );
}

export function QuizMcqOptions({
  question,
  answer,
  showingResults,
  onAnswerChange,
  onNavigate,
}: {
  question: QuizQuestion;
  answer: string;
  showingResults: boolean;
  onAnswerChange: (val: string) => void;
  onNavigate: (unitIndex: number) => void;
}) {
  const options = question.options || [];
  return (
    <div className="space-y-1.5">
      {options.map((opt, optIdx) => {
        const checked = answer === opt;
        const isCorrectOpt = showingResults && opt === question.correctAnswer;
        const isWrongChosen = showingResults && checked && !isCorrectOpt;
        const optReason = showingResults
          ? question.optionExplanations?.[opt]
          : undefined;
        return (
          <label
            key={`${question.id}-opt-${optIdx}`}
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
                name={question.id}
                disabled={showingResults}
                checked={checked}
                onChange={() => !showingResults && onAnswerChange(opt)}
                className="mt-0.5 accent-[var(--accent)]"
              />
              <div className="flex-1 min-w-0">
                <NoteMarkdown content={opt} onNavigate={onNavigate} compact />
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
  );
}

export function QuizQuestionFeedback({
  question,
  answer,
  result,
  cardSaved,
  savingMistake,
  locale,
  explanationLabel,
  onCreateFlashcardFromMistake,
  onNavigate,
  onAskTutor,
}: {
  question: QuizQuestion;
  answer: string;
  result: {
    questionId: string;
    isCorrect: boolean;
    score: number;
    feedback: string;
  };
  cardSaved: boolean;
  savingMistake: boolean;
  locale: "vi" | "en";
  explanationLabel: string;
  onCreateFlashcardFromMistake: () => void;
  onNavigate: (unitIndex: number) => void;
  onAskTutor?: (prompt: string, unitIndex: number) => void;
}) {
  return (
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
          {explanationLabel} ({result.score}/1)
        </span>
      </div>
      {!result.isCorrect && (
        <div className="font-medium">
          <span>
            {locale === "vi" ? "Đáp án chuẩn: " : "Reference answer: "}
          </span>
          <NoteMarkdown
            content={question.correctAnswer}
            onNavigate={onNavigate}
            compact
          />
        </div>
      )}
      <div style={{ color: "var(--text-secondary)" }}>
        <NoteMarkdown
          content={result.feedback || question.explanation}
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
                  answer || (locale === "vi" ? "(bỏ trống)" : "(blank)");
                const prompt =
                  locale === "vi"
                    ? `Mình vừa làm sai câu Quiz này tại ${question.unitLabel}:\n- **Câu hỏi:** ${question.question}\n- **Mình trả lời:** ${userAns}\n- **Đáp án chuẩn:** ${question.correctAnswer}\n\nHãy giúp mình hiểu rõ mình đang nhầm ở đâu, bản chất đúng là gì và cho 1 ví dụ ngắn để nhớ lâu nhé.`
                    : `I missed this quiz question from ${question.unitLabel}:\n- **Question:** ${question.question}\n- **My answer:** ${userAns}\n- **Reference answer:** ${question.correctAnswer}\n\nPlease help me see the misconception, explain the core principle clearly, and give a short example to remember it.`;
                onAskTutor(prompt, question.unitIndex);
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
  );
}
