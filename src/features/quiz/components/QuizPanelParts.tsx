"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ClipboardCheck, Loader2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { usePreferenceDefault, usePreferences } from "@/features/settings";
import type { BloomLevel } from "@/contracts";
import type { TranslationKey } from "@/lib/i18n/translations";
import type { QuizExternalTrigger, QuizItem, QuizQuestion } from "../types";
import { QuizQuestionCard } from "./QuizQuestionCard";
import { QuizResults } from "./QuizResults";
import { useQuizFlashcards } from "./useQuizFlashcards";
import { useQuizOfflineActions } from "./useQuizOfflineActions";

async function fetchDocumentQuizzes(documentId: string): Promise<QuizItem[] | null> {
  try {
    const res = await fetch(`/api/quizzes?documentId=${documentId}`);
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    return (data.quizzes || []) as QuizItem[];
  } catch {
    return null;
  }
}

async function requestGenerateQuiz(payload: {
  documentId: string;
  remedial?: boolean;
  startUnit: number;
  endUnit: number;
  wholeBook: boolean;
  scope: "unit" | "range" | "book" | "notes" | "mistakes";
  bloomLevel: BloomLevel;
  count: number;
  quizType: "mcq" | "open" | "mixed";
  locale: "vi" | "en";
}): Promise<QuizItem | undefined> {
  const res = await fetch("/api/quizzes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Quiz generation failed");
  return data.quiz as QuizItem | undefined;
}

async function requestGradeQuiz(payload: {
  quizId: string;
  retryAttemptId?: string;
  answers: Record<string, string>;
  confidences?: Record<string, 1 | 2 | 3>;
  locale: "vi" | "en";
}) {
  const res = await fetch("/api/quizzes/grade", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Grading failed");
  return data.attempt as { results?: Array<{ gradingStatus?: string }> } | undefined;
}

export function useQuizPanelController({
  documentId,
  currentUnit,
  totalUnits,
  externalTrigger,
  onConsumeExternalTrigger,
  onFlashcardCreated,
  onQuizGraded,
}: {
  documentId: string;
  currentUnit: number;
  totalUnits: number;
  externalTrigger?: QuizExternalTrigger | null;
  onConsumeExternalTrigger?: () => void;
  onFlashcardCreated?: () => void;
  onQuizGraded?: () => void;
}) {
  const { t, locale } = useApp();
  const [quizzes, setQuizzes] = useState<QuizItem[]>([]);
  const [activeQuizId, setActiveQuizId] = useState<string>("");
  const [quizScope, setQuizScope] = useState<"unit" | "range" | "book" | "notes" | "mistakes">("unit");
  const [rangeStart, setRangeStart] = useState<number>(currentUnit);
  const [rangeEnd, setRangeEnd] = useState<number>(Math.min(totalUnits, currentUnit + 2));
  const { quizDefaultCount, quizDefaultDifficulty } = usePreferences().fsrsAdvancedSettings;
  const [bloomLevel, setBloomLevel] = usePreferenceDefault<BloomLevel>(
    { easy: "understand", medium: "apply", hard: "case_study", mixed: "adaptive_mix" }[quizDefaultDifficulty] as BloomLevel
  );
  const [count, setCount] = usePreferenceDefault(quizDefaultCount);
  const [partialQuiz, setPartialQuiz] = useState<{ id: string; requested: number } | null>(null);
  const [quizType, setQuizType] = usePreferenceDefault<"mcq" | "open" | "mixed">(usePreferences().questionType);
  const [generating, setGenerating] = useState(false);
  const [grading, setGrading] = useState(false);
  const prefs = usePreferences();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [confidences, setConfidences] = useState<Record<string, 1 | 2 | 3>>({});
  const [retaking, setRetaking] = useState(false);
  const [revealedHints, setRevealedHints] = useState<Set<string>>(new Set());
  const [savedMistakeCards, setSavedMistakeCards] = useState<Set<string>>(new Set());
  const [savingMistakeIds, setSavingMistakeIds] = useState<Set<string>>(new Set());
  const [batchSavingMistakes, setBatchSavingMistakes] = useState(false);
  const [batchSaveMsg, setBatchSaveMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadVersionRef = useRef(0);
  const inFlightMistakesRef = useRef<Set<string>>(new Set());
  const rangeDocRef = useRef(documentId);
  const lastExtNonce = useRef<number>(0);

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
    const list = await fetchDocumentQuizzes(documentId);
    if (!list || loadVersionRef.current !== version) return;
    setQuizzes(list);
    if (list.length > 0) {
      setActiveQuizId((prev) => (list.some((q) => q.id === prev) ? prev : list[0].id));
    } else {
      setActiveQuizId("");
      setSavedMistakeCards(new Set());
    }
  }, [documentId]);

  useEffect(() => {
    void loadQuizzes();
  }, [loadQuizzes]);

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
    setAnswers(activeQuiz?.latestAttempt?.answers || {});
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
      const useStart = overrides?.startUnit ?? (useScope === "range" ? rangeStart : currentUnit);
      const useEnd = overrides?.endUnit ?? (useScope === "range" ? Math.max(rangeStart, rangeEnd) : currentUnit);
      setGenerating(true);
      setPartialQuiz(null);
      setErrorMsg(null);
      try {
        const created = await requestGenerateQuiz({
          documentId,
          remedial: overrides?.remedial,
          startUnit: useStart,
          endUnit: useEnd,
          wholeBook: useScope === "book",
          scope: useScope,
          bloomLevel: overrides?.bloomLevel ?? bloomLevel,
          count,
          quizType,
          locale,
        });
        await loadQuizzes();
        if (created?.id) {
          if (created.questions?.length < count) setPartialQuiz({ id: created.id, requested: count });
          setActiveQuizId(created.id);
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
    [bloomLevel, count, currentUnit, documentId, loadQuizzes, locale, quizScope, quizType, rangeEnd, rangeStart]
  );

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
    if (!activeQuiz || grading || (activeQuiz.latestAttempt && !retaking && !retryAttemptId)) return;
    setGrading(true);
    setErrorMsg(null);
    try {
      const attempt = await requestGradeQuiz({
        quizId: activeQuiz.id,
        retryAttemptId,
        answers: retryAttemptId ? {} : answers,
        confidences: retryAttemptId ? undefined : confidences,
        locale,
      });
      if (retryAttemptId && attempt?.results?.some((r) => r.gradingStatus === "failed")) {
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

  const {
    upgrading,
    selfGrading,
    showManualBuilder,
    setShowManualBuilder,
    runGenerateOffline,
    runUpgradeQuiz,
    submitSelfGrade,
  } = useQuizOfflineActions({
    documentId,
    currentUnit,
    quizScope,
    quizType,
    offlineDefaultCount: prefs.offlineQuizDefaultCount,
    count,
    locale,
    activeQuiz,
    loadQuizzes,
    setActiveQuizId,
    setAnswers,
    setRetaking,
    setRevealedHints,
    setPartialQuiz,
    setGenerating,
    setErrorMsg,
    onQuizGraded,
  });

  const { handleBatchSaveMistakes, handleCreateFlashcardFromMistake } = useQuizFlashcards({
    activeQuiz, inFlightMistakesRef, savedMistakeCards, setSavingMistakeIds, setErrorMsg,
    answers, locale, documentId, setSavedMistakeCards, onFlashcardCreated,
    batchSavingMistakes, setBatchSavingMistakes, setBatchSaveMsg,
  });

  return {
    t, locale, quizzes, activeQuizId, setActiveQuizId, quizScope, setQuizScope,
    rangeStart, setRangeStart, rangeEnd, setRangeEnd, bloomLevel, setBloomLevel,
    count, setCount, partialQuiz, quizType, setQuizType, generating, upgrading, grading,
    selfGrading, showManualBuilder, setShowManualBuilder, loadQuizzes,
    answers, setAnswers, confidences, setConfidences, retaking, setRetaking,
    revealedHints, setRevealedHints, savedMistakeCards, savingMistakeIds,
    batchSavingMistakes, batchSaveMsg, errorMsg, activeQuiz,
    showingResults: Boolean(activeQuiz?.latestAttempt && !retaking),
    runGenerate, runGenerateOffline, runUpgradeQuiz, submitAnswers, submitSelfGrade,
    handleBatchSaveMistakes, handleCreateFlashcardFromMistake,
  };
}

export function QuizEmptyState({ locale }: { locale: "vi" | "en" }) {
  return (
    <div className="py-12 text-center space-y-2">
      <ClipboardCheck className="mx-auto h-7 w-7" style={{ color: "var(--text-muted)" }} />
      <p className="text-xs max-w-xs mx-auto" style={{ color: "var(--text-secondary)" }}>
        {locale === "vi"
          ? "Chọn phạm vi (mục, khoảng mục, toàn sách, ghi chú hoặc lỗ hổng) và mức độ tư duy Bloom để AI sinh bài kiểm tra sâu."
          : "Choose a scope (section, range, whole book, notes, or weak spots) and Bloom cognitive level to generate a deep study quiz."}
      </p>
    </div>
  );
}

interface QuizFormBodyProps {
  t: (key: TranslationKey) => string;
  locale: "vi" | "en";
  activeQuiz: QuizItem;
  showingResults: boolean;
  grading: boolean;
  selfGrading?: boolean;
  onSelfGrade?: (questionId: string, score: 0 | 0.5 | 1) => Promise<void>;
  answers: Record<string, string>;
  confidences: Record<string, 1 | 2 | 3>;
  revealedHints: Set<string>;
  savedMistakeCards: Set<string>;
  savingMistakeIds: Set<string>;
  batchSavingMistakes: boolean;
  batchSaveMsg: string | null;
  submitAnswers: (retryAttemptId?: string) => Promise<void>;
  handleBatchSaveMistakes: () => Promise<void>;
  handleCreateFlashcardFromMistake: (q: QuizQuestion) => Promise<void>;
  setRetaking: React.Dispatch<React.SetStateAction<boolean>>;
  setAnswers: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setConfidences: React.Dispatch<React.SetStateAction<Record<string, 1 | 2 | 3>>>;
  setRevealedHints: React.Dispatch<React.SetStateAction<Set<string>>>;
  onNavigate: (unitIndex: number) => void;
  onAskTutor?: (prompt: string, unitIndex: number) => void;
}

export function QuizFormBody({
  t, locale, activeQuiz, showingResults, grading, selfGrading, onSelfGrade, answers, confidences,
  revealedHints, savedMistakeCards, savingMistakeIds, batchSavingMistakes,
  batchSaveMsg, submitAnswers, handleBatchSaveMistakes, handleCreateFlashcardFromMistake,
  setRetaking, setAnswers, setConfidences, setRevealedHints, onNavigate, onAskTutor,
}: QuizFormBodyProps) {
  return (
    <form onSubmit={(e) => { e.preventDefault(); void submitAnswers(); }} className="space-y-4">
      {showingResults && activeQuiz.latestAttempt && (
        <QuizResults {...{
          t, activeQuiz, locale, grading, submitAnswers, savedMistakeCards,
          batchSavingMistakes, handleBatchSaveMistakes, setRetaking, setAnswers, setRevealedHints,
        }} />
      )}
      {batchSaveMsg && (
        <div
          className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium"
          style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
        >
          <Check className="h-3.5 w-3.5 shrink-0" />
          <span>{batchSaveMsg}</span>
        </div>
      )}
      {activeQuiz.questions.map((q, idx) => {
        const result = showingResults
          ? activeQuiz.latestAttempt?.results?.find((r) => r.questionId === q.id)
          : undefined;
        const cardKey = `${activeQuiz.id}-${q.id}`;
        return (
          <QuizQuestionCard
            key={q.id}
            question={q}
            index={idx}
            answer={answers[q.id] || ""}
            confidence={confidences[q.id] ?? null}
            showingResults={showingResults}
            result={result}
            selfGrading={selfGrading}
            onSelfGrade={
              onSelfGrade
                ? (score) => void onSelfGrade(q.id, score)
                : undefined
            }
            hintVisible={revealedHints.has(q.id)}
            cardSaved={savedMistakeCards.has(cardKey)}
            savingMistake={savingMistakeIds.has(cardKey)}
            onAnswerChange={(val) => setAnswers((prev) => ({ ...prev, [q.id]: val }))}
            onConfidenceChange={(lvl) => setConfidences((prev) => ({ ...prev, [q.id]: lvl }))}
            onToggleHint={() =>
              setRevealedHints((prev) => {
                const next = new Set(prev);
                if (next.has(q.id)) next.delete(q.id);
                else next.add(q.id);
                return next;
              })
            }
            onCreateFlashcardFromMistake={() => void handleCreateFlashcardFromMistake(q)}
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
          style={{ backgroundColor: "var(--accent)", color: "var(--accent-foreground)" }}
        >
          {grading && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{t("quizSubmit")}</span>
        </button>
      )}
    </form>
  );
}
