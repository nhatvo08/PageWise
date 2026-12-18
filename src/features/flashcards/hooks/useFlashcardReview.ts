"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { hasClozeSyntax } from "@/lib/learning/cloze";
import type { FsrsRatingKey, StoredFlashcardFsrs } from "@/lib/learning/fsrs";
import type { FlashcardItem } from "../types";

import { reviewQueue } from "../queue";

interface UndoEntry {
  cardId: string;
  reviewId: string | null;
  previousState: StoredFlashcardFsrs;
  previousIsLeech: boolean;
  buriedSiblingIds: string[];
}

export interface LeechRewriteDraft {
  cardId: string;
  front: string;
  back: string;
  cardType: "qa" | "cloze";
}

interface UseFlashcardReviewArgs {
  cards: FlashcardItem[];
  setCards: React.Dispatch<React.SetStateAction<FlashcardItem[]>>;
  active: boolean;
  locale: "vi" | "en";
  onReload?: () => Promise<void>;
  onReviewCompleted?: () => void;
  onError?: (msg: string | null) => void;
}

export function useFlashcardReview({
  cards,
  setCards,
  active,
  locale,
  onReload,
  onReviewCompleted,
  onError,
}: UseFlashcardReviewArgs) {
  const [flipped, setFlipped] = useState(false);
  const [submittingRating, setSubmittingRating] = useState(false);
  const [typedRecall, setTypedRecall] = useState("");
  const [assistLoading, setAssistLoading] = useState<
    "hint" | "grade_recall" | "rewrite_leech" | null
  >(null);
  const [aiHint, setAiHint] = useState<{
    hint: string;
    mnemonic: string;
  } | null>(null);
  const [recallEval, setRecallEval] = useState<{
    score: number;
    suggestedRating: FsrsRatingKey;
    feedback: string;
  } | null>(null);
  const [leechDraft, setLeechDraft] = useState<LeechRewriteDraft | null>(null);
  const [lastUndo, setLastUndo] = useState<UndoEntry | null>(null);
  const assistReqIdRef = useRef(0);
  const activeCardIdRef = useRef<string | null>(null);
  const submittingRef = useRef(false);

  const resetReviewAssist = useCallback(() => {
    assistReqIdRef.current += 1;
    setTypedRecall("");
    setAiHint(null);
    setRecallEval(null);
    setLeechDraft(null);
    setAssistLoading(null);
  }, []);

  const sessionQueue = useMemo(() => reviewQueue(cards), [cards]);
  const activeCard = sessionQueue[0] || null;
  const isActiveCardRequeued = activeCard?.state === 1 || activeCard?.state === 3;
  const cardId = activeCard?.id ?? null;
  useEffect(() => {
    activeCardIdRef.current = cardId;
    setFlipped(false);
    resetReviewAssist();
  }, [cardId, resetReviewAssist]);

  const handleRate = useCallback(
    async (rating: FsrsRatingKey) => {
      if (!activeCard || submittingRef.current) return;
      submittingRef.current = true;
      setSubmittingRating(true);
      onError?.(null);
      try {
        const res = await fetch(`/api/flashcards/${activeCard.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rating,
            hintUsed: Boolean(aiHint),
            recallScore: recallEval?.score,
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
      activeCard,
      aiHint,
      onError,
      onReload,
      onReviewCompleted,
      recallEval?.score,
      resetReviewAssist,
      setCards,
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
    lastUndo,
    onError,
    onReload,
    onReviewCompleted,
    resetReviewAssist,
    setCards,
  ]);

  const handleAiAssist = useCallback(
    async (action: "hint" | "grade_recall") => {
      if (!activeCard) return;
      const targetCardId = activeCard.id;
      const reqId = ++assistReqIdRef.current;
      const isCloze =
        activeCard.cardType === "cloze" || hasClozeSyntax(activeCard.front);
      setAssistLoading(action);
      onError?.(null);
      try {
        const res = await fetch("/api/flashcards/assist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            front: activeCard.front,
            back: activeCard.back,
            cardType: isCloze ? "cloze" : "qa",
            userAnswer: typedRecall,
            hintUsed: Boolean(aiHint),
            locale,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "AI assist failed");

        // Discard stale response if user rated/flipped/switched card mid-flight
        if (
          reqId !== assistReqIdRef.current ||
          activeCardIdRef.current !== targetCardId
        ) {
          return;
        }

        if (action === "hint") {
          setAiHint({ hint: data.hint || "", mnemonic: data.mnemonic || "" });
        } else {
          setRecallEval({
            score: data.score ?? 0,
            suggestedRating: data.suggestedRating || "good",
            feedback: data.feedback || "",
          });
          setFlipped(true);
        }
      } catch (err) {
        if (reqId !== assistReqIdRef.current) return;
        onError?.(err instanceof Error ? err.message : "AI assist failed");
      } finally {
        if (reqId === assistReqIdRef.current) {
          setAssistLoading(null);
        }
      }
    },
    [activeCard, aiHint, locale, onError, typedRecall]
  );

  const handleSuspendActive = useCallback(async () => {
    if (!activeCard || submittingRef.current) return;
    submittingRef.current = true;
    setSubmittingRating(true);
    onError?.(null);
    try {
      const res = await fetch(`/api/flashcards/${activeCard.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isSuspended: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Suspend failed");
      setCards((prev) =>
        prev.map((c) =>
          c.id === activeCard.id
            ? { ...c, isSuspended: true, isDue: false }
            : c
        )
      );
      setFlipped(false);
      resetReviewAssist();
      await onReload?.();
      onReviewCompleted?.();
    } catch (err) {
      onError?.(err instanceof Error ? err.message : "Suspend failed");
    } finally {
      submittingRef.current = false;
      setSubmittingRating(false);
    }
  }, [
    activeCard,
    onError,
    onReload,
    onReviewCompleted,
    resetReviewAssist,
    setCards,
  ]);

  const handleRewriteActiveLeech = useCallback(async () => {
    if (
      !activeCard ||
      assistLoading ||
      activeCard.cardType === "image_occlusion"
    ) {
      return;
    }
    const targetCardId = activeCard.id;
    const reqId = ++assistReqIdRef.current;
    const isCloze =
      activeCard.cardType === "cloze" || hasClozeSyntax(activeCard.front);
    setAssistLoading("rewrite_leech");
    onError?.(null);
    try {
      const res = await fetch("/api/flashcards/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "rewrite_leech",
          front: activeCard.front,
          back: activeCard.back,
          cardType: isCloze ? "cloze" : "qa",
          locale,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "AI rewrite failed");
      if (
        reqId !== assistReqIdRef.current ||
        activeCardIdRef.current !== targetCardId
      ) {
        return;
      }
      setLeechDraft({
        cardId: targetCardId,
        front: data.front || activeCard.front,
        back: data.back || activeCard.back,
        cardType: data.cardType === "cloze" ? "cloze" : "qa",
      });
    } catch (err) {
      if (reqId !== assistReqIdRef.current) return;
      onError?.(err instanceof Error ? err.message : "AI rewrite failed");
    } finally {
      if (reqId === assistReqIdRef.current) {
        setAssistLoading(null);
      }
    }
  }, [activeCard, assistLoading, locale, onError]);

  const handleApplyLeechDraft = useCallback(async () => {
    if (!leechDraft || submittingRef.current) return;
    submittingRef.current = true;
    setSubmittingRating(true);
    onError?.(null);
    try {
      const res = await fetch(`/api/flashcards/${leechDraft.cardId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          front: leechDraft.front,
          back: leechDraft.back,
          isLeech: false,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to apply rewrite");
      if (data.flashcard) {
        setCards((prev) =>
          prev.map((c) =>
            c.id === leechDraft.cardId ? { ...c, ...data.flashcard } : c
          )
        );
      }
      setLeechDraft(null);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : "Failed to apply rewrite");
    } finally {
      submittingRef.current = false;
      setSubmittingRating(false);
    }
  }, [leechDraft, onError, setCards]);

  // Keyboard shortcuts during active review (Space=Flip, 1-4=Rate, H=Hint, Z=Undo)
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || target?.isContentEditable) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.code === "Space" && activeCard && !flipped) {
        e.preventDefault();
        setFlipped(true);
      } else if (flipped && activeCard && !submittingRating) {
        if (e.key === "1") {
          e.preventDefault();
          void handleRate("again");
        } else if (e.key === "2") {
          e.preventDefault();
          void handleRate("hard");
        } else if (e.key === "3") {
          e.preventDefault();
          void handleRate("good");
        } else if (e.key === "4") {
          e.preventDefault();
          void handleRate("easy");
        }
      } else if (
        !flipped &&
        activeCard &&
        e.key.toLowerCase() === "h" &&
        assistLoading === null
      ) {
        e.preventDefault();
        void handleAiAssist("hint");
      }

      if (e.key.toLowerCase() === "z" && lastUndo && !submittingRating) {
        e.preventDefault();
        void handleUndo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    active,
    activeCard,
    assistLoading,
    flipped,
    handleAiAssist,
    handleRate,
    handleUndo,
    lastUndo,
    submittingRating,
  ]);

  return {
    sessionQueue,
    dueCount: sessionQueue.length,
    activeCard,
    isActiveCardRequeued,
    flipped,
    setFlipped,
    submittingRating,
    typedRecall,
    setTypedRecall,
    assistLoading,
    aiHint,
    recallEval,
    leechDraft,
    setLeechDraft,
    canUndo: Boolean(lastUndo),
    resetReviewAssist,
    handleRate,
    handleUndo,
    handleAiAssist,
    handleSuspendActive,
    handleRewriteActiveLeech,
    handleApplyLeechDraft,
  };
}
