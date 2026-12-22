"use client";

import { usePreferences, usePreferenceDefault } from "@/features/settings";
import { useEffect, useState, useCallback, useRef } from "react";
import {
  AlertCircle,
  Check,
  ClipboardCheck,
  Layers,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { quizScoreLabel } from "../score";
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
  onConsumeExternalTrigger?: () => void;
  onNavigate: (unitIndex: number) => void;
  onAskTutor?: (prompt: string, unitIndex: number) => void;
  onFlashcardCreated?: () => void;
  onQuizGraded?: () => void;
}

export function QuizPanel({
  documentId,
  currentUnit,
  currentUnitLabel,
  totalUnits,
  externalTrigger,
  onConsumeExternalTrigger,
  onNavigate,
  onAskTutor,
  onFlashcardCreated,
  onQuizGraded,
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
  const { quizDefaultCount, quizDefaultDifficulty } = usePreferences().fsrsAdvancedSettings;
  const [bloomLevel, setBloomLevel] = usePreferenceDefault<BloomLevel>({
    easy: "understand", medium: "apply", hard: "case_study", mixed: "adaptive_mix",
  }[quizDefaultDifficulty] as BloomLevel);
  const [count, setCount] = usePreferenceDefault(quizDefaultCount);
  const [partialQuiz, setPartialQuiz] = useState<{ id: string; requested: number } | null>(null);
  const [quizType, setQuizType] = usePreferenceDefault<"mcq" | "open" | "mixed">(usePreferences().questionType);
  const [generating, setGenerating] = useState(false);
  const [grading, setGrading] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [retaking, setRetaking] = useState(false);
  const [revealedHints, setRevealedHints] = useState<Set<string>>(new Set());
  const [savedMistakeCards, setSavedMistakeCards] = useState<Set<string>>(
    new Set()
  );
  const [savingMistakeIds, setSavingMistakeIds] = useState<Set<string>>(
    new Set()
  );
  const [batchSavingMistakes, setBatchSavingMistakes] = useState(false);
  const [batchSaveMsg, setBatchSaveMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadVersionRef = useRef(0);
  const inFlightMistakesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    loadVersionRef.current += 1;
    inFlightMistakesRef.current.clear();
    setQuizzes([]);
    setActiveQuizId("");
    setSavedMistakeCards(new Set());
    setSavingMistakeIds(new Set());
    setBatchSaveMsg(null);
    setErrorMsg(null);
    setAnswers({});
    setRetaking(false);
    setRevealedHints(new Set());
  }, [documentId]);

  const loadQuizzes = useCallback(async () => {
    const version = ++loadVersionRef.current;
    try {
      const res = await fetch(`/api/quizzes?documentId=${documentId}`);
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      if (loadVersionRef.current !== version) return;
      const list: QuizItem[] = data.quizzes || [];
      setQuizzes(list);
      if (list.length > 0) {
        setActiveQuizId((prev) =>
          list.some((q) => q.id === prev) ? prev : list[0].id
        );
      } else {
        setActiveQuizId("");
        setSavedMistakeCards(new Set());
      }
    } catch {
      // non-fatal
    }
  }, [documentId]);

  useEffect(() => {
    void loadQuizzes();
  }, [loadQuizzes]);

  // Initialize the quiz range per document; scrolling to another unit must not
  // discard a range the learner deliberately selected.
  const rangeDocRef = useRef(documentId);
  useEffect(() => {
    if (rangeDocRef.current === documentId) return;
    rangeDocRef.current = documentId;
    setRangeStart(currentUnit);
    setRangeEnd(Math.min(totalUnits, currentUnit + 2));
  }, [documentId, currentUnit, totalUnits]);

  const activeQuiz = quizzes.find((q) => q.id === activeQuizId) || null;

  useEffect(() => {
    setBatchSaveMsg(null);
    setErrorMsg(null);
  }, [activeQuizId]);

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
      remedial?: boolean;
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
      setPartialQuiz(null);
      setErrorMsg(null);
      try {
        const res = await fetch("/api/quizzes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentId,
            remedial: overrides?.remedial,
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
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Quiz generation failed");
        await loadQuizzes();
        if (data.quiz?.id) {
          if (data.quiz.questions?.length < count) {
            setPartialQuiz({ id: data.quiz.id, requested: count });
          }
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
    onConsumeExternalTrigger?.();
    setQuizScope(externalTrigger.scope);
    if (externalTrigger.startUnit) setRangeStart(externalTrigger.startUnit);
    if (externalTrigger.endUnit) setRangeEnd(externalTrigger.endUnit);
    if (externalTrigger.bloomLevel) setBloomLevel(externalTrigger.bloomLevel);
    if (externalTrigger.autoGenerate) {
      void runGenerate({
        scope: externalTrigger.scope,
        remedial: externalTrigger.remedial,
        startUnit: externalTrigger.startUnit,
        endUnit: externalTrigger.endUnit,
        bloomLevel: externalTrigger.bloomLevel,
      });
    }
  }, [externalTrigger, onConsumeExternalTrigger, runGenerate, setBloomLevel]);

  const submitAnswers = async (retryAttemptId?: string) => {
    if (!activeQuiz || grading || (activeQuiz.latestAttempt && !retaking && !retryAttemptId)) {
      return;
    }
    setGrading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/quizzes/grade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quizId: activeQuiz.id,
          retryAttemptId,
          answers: retryAttemptId ? {} : answers,
          locale,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Grading failed");
      if (retryAttemptId && data.attempt?.results.some((r: {gradingStatus?: string}) => r.gradingStatus === "failed")) {
        setErrorMsg(t("quizRetryFailed"));
      }
      setRetaking(false);
      await loadQuizzes();
      onQuizGraded?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to grade quiz");
    } finally {
      setGrading(false);
    }
  };

  const handleCreateFlashcardFromMistake = async (q: QuizQuestion) => {
    if (!activeQuiz) return;
    const key = `${activeQuiz.id}-${q.id}`;
    if (inFlightMistakesRef.current.has(key) || savedMistakeCards.has(key)) {
      return;
    }
    inFlightMistakesRef.current.add(key);
    setSavingMistakeIds((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
    setErrorMsg(null);
    try {
      // Distill missed question into a clean atomic Active Recall card via fast AI (fallback to direct fields)
      let frontText = q.question.slice(0, 1800);
      let backText = (
        q.explanation ? `${q.correctAnswer}\n\n${q.explanation}` : q.correctAnswer
      ).slice(0, 3600);
      let cardType: "qa" | "cloze" = "qa";

      try {
        const distillRes = await fetch("/api/flashcards/assist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "distill_mistake",
            front: q.question,
            back: backText,
            userAnswer: answers[q.id] || "",
            locale,
          }),
        });
        if (distillRes.ok) {
          const distilled = await distillRes.json();
          if (distilled.front && distilled.back) {
            frontText = String(distilled.front).slice(0, 1800);
            backText = String(distilled.back).slice(0, 3600);
            cardType = distilled.cardType === "cloze" ? "cloze" : "qa";
          }
        }
      } catch {
        // Fallback to direct question/answer
      }

      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          sourceQuizAttemptId: activeQuiz.latestAttempt?.id,
          front: frontText,
          back: backText,
          cardType,
          unitIndex: q.unitIndex,
          unitLabel: q.unitLabel,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Failed to save flashcard");
      }
      setSavedMistakeCards((prev) => new Set(prev).add(key));
      onFlashcardCreated?.();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save flashcard"
      );
    } finally {
      inFlightMistakesRef.current.delete(key);
      setSavingMistakeIds((prev) => {
        if (!prev.has(key)) return prev;
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  };

  const handleBatchSaveMistakes = async () => {
    if (!activeQuiz?.latestAttempt || batchSavingMistakes) return;
    const wrongResults = activeQuiz.latestAttempt.results.filter(
      (r) => !r.isCorrect && r.gradingStatus !== "failed"
    );
    const pendingQuestions = wrongResults
      .map((r) => ({
        result: r,
        question: activeQuiz.questions.find((q) => q.id === r.questionId),
      }))
      .filter(
        (pair): pair is { result: (typeof wrongResults)[number]; question: QuizQuestion } =>
          Boolean(pair.question) &&
          !savedMistakeCards.has(`${activeQuiz.id}-${pair.question!.id}`)
      );

    if (pendingQuestions.length === 0) return;

    setBatchSavingMistakes(true);
    setErrorMsg(null);
    setBatchSaveMsg(null);
    try {
      const cardsPayload = pendingQuestions.map(({ question, result }) => {
        const backParts = [question.correctAnswer];
        if (question.explanation) backParts.push(question.explanation);
        else if (result.feedback) backParts.push(result.feedback);
        return {
          front: question.question.slice(0, 1800),
          back: backParts.join("\n\n").slice(0, 3600),
          cardType: "qa" as const,
          unitIndex: question.unitIndex,
          unitLabel: question.unitLabel,
        };
      });

      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "batch-create",
          documentId,
          sourceQuizAttemptId: activeQuiz.latestAttempt.id,
          deduplicate: true,
          cards: cardsPayload,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to create flashcards from mistakes");
      }

      setSavedMistakeCards((prev) => {
        const next = new Set(prev);
        for (const { question } of pendingQuestions) {
          next.add(`${activeQuiz.id}-${question.id}`);
        }
        return next;
      });
      const createdCount = Array.isArray(data.flashcards)
        ? data.flashcards.length
        : 0;
      const skipped = Number(data.skippedDuplicates || 0);
      setBatchSaveMsg(
        locale === "vi"
          ? `Đã thêm ${createdCount} thẻ FSRS từ lỗi sai${skipped > 0 ? ` (bỏ qua ${skipped} thẻ trùng)` : ""}.`
          : `Added ${createdCount} FSRS card(s) from mistakes${skipped > 0 ? ` (${skipped} duplicate skipped)` : ""}.`
      );
      onFlashcardCreated?.();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save mistake cards"
      );
    } finally {
      setBatchSavingMistakes(false);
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
        generating={generating || grading}
        quizzes={quizzes}
        activeQuizId={activeQuizId}
        onScopeChange={setQuizScope}
        onRangeStartChange={setRangeStart}
        onRangeEndChange={setRangeEnd}
        onBloomChange={setBloomLevel}
        onQuizTypeChange={setQuizType}
        onCountChange={setCount}
        onGenerate={() => void runGenerate()}
        onSelectQuiz={(id) => { if (!grading) setActiveQuizId(id); }}
      />

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {activeQuiz && partialQuiz?.id === activeQuiz.id && !showingResults && (
          <p role="status" className="rounded-lg bg-accent-soft px-3 py-2 text-xs leading-relaxed">
            {t("quizPartialResult")
              .replace("{actual}", String(activeQuiz.questions.length))
              .replace("{requested}", String(partialQuiz.requested))}
          </p>
        )}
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
          <form onSubmit={(e) => { e.preventDefault(); void submitAnswers(); }} className="space-y-4">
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
            )}

            {batchSaveMsg && (
              <div
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                <Check className="h-3.5 w-3.5 shrink-0" />
                <span>{batchSaveMsg}</span>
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
                  savingMistake={savingMistakeIds.has(cardKey)}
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

            {!showingResults && (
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
            )}
          </form>
        )}
      </div>
    </div>
  );
}
