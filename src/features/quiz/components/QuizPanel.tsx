"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import {
  AlertCircle,
  ClipboardCheck,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { BloomLevel } from "@/contracts";
import type {
  QuizExternalTrigger,
  QuizItem,
  QuizQuestion,
} from "../types";
import { QuizGeneratorHeader } from "./QuizGeneratorHeader";
import { QuizQuestionCard } from "./QuizQuestionCard";

export interface QuizPanelProps {
  documentId: string;
  currentUnit: number;
  currentUnitLabel?: string;
  totalUnits: number;
  externalTrigger?: QuizExternalTrigger | null;
  onNavigate: (unitIndex: number) => void;
  onAskTutor?: (prompt: string, unitIndex: number) => void;
  onFlashcardCreated?: () => void;
}

export function QuizPanel({
  documentId,
  currentUnit,
  currentUnitLabel,
  totalUnits,
  externalTrigger,
  onNavigate,
  onAskTutor,
  onFlashcardCreated,
}: QuizPanelProps) {
  const { t, locale } = useApp();
  const [quizzes, setQuizzes] = useState<QuizItem[]>([]);
  const [activeQuizId, setActiveQuizId] = useState<string>("");
  const [quizScope, setQuizScope] = useState<
    "unit" | "range" | "book" | "notes" | "mistakes"
  >("unit");
  const [rangeStart, setRangeStart] = useState<number>(currentUnit);
  const [rangeEnd, setRangeEnd] = useState<number>(
    Math.min(totalUnits, currentUnit + 2)
  );
  const [bloomLevel, setBloomLevel] = useState<BloomLevel>("understand");
  const [count, setCount] = useState(5);
  const [quizType, setQuizType] = useState<"mcq" | "open" | "mixed">("mixed");
  const [generating, setGenerating] = useState(false);
  const [grading, setGrading] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [retaking, setRetaking] = useState(false);
  const [revealedHints, setRevealedHints] = useState<Set<string>>(new Set());
  const [savedMistakeCards, setSavedMistakeCards] = useState<Set<string>>(
    new Set()
  );
  const [savingMistakeId, setSavingMistakeId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadQuizzes = useCallback(async () => {
    const res = await fetch(`/api/quizzes?documentId=${documentId}`);
    if (!res.ok) return;
    const data = await res.json();
    const list: QuizItem[] = data.quizzes || [];
    setQuizzes(list);
    if (list.length > 0) {
      setActiveQuizId((prev) =>
        list.some((q) => q.id === prev) ? prev : list[0].id
      );
    }
  }, [documentId]);

  useEffect(() => {
    void loadQuizzes();
  }, [loadQuizzes]);

  useEffect(() => {
    setRangeStart(currentUnit);
    setRangeEnd(Math.min(totalUnits, currentUnit + 2));
  }, [currentUnit, totalUnits]);

  const activeQuiz = quizzes.find((q) => q.id === activeQuizId) || null;

  useEffect(() => {
    setRetaking(false);
    setRevealedHints(new Set());
    if (activeQuiz?.latestAttempt) {
      setAnswers(activeQuiz.latestAttempt.answers || {});
    } else {
      setAnswers({});
    }
  }, [activeQuiz?.id, activeQuiz?.latestAttempt]);

  const runGenerate = useCallback(
    async (overrides?: {
      scope?: "unit" | "range" | "book" | "notes" | "mistakes";
      startUnit?: number;
      endUnit?: number;
      bloomLevel?: BloomLevel;
    }) => {
      const useScope = overrides?.scope ?? quizScope;
      const useStart =
        overrides?.startUnit ?? (useScope === "range" ? rangeStart : currentUnit);
      const useEnd =
        overrides?.endUnit ??
        (useScope === "range" ? Math.max(rangeStart, rangeEnd) : currentUnit);
      const useBloom = overrides?.bloomLevel ?? bloomLevel;

      setGenerating(true);
      setErrorMsg(null);
      try {
        const res = await fetch("/api/quizzes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentId,
            startUnit: useStart,
            endUnit: useEnd,
            wholeBook: useScope === "book",
            scope: useScope,
            bloomLevel: useBloom,
            count,
            quizType,
            locale,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Quiz generation failed");
        await loadQuizzes();
        if (data.quiz?.id) {
          setActiveQuizId(data.quiz.id);
          setAnswers({});
          setRetaking(false);
          setRevealedHints(new Set());
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to generate quiz"
        );
      } finally {
        setGenerating(false);
      }
    },
    [
      bloomLevel,
      count,
      currentUnit,
      documentId,
      loadQuizzes,
      locale,
      quizScope,
      quizType,
      rangeEnd,
      rangeStart,
    ]
  );

  const lastExtNonce = useRef<number>(0);
  useEffect(() => {
    if (!externalTrigger || externalTrigger.nonce === lastExtNonce.current) return;
    lastExtNonce.current = externalTrigger.nonce;
    setQuizScope(externalTrigger.scope);
    if (externalTrigger.startUnit) setRangeStart(externalTrigger.startUnit);
    if (externalTrigger.endUnit) setRangeEnd(externalTrigger.endUnit);
    if (externalTrigger.bloomLevel) setBloomLevel(externalTrigger.bloomLevel);
    if (externalTrigger.autoGenerate) {
      void runGenerate({
        scope: externalTrigger.scope,
        startUnit: externalTrigger.startUnit,
        endUnit: externalTrigger.endUnit,
        bloomLevel: externalTrigger.bloomLevel,
      });
    }
  }, [externalTrigger, runGenerate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuiz || grading) return;
    setGrading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/quizzes/grade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quizId: activeQuiz.id,
          answers,
          locale,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Grading failed");
      setRetaking(false);
      await loadQuizzes();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to grade quiz");
    } finally {
      setGrading(false);
    }
  };

  const handleCreateFlashcardFromMistake = async (q: QuizQuestion) => {
    const key = `${activeQuiz?.id}-${q.id}`;
    setSavingMistakeId(key);
    try {
      const backText = q.explanation
        ? `${q.correctAnswer}\n\n${q.explanation}`
        : q.correctAnswer;
      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          front: q.question,
          back: backText,
          cardType: "qa",
          unitIndex: q.unitIndex,
          unitLabel: q.unitLabel,
        }),
      });
      if (res.ok) {
        setSavedMistakeCards((prev) => new Set(prev).add(key));
        onFlashcardCreated?.();
      }
    } finally {
      setSavingMistakeId(null);
    }
  };

  const showingResults = Boolean(activeQuiz?.latestAttempt && !retaking);

  return (
    <div className="flex h-full flex-col">
      <QuizGeneratorHeader
        currentUnit={currentUnit}
        currentUnitLabel={currentUnitLabel}
        totalUnits={totalUnits}
        quizScope={quizScope}
        rangeStart={rangeStart}
        rangeEnd={rangeEnd}
        bloomLevel={bloomLevel}
        quizType={quizType}
        count={count}
        generating={generating}
        quizzes={quizzes}
        activeQuizId={activeQuizId}
        onScopeChange={setQuizScope}
        onRangeStartChange={setRangeStart}
        onRangeEndChange={setRangeEnd}
        onBloomChange={setBloomLevel}
        onQuizTypeChange={setQuizType}
        onCountChange={setCount}
        onGenerate={() => void runGenerate()}
        onSelectQuiz={setActiveQuizId}
      />

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {errorMsg && (
          <div
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {!activeQuiz ? (
          <div className="py-12 text-center space-y-2">
            <ClipboardCheck
              className="mx-auto h-7 w-7"
              style={{ color: "var(--text-muted)" }}
            />
            <p
              className="text-xs max-w-xs mx-auto"
              style={{ color: "var(--text-secondary)" }}
            >
              {locale === "vi"
                ? "Chọn phạm vi (mục, khoảng mục, toàn sách, ghi chú hoặc lỗ hổng) và mức độ tư duy Bloom để AI sinh bài kiểm tra sâu."
                : "Choose a scope (section, range, whole book, notes, or weak spots) and Bloom cognitive level to generate a deep study quiz."}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {showingResults && activeQuiz.latestAttempt && (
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
                    {activeQuiz.latestAttempt.score} /{" "}
                    {activeQuiz.latestAttempt.maxScore}
                  </span>
                  {activeQuiz.attemptCount && activeQuiz.attemptCount > 1 && (
                    <span className="text-[10px] opacity-80">
                      ({activeQuiz.attemptCount}{" "}
                      {locale === "vi" ? "lần làm" : "attempts"})
                    </span>
                  )}
                </div>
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
                    borderColor: "var(--accent)",
                    color: "var(--accent)",
                  }}
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{locale === "vi" ? "Làm lại" : "Retake"}</span>
                </button>
              </div>
            )}

            {activeQuiz.questions.map((q, idx) => {
              const result = showingResults
                ? activeQuiz.latestAttempt?.results?.find(
                    (r) => r.questionId === q.id
                  )
                : undefined;
              const cardKey = `${activeQuiz.id}-${q.id}`;
              return (
                <QuizQuestionCard
                  key={q.id}
                  question={q}
                  index={idx}
                  answer={answers[q.id] || ""}
                  showingResults={showingResults}
                  result={result}
                  hintVisible={revealedHints.has(q.id)}
                  cardSaved={savedMistakeCards.has(cardKey)}
                  savingMistake={savingMistakeId === cardKey}
                  onAnswerChange={(val) =>
                    setAnswers((prev) => ({ ...prev, [q.id]: val }))
                  }
                  onToggleHint={() =>
                    setRevealedHints((prev) => {
                      const next = new Set(prev);
                      if (next.has(q.id)) next.delete(q.id);
                      else next.add(q.id);
                      return next;
                    })
                  }
                  onCreateFlashcardFromMistake={() =>
                    void handleCreateFlashcardFromMistake(q)
                  }
                  onNavigate={onNavigate}
                  onAskTutor={onAskTutor}
                />
              );
            })}

            <button
              type="submit"
              disabled={grading}
              className="w-full flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {grading && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{t("quizSubmit")}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
