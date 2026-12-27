import { useCallback } from "react";
import type { FsrsRatingKey, StoredFlashcardFsrs } from "@/lib/learning/fsrs";
import type { ConfidenceLevel } from "@/lib/learning/calibration";
import type { FlashcardItem } from "../types";
import type { UndoEntry } from "./useFlashcardReview";

interface UseReviewRatingArgs {
  activeCard: FlashcardItem;
  submittingRef: React.RefObject<boolean>;
  setSubmittingRating: React.Dispatch<React.SetStateAction<boolean>>;
  onError: ((msg: string | null) => void) | undefined;
  aiHint: { hint: string; mnemonic: string; } | null;
  recallEval: { score: number; suggestedRating: FsrsRatingKey; feedback: string; } | null;
  setLastUndo: React.Dispatch<React.SetStateAction<UndoEntry | null>>;
  setFlipped: React.Dispatch<React.SetStateAction<boolean>>;
  resetReviewAssist: () => void;
  setCards: React.Dispatch<React.SetStateAction<FlashcardItem[]>>;
  onReload: (() => Promise<void>) | undefined;
  onReviewCompleted: (() => void) | undefined;
  lastUndo: UndoEntry | null;
  confidenceLevel: ConfidenceLevel | null;
  cardShownAtRef: React.RefObject<number>;
}

export function useReviewRating({
  activeCard, submittingRef, setSubmittingRating, onError, aiHint, recallEval, setLastUndo,
  setFlipped, resetReviewAssist, setCards, onReload, onReviewCompleted, lastUndo,
  confidenceLevel, cardShownAtRef,
}: UseReviewRatingArgs) {
  const handleRate = useCallback(
    async (rating: FsrsRatingKey) => {
      if (!activeCard || submittingRef.current) return;
      submittingRef.current = true;
      setSubmittingRating(true);
      onError?.(null);
      try {
        const elapsedMs = Math.max(0, Math.min(3_600_000, Date.now() - (cardShownAtRef.current || Date.now())));
        const res = await fetch(`/api/flashcards/${activeCard.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rating,
            hintUsed: Boolean(aiHint),
            recallScore: recallEval?.score,
            confidenceLevel: confidenceLevel ?? undefined,
            responseMs: elapsedMs,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || "Failed to schedule review");
        }

        const now = Date.now();
        const updatedCard = data.flashcard as FlashcardItem | undefined;
        const buriedIds: string[] = Array.isArray(data.buriedSiblingIds)
          ? data.buriedSiblingIds
          : [];

        if (data.previousState) {
          setLastUndo({
            cardId: activeCard.id,
            reviewId: data.reviewId ?? null,
            previousState: data.previousState as StoredFlashcardFsrs,
            previousIsLeech: Boolean(data.previousIsLeech),
            buriedSiblingIds: buriedIds,
          });
        }

        setFlipped(false);
        resetReviewAssist();

        const buriedSet = new Set(buriedIds);
        if (updatedCard) {
          setCards((prev) =>
            prev.map((c) => {
              if (c.id === activeCard.id) {
                return {
                  ...c,
                  ...updatedCard,
                  isDue:
                    updatedCard.dueAt <= now &&
                    !updatedCard.isSuspended &&
                    !updatedCard.isBuried,
                };
              }
              if (buriedSet.has(c.id)) {
                return {
                  ...c,
                  isBuried: true,
                  isDue: false,
                };
              }
              return c;
            })
          );
        }
        await onReload?.();
        onReviewCompleted?.();
      } catch (err) {
        onError?.(
          err instanceof Error ? err.message : "Failed to save flashcard review"
        );
      } finally {
        submittingRef.current = false;
        setSubmittingRating(false);
      }
    },
    [
      activeCard, aiHint, cardShownAtRef, confidenceLevel, onError, onReload, onReviewCompleted, recallEval?.score,
      resetReviewAssist, setCards, setFlipped, setLastUndo, setSubmittingRating, submittingRef,
    ]
  );

  const handleUndo = useCallback(async () => {
    if (!lastUndo || submittingRef.current) return;
    submittingRef.current = true;
    setSubmittingRating(true);
    onError?.(null);
    try {
      const res = await fetch(`/api/flashcards/${lastUndo.cardId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "undo_review",
          reviewId: lastUndo.reviewId || undefined,
          previousState: lastUndo.previousState,
          previousIsLeech: lastUndo.previousIsLeech,
          buriedSiblingIds: lastUndo.buriedSiblingIds,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Undo failed");

      const restoredBuriedSet = new Set(
        Array.isArray(data.buriedSiblingIds)
          ? data.buriedSiblingIds
          : lastUndo.buriedSiblingIds
      );
      if (data.flashcard) {
        setCards((prev) =>
          prev.map((c) => {
            if (c.id === lastUndo.cardId) {
              return { ...c, ...data.flashcard, isDue: true };
            }
            if (restoredBuriedSet.has(c.id)) {
              return {
                ...c,
                isBuried: false,
                buriedUntil: null,
                isDue: c.dueAt <= Date.now() && !c.isSuspended,
              };
            }
            return c;
          })
        );
      }
      await onReload?.();
      setLastUndo(null);
      setFlipped(false);
      resetReviewAssist();
      onReviewCompleted?.();
    } catch (err) {
      onError?.(err instanceof Error ? err.message : "Undo failed");
    } finally {
      submittingRef.current = false;
      setSubmittingRating(false);
    }
  }, [
    lastUndo, onError, onReload, onReviewCompleted, resetReviewAssist, setCards, setFlipped,
    setLastUndo, setSubmittingRating, submittingRef,
  ]);

  return { handleRate, handleUndo };
}
