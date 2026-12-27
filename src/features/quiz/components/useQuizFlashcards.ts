"use client";

import type { QuizItem, QuizQuestion } from "../types";

interface UseQuizFlashcardsArgs {
  activeQuiz: QuizItem | null;
  inFlightMistakesRef: React.RefObject<Set<string>>;
  savedMistakeCards: Set<string>;
  setSavingMistakeIds: React.Dispatch<React.SetStateAction<Set<string>>>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  answers: Record<string, string>;
  locale: "vi" | "en";
  documentId: string;
  setSavedMistakeCards: React.Dispatch<React.SetStateAction<Set<string>>>;
  onFlashcardCreated: (() => void) | undefined;
  batchSavingMistakes: boolean;
  setBatchSavingMistakes: React.Dispatch<React.SetStateAction<boolean>>;
  setBatchSaveMsg: React.Dispatch<React.SetStateAction<string | null>>;
}

async function createFlashcardFromMistake(
  args: UseQuizFlashcardsArgs,
  q: QuizQuestion
) {
  const {
    activeQuiz,
    inFlightMistakesRef,
    savedMistakeCards,
    setSavingMistakeIds,
    setErrorMsg,
    answers,
    locale,
    documentId,
    setSavedMistakeCards,
    onFlashcardCreated,
  } = args;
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
}

async function batchSaveMistakeCards(args: UseQuizFlashcardsArgs) {
  const {
    activeQuiz,
    batchSavingMistakes,
    savedMistakeCards,
    setBatchSavingMistakes,
    setErrorMsg,
    setBatchSaveMsg,
    documentId,
    setSavedMistakeCards,
    locale,
    onFlashcardCreated,
  } = args;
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
      (
        pair
      ): pair is {
        result: (typeof wrongResults)[number];
        question: QuizQuestion;
      } =>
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
}

export function useQuizFlashcards(args: UseQuizFlashcardsArgs) {
  const handleCreateFlashcardFromMistake = (q: QuizQuestion) =>
    createFlashcardFromMistake(args, q);

  const handleBatchSaveMistakes = () => batchSaveMistakeCards(args);

  return { handleBatchSaveMistakes, handleCreateFlashcardFromMistake };
}
