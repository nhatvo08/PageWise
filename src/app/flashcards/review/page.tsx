"use client";

import { useCallback, useState } from "react";
import { Loader2 } from "lucide-react";
import { useStudyTime } from "@/shared/useStudyTime";
import { useApp } from "@/components/providers/AppProvider";
import {
  MobileReviewDeck,
  useFlashcardReview,
  useCardQueue,
} from "@/features/flashcards";

export default function MobileFlashcardReviewPage() {
  const { locale } = useApp();
  const { cards, setCards, loading, loadCards, dailyStats, loadError,
    moreNew, moreReview, nextReviewAt } = useCardQueue(typeof window==="undefined"?undefined:new URLSearchParams(window.location.search).get("documentId")||undefined);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleUnburyAll = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "unbury-all" }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(
          d.error ||
            (locale === "vi"
              ? "Không thể mở lại các thẻ tạm ẩn."
              : "Failed to unbury cards.")
        );
      }
      await loadCards();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : locale === "vi"
            ? "Không thể mở lại các thẻ tạm ẩn."
            : "Failed to unbury cards."
      );
    }
  }, [loadCards, locale]);

  const review = useFlashcardReview({
    cards,
    setCards,
    active: !loading,
    locale,
    onReload: loadCards,
    onError: setErrorMsg,
  });

  useStudyTime(review.activeCard?.documentId);

  if (loading) {
    return (
      <div
        className="min-h-[100dvh] flex items-center justify-center"
        style={{ backgroundColor: "var(--bg-primary)" }}
      >
        <Loader2
          className="h-7 w-7 animate-spin"
          style={{ color: "var(--accent)" }}
        />
      </div>
    );
  }

  return (
    <>
      {(loadError || errorMsg) && (
        <div
          className="px-4 py-2 text-center text-xs font-medium"
          style={{
            backgroundColor: "var(--danger-soft)",
            color: "var(--danger)",
          }}
        >
          {loadError || errorMsg}
        </div>
      )}
      <MobileReviewDeck
        dueCount={review.dueCount}
        card={review.activeCard}
        dailyStats={dailyStats}
        isRequeued={review.isActiveCardRequeued}
        flipped={review.flipped}
        submittingRating={review.submittingRating}
        assistLoading={review.assistLoading}
        aiHint={review.aiHint}
        leechDraft={review.leechDraft}
        canUndo={review.canUndo}
        onFlip={() => review.setFlipped(true)}
        onRate={(rating) => void review.handleRate(rating)}
        onUndo={() => void review.handleUndo()}
        onRequestHint={() => void review.handleAiAssist("hint")}
        onSuspendCard={() => void review.handleSuspendActive()}
        onRewriteLeech={() => void review.handleRewriteActiveLeech()}
        onApplyLeechDraft={() => void review.handleApplyLeechDraft()}
        onDismissLeechDraft={() => review.setLeechDraft(null)}
        onStudyMoreNew={moreNew}
            onStudyMoreReview={moreReview}
            nextReviewAt={nextReviewAt}
        onUnburyAll={() => void handleUnburyAll()}
      />
    </>
  );
}
