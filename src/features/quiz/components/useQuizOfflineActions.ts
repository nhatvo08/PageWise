"use client";

import { useCallback, useState } from "react";
import type { QuizItem } from "../types";

interface UseQuizOfflineActionsArgs {
  documentId: string;
  currentUnit: number;
  quizScope: "unit" | "range" | "book" | "notes" | "mistakes";
  quizType: "mcq" | "open" | "mixed";
  offlineDefaultCount: number;
  count: number;
  locale: "vi" | "en";
  activeQuiz: QuizItem | null;
  loadQuizzes: () => Promise<void>;
  setActiveQuizId: React.Dispatch<React.SetStateAction<string>>;
  setAnswers: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setRetaking: React.Dispatch<React.SetStateAction<boolean>>;
  setRevealedHints: React.Dispatch<React.SetStateAction<Set<string>>>;
  setPartialQuiz: React.Dispatch<React.SetStateAction<{ id: string; requested: number } | null>>;
  setGenerating: React.Dispatch<React.SetStateAction<boolean>>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  onQuizGraded?: () => void;
}

export function useQuizOfflineActions({
  documentId,
  currentUnit,
  quizScope,
  quizType,
  offlineDefaultCount,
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
}: UseQuizOfflineActionsArgs) {
  const [upgrading, setUpgrading] = useState(false);
  const [selfGrading, setSelfGrading] = useState(false);
  const [showManualBuilder, setShowManualBuilder] = useState(false);

  const runGenerateOffline = useCallback(async () => {
    setGenerating(true);
    setPartialQuiz(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/quizzes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "offline",
          documentId,
          scope: quizScope === "unit" ? "unit" : "book",
          unitIndex: currentUnit,
          count: offlineDefaultCount || count,
          quizType,
          locale,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Offline quiz failed");
      await loadQuizzes();
      if (data.quiz?.id) {
        setActiveQuizId(data.quiz.id);
        setAnswers({});
        setRetaking(false);
        setRevealedHints(new Set());
        setShowManualBuilder(false);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Offline quiz failed");
    } finally {
      setGenerating(false);
    }
  }, [
    count,
    currentUnit,
    documentId,
    loadQuizzes,
    locale,
    offlineDefaultCount,
    quizScope,
    quizType,
    setActiveQuizId,
    setAnswers,
    setErrorMsg,
    setGenerating,
    setPartialQuiz,
    setRetaking,
    setRevealedHints,
  ]);

  const runUpgradeQuiz = useCallback(async () => {
    if (!activeQuiz || upgrading) return;
    setUpgrading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/quizzes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "upgrade",
          quizId: activeQuiz.id,
          locale,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Quiz upgrade failed");
      await loadQuizzes();
      setRetaking(true);
      setAnswers({});
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Quiz upgrade failed");
    } finally {
      setUpgrading(false);
    }
  }, [activeQuiz, loadQuizzes, locale, setAnswers, setErrorMsg, setRetaking, upgrading]);

  const submitSelfGrade = useCallback(
    async (questionId: string, score: 0 | 0.5 | 1) => {
      if (!activeQuiz?.latestAttempt || selfGrading) return;
      setSelfGrading(true);
      setErrorMsg(null);
      try {
        const res = await fetch("/api/quizzes", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "submit_self_grade",
            quizId: activeQuiz.id,
            attemptId: activeQuiz.latestAttempt.id,
            grades: { [questionId]: score },
            locale,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Self-grade failed");
        await loadQuizzes();
        onQuizGraded?.();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Self-grade failed");
      } finally {
        setSelfGrading(false);
      }
    },
    [activeQuiz, loadQuizzes, locale, onQuizGraded, selfGrading, setErrorMsg]
  );

  return {
    upgrading,
    selfGrading,
    showManualBuilder,
    setShowManualBuilder,
    runGenerateOffline,
    runUpgradeQuiz,
    submitSelfGrade,
  };
}
