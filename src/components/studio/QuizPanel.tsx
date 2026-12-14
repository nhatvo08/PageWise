"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import {
  Sparkles,
  Loader2,
  CheckCircle2,
  XCircle,
  MapPin,
  AlertCircle,
  ClipboardCheck,
  Lightbulb,
  Layers,
  MessageSquare,
  RotateCcw,
  Check,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import type { BloomLevel } from "@/components/viewer/types";

interface QuizQuestion {
  id: string;
  type: "mcq" | "open";
  question: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
  hint?: string;
  bloomLevel?: BloomLevel;
  unitIndex: number;
  unitLabel: string;
}

interface QuizAttempt {
  id: string;
  score: number;
  maxScore: number;
  answers: Record<string, string>;
  results: Array<{
    questionId: string;
    isCorrect: boolean;
    score: number;
    feedback: string;
  }>;
}

interface QuizItem {
  id: string;
  title: string;
  scopeLabel: string;
  questions: QuizQuestion[];
  attemptCount?: number;
  latestAttempt: QuizAttempt | null;
}

export interface QuizExternalTrigger {
  scope: "unit" | "range" | "book" | "notes" | "mistakes";
  startUnit?: number;
  endUnit?: number;
  bloomLevel?: BloomLevel;
  autoGenerate?: boolean;
  nonce: number;
}

interface QuizPanelProps {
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
    loadQuizzes();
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
      const useStart = overrides?.startUnit ?? (useScope === "range" ? rangeStart : currentUnit);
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
        setErrorMsg(err instanceof Error ? err.message : "Failed to generate quiz");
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
      {/* Generator Controls */}
      <div
        className="border-b p-3 space-y-2 shrink-0"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <select
            value={quizScope}
            onChange={(e) =>
              setQuizScope(
                e.target.value as "unit" | "range" | "book" | "notes" | "mistakes"
              )
            }
            className="rounded-lg border px-2 py-1 outline-none max-w-[175px]"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <option value="unit">
              {currentUnitLabel || `${t("scopeCurrentUnit")} (${currentUnit})`}
            </option>
            {totalUnits > 1 && (
              <option value="range">
                {locale === "vi" ? "Khoảng mục (A → B)" : "Unit range (A → B)"}
              </option>
            )}
            <option value="book">{t("scopeWholeBook")}</option>
            <option value="notes">{t("quizScopeNotes")}</option>
            <option value="mistakes">
              {locale === "vi"
                ? "🎯 Ôn lỗ hổng / Câu từng sai"
                : "🎯 Weak Spots / Past Mistakes"}
            </option>
          </select>

          <select
            value={bloomLevel}
            onChange={(e) => setBloomLevel(e.target.value as BloomLevel)}
            className="rounded-lg border px-2 py-1 outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
            title="Bloom's Taxonomy Level"
          >
            <option value="understand">
              {locale === "vi" ? "Nhớ & Hiểu" : "Understand"}
            </option>
            <option value="apply">
              {locale === "vi" ? "Vận dụng & Phân tích" : "Apply & Analyze"}
            </option>
            <option value="case_study">
              {locale === "vi" ? "Tình huống thực tế" : "Case Study"}
            </option>
          </select>

          <select
            value={quizType}
            onChange={(e) =>
              setQuizType(e.target.value as "mcq" | "open" | "mixed")
            }
            className="rounded-lg border px-2 py-1 outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <option value="mixed">{t("quizTypeMixed")}</option>
            <option value="mcq">{t("quizTypeMcq")}</option>
            <option value="open">{t("quizTypeOpen")}</option>
          </select>

          <select
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
            className="rounded-lg border px-2 py-1 outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {[3, 4, 5, 8, 10].map((n) => (
              <option key={n} value={n}>
                {n} {locale === "vi" ? "câu" : "Q"}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={generating}
            onClick={() => void runGenerate()}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            {generating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>{t("quizGenerate")}</span>
          </button>
        </div>

        {quizScope === "range" && totalUnits > 1 && (
          <div className="flex items-center gap-2 text-xs">
            <span style={{ color: "var(--text-muted)" }}>
              {locale === "vi" ? "Từ mục:" : "From:"}
            </span>
            <input
              type="number"
              min={1}
              max={totalUnits}
              value={rangeStart}
              onChange={(e) =>
                setRangeStart(
                  Math.max(1, Math.min(totalUnits, Number(e.target.value) || 1))
                )
              }
              className="w-16 rounded-md border px-2 py-0.5 text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            />
            <span style={{ color: "var(--text-muted)" }}>→</span>
            <input
              type="number"
              min={rangeStart}
              max={totalUnits}
              value={rangeEnd}
              onChange={(e) =>
                setRangeEnd(
                  Math.max(
                    rangeStart,
                    Math.min(totalUnits, Number(e.target.value) || rangeStart)
                  )
                )
              }
              className="w-16 rounded-md border px-2 py-0.5 text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            />
            <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              / {totalUnits}
            </span>
          </div>
        )}

        {quizzes.length > 0 && (
          <select
            value={activeQuizId}
            onChange={(e) => setActiveQuizId(e.target.value)}
            className="w-full rounded-lg border px-2.5 py-1 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {quizzes.map((q) => (
              <option key={q.id} value={q.id}>
                {q.title} ({q.scopeLabel})
                {q.latestAttempt
                  ? ` — ${q.latestAttempt.score}/${q.latestAttempt.maxScore}`
                  : ""}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Quiz Body */}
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
              const hintVisible = revealedHints.has(q.id);
              const cardKey = `${activeQuiz.id}-${q.id}`;
              const cardSaved = savedMistakeCards.has(cardKey);

              return (
                <div
                  key={q.id}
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
                      <span className="mr-1">{idx + 1}.</span>
                      <div className="inline-block align-top">
                        <NoteMarkdown
                          content={q.question}
                          onNavigate={onNavigate}
                          compact
                        />
                      </div>
                    </div>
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
                  </div>

                  {/* Optional Hint toggle before submitting */}
                  {q.hint && !showingResults && (
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedHints((prev) => {
                            const next = new Set(prev);
                            if (next.has(q.id)) next.delete(q.id);
                            else next.add(q.id);
                            return next;
                          })
                        }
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
                          <NoteMarkdown
                            content={q.hint}
                            onNavigate={onNavigate}
                            compact
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {q.type === "mcq" && q.options ? (
                    <div className="space-y-1.5">
                      {q.options.map((opt) => {
                        const checked = answers[q.id] === opt;
                        return (
                          <label
                            key={opt}
                            className="flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer transition-colors"
                            style={{
                              backgroundColor: checked
                                ? "var(--accent-soft)"
                                : "var(--bg-primary)",
                              borderColor: checked
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                            }}
                          >
                            <input
                              type="radio"
                              name={q.id}
                              checked={checked}
                              onChange={() =>
                                setAnswers((prev) => ({ ...prev, [q.id]: opt }))
                              }
                              className="mt-0.5 accent-[var(--accent)]"
                            />
                            <div className="flex-1 min-w-0">
                              <NoteMarkdown
                                content={opt}
                                onNavigate={onNavigate}
                                compact
                              />
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  ) : (
                    <textarea
                      rows={3}
                      value={answers[q.id] || ""}
                      onChange={(e) =>
                        setAnswers((prev) => ({
                          ...prev,
                          [q.id]: e.target.value,
                        }))
                      }
                      placeholder={
                        locale === "vi"
                          ? "Nhập câu trả lời của bạn..."
                          : "Type your answer..."
                      }
                      className="w-full rounded-lg border px-2.5 py-2 text-xs outline-none"
                      style={{
                        backgroundColor: "var(--bg-primary)",
                        borderColor: "var(--border-subtle)",
                      }}
                    />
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
                            {locale === "vi"
                              ? "Đáp án chuẩn: "
                              : "Reference answer: "}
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

                      {/* Closed-loop remediation actions on mistakes */}
                      {!result.isCorrect && (
                        <div
                          className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t"
                          style={{ borderColor: "rgba(0,0,0,0.08)" }}
                        >
                          <button
                            type="button"
                            disabled={cardSaved || savingMistakeId === cardKey}
                            onClick={() => handleCreateFlashcardFromMistake(q)}
                            className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-75"
                            style={{
                              backgroundColor: "var(--bg-elevated)",
                              borderColor: cardSaved
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                              color: cardSaved
                                ? "var(--accent)"
                                : "var(--text-primary)",
                            }}
                          >
                            {savingMistakeId === cardKey ? (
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
                                const userAns = answers[q.id] || "(bỏ trống)";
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
