"use client";

import { useEffect } from "react";
import { hasClozeSyntax } from "@/lib/learning/cloze";
import type { FsrsRatingKey } from "@/lib/learning/fsrs";
import type { FlashcardItem } from "../types";

export interface LeechRewriteDraft {
  cardId: string;
  front: string;
  back: string;
  cardType: "qa" | "cloze";
}

interface AssistRequestParams {
  action: "hint" | "grade_recall";
  activeCard: FlashcardItem;
  typedRecall: string;
  aiHint: { hint: string; mnemonic: string } | null;
  locale: "vi" | "en";
  assistReqIdRef: React.MutableRefObject<number>;
  activeCardIdRef: React.MutableRefObject<string | null>;
  setAssistLoading: React.Dispatch<
    React.SetStateAction<"hint" | "grade_recall" | "rewrite_leech" | null>
  >;
  setAiHint: React.Dispatch<
    React.SetStateAction<{ hint: string; mnemonic: string } | null>
  >;
  setRecallEval: React.Dispatch<
    React.SetStateAction<{
      score: number;
      suggestedRating: FsrsRatingKey;
      feedback: string;
    } | null>
  >;
  setFlipped: React.Dispatch<React.SetStateAction<boolean>>;
  onError?: (msg: string | null) => void;
}

export async function executeReviewAssist({
  action,
  activeCard,
  typedRecall,
  aiHint,
  locale,
  assistReqIdRef,
  activeCardIdRef,
  setAssistLoading,
  setAiHint,
  setRecallEval,
  setFlipped,
  onError,
}: AssistRequestParams) {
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
}

interface SuspendParams {
  activeCard: FlashcardItem;
  submittingRef: React.MutableRefObject<boolean>;
  setSubmittingRating: React.Dispatch<React.SetStateAction<boolean>>;
  setCards: React.Dispatch<React.SetStateAction<FlashcardItem[]>>;
  setFlipped: React.Dispatch<React.SetStateAction<boolean>>;
  resetReviewAssist: () => void;
  onReload?: () => Promise<void>;
  onReviewCompleted?: () => void;
  onError?: (msg: string | null) => void;
}

export async function executeSuspendFlashcard({
  activeCard,
  submittingRef,
  setSubmittingRating,
  setCards,
  setFlipped,
  resetReviewAssist,
  onReload,
  onReviewCompleted,
  onError,
}: SuspendParams) {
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
}

interface RewriteLeechParams {
  activeCard: FlashcardItem;
  locale: "vi" | "en";
  assistReqIdRef: React.MutableRefObject<number>;
  activeCardIdRef: React.MutableRefObject<string | null>;
  setAssistLoading: React.Dispatch<
    React.SetStateAction<"hint" | "grade_recall" | "rewrite_leech" | null>
  >;
  setLeechDraft: React.Dispatch<React.SetStateAction<LeechRewriteDraft | null>>;
  onError?: (msg: string | null) => void;
}

export async function executeRewriteLeech({
  activeCard,
  locale,
  assistReqIdRef,
  activeCardIdRef,
  setAssistLoading,
  setLeechDraft,
  onError,
}: RewriteLeechParams) {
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
}

interface ApplyLeechDraftParams {
  leechDraft: LeechRewriteDraft;
  submittingRef: React.MutableRefObject<boolean>;
  setSubmittingRating: React.Dispatch<React.SetStateAction<boolean>>;
  setCards: React.Dispatch<React.SetStateAction<FlashcardItem[]>>;
  setLeechDraft: React.Dispatch<React.SetStateAction<LeechRewriteDraft | null>>;
  onError?: (msg: string | null) => void;
}

export async function executeApplyLeechDraft({
  leechDraft,
  submittingRef,
  setSubmittingRating,
  setCards,
  setLeechDraft,
  onError,
}: ApplyLeechDraftParams) {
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
}

const RATING_KEY_MAP: Record<string, FsrsRatingKey> = {
  "1": "again",
  "2": "hard",
  "3": "good",
  "4": "easy",
};

interface KeyboardShortcutsParams {
  active: boolean;
  activeCard: FlashcardItem | null;
  flipped: boolean;
  submittingRating: boolean;
  assistLoading: "hint" | "grade_recall" | "rewrite_leech" | null;
  canUndo: boolean;
  setFlipped: React.Dispatch<React.SetStateAction<boolean>>;
  handleRate: (rating: FsrsRatingKey) => Promise<void>;
  handleAiAssist: (action: "hint" | "grade_recall") => Promise<void>;
  handleUndo: () => Promise<void>;
}

export function useReviewKeyboardShortcuts({
  active,
  activeCard,
  flipped,
  submittingRating,
  assistLoading,
  canUndo,
  setFlipped,
  handleRate,
  handleAiAssist,
  handleUndo,
}: KeyboardShortcutsParams) {
  // Keyboard shortcuts during active review (Space=Flip, 1-4=Rate, H=Hint, Z=Undo)
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        target?.isContentEditable
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.code === "Space" && activeCard && !flipped) {
        e.preventDefault();
        setFlipped(true);
      } else if (flipped && activeCard && !submittingRating) {
        const rating = RATING_KEY_MAP[e.key];
        if (rating) {
          e.preventDefault();
          void handleRate(rating);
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

      if (e.key.toLowerCase() === "z" && canUndo && !submittingRating) {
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
    canUndo,
    flipped,
    handleAiAssist,
    handleRate,
    handleUndo,
    setFlipped,
    submittingRating,
  ]);
}
