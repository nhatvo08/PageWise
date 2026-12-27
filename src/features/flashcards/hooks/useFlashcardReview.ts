import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FsrsRatingKey, StoredFlashcardFsrs } from "@/lib/learning/fsrs";
import {
  shouldPromptReviewConfidence,
  type ConfidenceLevel,
} from "@/lib/learning/calibration";
import type { FlashcardItem } from "../types";
import { reviewQueue } from "../queue";
import { useReviewRating } from "./useReviewRating";
import {
  executeApplyLeechDraft,
  executeReviewAssist,
  executeRewriteLeech,
  executeSuspendFlashcard,
  useReviewKeyboardShortcuts,
  type LeechRewriteDraft,
} from "./useFlashcardReviewHelpers";

export type { LeechRewriteDraft };

export interface UndoEntry {
  cardId: string;
  reviewId: string | null;
  previousState: StoredFlashcardFsrs;
  previousIsLeech: boolean;
  buriedSiblingIds: string[];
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
  const [confidenceLevel, setConfidenceLevel] = useState<ConfidenceLevel | null>(null);
  const cardShownAtRef = useRef<number>(Date.now());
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
    setConfidenceLevel(null);
    cardShownAtRef.current = Date.now();
  }, []);

  const sessionQueue = useMemo(() => reviewQueue(cards), [cards]);
  const activeCard = sessionQueue[0] || null;
  const shouldPromptConfidence = activeCard
    ? shouldPromptReviewConfidence({
        cardId: activeCard.id,
        state: activeCard.state,
        scheduledDays: activeCard.scheduledDays ?? 0,
        lapses: activeCard.lapses,
        reps: activeCard.reps,
      })
    : false;
  const isActiveCardRequeued = activeCard?.state === 1 || activeCard?.state === 3;
  const cardId = activeCard?.id ?? null;
  useEffect(() => {
    activeCardIdRef.current = cardId;
    setFlipped(false);
    resetReviewAssist();
  }, [cardId, resetReviewAssist]);

  const { handleRate, handleUndo } = useReviewRating({
    activeCard, submittingRef, setSubmittingRating, onError, aiHint, recallEval, setLastUndo,
    setFlipped, resetReviewAssist, setCards, onReload, onReviewCompleted, lastUndo,
    confidenceLevel, cardShownAtRef,
  });

  const handleAiAssist = useCallback(
    async (action: "hint" | "grade_recall") => {
      if (!activeCard) return;
      await executeReviewAssist({
        action, activeCard, typedRecall, aiHint, locale, assistReqIdRef,
        activeCardIdRef, setAssistLoading, setAiHint, setRecallEval, setFlipped, onError,
      });
    },
    [activeCard, aiHint, locale, onError, typedRecall]
  );

  const handleSuspendActive = useCallback(async () => {
    if (!activeCard || submittingRef.current) return;
    await executeSuspendFlashcard({
      activeCard, submittingRef, setSubmittingRating, setCards, setFlipped,
      resetReviewAssist, onReload, onReviewCompleted, onError,
    });
  }, [activeCard, onError, onReload, onReviewCompleted, resetReviewAssist, setCards]);

  const handleRewriteActiveLeech = useCallback(async () => {
    if (!activeCard || assistLoading || activeCard.cardType === "image_occlusion") {
      return;
    }
    await executeRewriteLeech({
      activeCard, locale, assistReqIdRef, activeCardIdRef, setAssistLoading,
      setLeechDraft, onError,
    });
  }, [activeCard, assistLoading, locale, onError]);

  const handleApplyLeechDraft = useCallback(async () => {
    if (!leechDraft || submittingRef.current) return;
    await executeApplyLeechDraft({
      leechDraft, submittingRef, setSubmittingRating, setCards, setLeechDraft, onError,
    });
  }, [leechDraft, onError, setCards]);

  useReviewKeyboardShortcuts({
    active, activeCard, flipped, submittingRating, assistLoading,
    canUndo: Boolean(lastUndo), setFlipped, handleRate, handleAiAssist, handleUndo,
  });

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
    confidenceLevel,
    setConfidenceLevel,
    shouldPromptConfidence,
    resetReviewAssist,
    handleRate,
    handleUndo,
    handleAiAssist,
    handleSuspendActive,
    handleRewriteActiveLeech,
    handleApplyLeechDraft,
  };
}
