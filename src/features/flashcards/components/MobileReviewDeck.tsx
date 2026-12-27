"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, EyeOff, Lightbulb, Loader2, RotateCcw, RotateCw } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { FsrsRatingKey } from "@/lib/learning/fsrs";
import type { LeechRewriteDraft } from "../hooks/useFlashcardReview";
import type { FlashcardDailyStatsClient, FlashcardItem } from "../types";
import { MobileCard } from "./MobileCard";

const SWIPE_THRESHOLD_PX = 84;

export interface MobileReviewDeckProps {
  dueCount: number;
  card: FlashcardItem | null;
  dailyStats: FlashcardDailyStatsClient | null;
  isRequeued: boolean;
  flipped: boolean;
  submittingRating: boolean;
  assistLoading: "hint" | "grade_recall" | "rewrite_leech" | null;
  aiHint: { hint: string; mnemonic: string } | null;
  leechDraft: LeechRewriteDraft | null;
  canUndo: boolean;
  onFlip: () => void;
  onRate: (rating: FsrsRatingKey) => void;
  onUndo: () => void;
  onRequestHint: () => void;
  onSuspendCard: () => void;
  onRewriteLeech: () => void;
  onApplyLeechDraft: () => void;
  onDismissLeechDraft: () => void;
  onStudyMoreReview?: () => void;
  nextReviewAt?: number;
  onStudyMoreNew: () => void;
  onUnburyAll: () => void;
}

const MOBILE_RATING_CONFIG = [
  {
    key: "again" as const,
    labelKey: "rateAgain" as const,
    color: "var(--danger)",
    bg: "var(--danger-soft)",
  },
  {
    key: "hard" as const,
    labelKey: "rateHard" as const,
    color: "#b45309",
    bg: "rgba(217, 119, 6, 0.14)",
  },
  {
    key: "good" as const,
    labelKey: "rateGood" as const,
    color: "#15803d",
    bg: "rgba(21, 128, 61, 0.14)",
  },
  {
    key: "easy" as const,
    labelKey: "rateEasy" as const,
    color: "var(--accent)",
    bg: "var(--accent-soft)",
  },
] as const;

function computeSwipeHint(
  swipeDx: number,
  rateAgainLabel: string,
  rateGoodLabel: string
) {
  if (swipeDx <= -SWIPE_THRESHOLD_PX) {
    return {
      label: rateAgainLabel,
      color: "var(--danger)",
      bg: "var(--danger-soft)",
    };
  }
  if (swipeDx >= SWIPE_THRESHOLD_PX) {
    return {
      label: rateGoodLabel,
      color: "#15803d",
      bg: "rgba(21, 128, 61, 0.14)",
    };
  }
  return null;
}

function MobileReviewHeader({
  navFlashcardsLabel,
  dueCount,
  dueCountLabel,
  dailyStats,
  canUndo,
  hasCard,
  submittingRating,
  locale,
  onUndo,
  onSuspendCard,
}: {
  navFlashcardsLabel: string;
  dueCount: number;
  dueCountLabel: string;
  dailyStats: FlashcardDailyStatsClient | null;
  canUndo: boolean;
  hasCard: boolean;
  submittingRating: boolean;
  locale: "vi" | "en";
  onUndo: () => void;
  onSuspendCard: () => void;
}) {
  return (
    <header
      className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b px-3 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top))]"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <Link
        href="/flashcards"
        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium"
        style={{ color: "var(--text-secondary)" }}
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{navFlashcardsLabel}</span>
      </Link>

      <div className="flex items-center gap-1.5 text-[11px] font-mono">
        <span
          className="rounded-full px-2.5 py-0.5 font-semibold"
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent)",
          }}
        >
          {dueCount} {dueCountLabel}
        </span>
        {dailyStats && (
          <span
            className="hidden sm:inline rounded-full px-2 py-0.5"
            style={{
              backgroundColor: "var(--bg-secondary)",
              color: "var(--text-muted)",
            }}
          >
            {dailyStats.newStudiedToday}/{dailyStats.newLimit}N ·{" "}
            {dailyStats.reviewsDoneToday}/{dailyStats.reviewLimit}R
          </span>
        )}
      </div>

      <div className="flex items-center gap-1">
        {canUndo && (
          <button
            type="button"
            disabled={submittingRating}
            onClick={onUndo}
            className="rounded-lg border p-1.5 cursor-pointer disabled:opacity-40"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
            title={locale === "vi" ? "Hoàn tác (Z)" : "Undo (Z)"}
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        )}
        {hasCard && (
          <button
            type="button"
            disabled={submittingRating}
            onClick={onSuspendCard}
            className="rounded-lg border p-1.5 cursor-pointer disabled:opacity-40"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
            title={locale === "vi" ? "Tạm ẩn thẻ này" : "Suspend this card"}
          >
            <EyeOff className="h-4 w-4" />
          </button>
        )}
      </div>
    </header>
  );
}

function MobileReviewFooter({
  card,
  flipped,
  submittingRating,
  assistLoading,
  locale,
  t,
  onRequestHint,
  onFlip,
  onRate,
}: {
  card: FlashcardItem;
  flipped: boolean;
  submittingRating: boolean;
  assistLoading: "hint" | "grade_recall" | "rewrite_leech" | null;
  locale: "vi" | "en";
  t: (k: "showAnswer" | "rateAgain" | "rateHard" | "rateGood" | "rateEasy") => string;
  onRequestHint: () => void;
  onFlip: () => void;
  onRate: (rating: FsrsRatingKey) => void;
}) {
  return (
    <footer
      className="sticky bottom-0 z-20 border-t px-3 pt-3 pb-[max(0.85rem,env(safe-area-inset-bottom))]"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="mx-auto max-w-xl">
        {!flipped ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={assistLoading !== null}
              onClick={onRequestHint}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl border px-4 py-3.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              {assistLoading === "hint" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Lightbulb className="h-4 w-4" style={{ color: "var(--accent)" }} />
              )}
              <span>{locale === "vi" ? "Gợi ý" : "Hint"}</span>
            </button>
            <button
              type="button"
              data-testid="flip-card"
              onClick={onFlip}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              <RotateCw className="h-4 w-4" />
              <span>{t("showAnswer")}</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-2">
            {MOBILE_RATING_CONFIG.map((btn) => (
              <button
                key={btn.key}
                type="button"
                disabled={submittingRating}
                data-rating={btn.key}
                onClick={() => onRate(btn.key)}
                className="touch-manipulation min-h-12 flex flex-col items-center justify-center rounded-2xl py-3 px-1 text-center cursor-pointer active:scale-95 transition-transform disabled:opacity-50"
                style={{
                  backgroundColor: btn.bg,
                  color: btn.color,
                }}
              >
                <span className="text-xs font-bold">{t(btn.labelKey)}</span>
                <span className="mt-0.5 text-[10px] font-mono opacity-85">
                  {card.nextIntervals[btn.key]}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </footer>
  );
}

export function MobileReviewDeck({
  dueCount,
  card,
  dailyStats,
  isRequeued,
  flipped,
  submittingRating,
  assistLoading,
  aiHint,
  leechDraft,
  canUndo,
  onFlip,
  onRate,
  onUndo,
  onRequestHint,
  onSuspendCard,
  onRewriteLeech,
  onApplyLeechDraft,
  onDismissLeechDraft,
  nextReviewAt,
  onStudyMoreReview,
  onStudyMoreNew,
  onUnburyAll,
}: MobileReviewDeckProps) {
  const { t, locale } = useApp();
  const [swipeDx, setSwipeDx] = useState(0);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!flipped || submittingRating || e.touches.length !== 1) return;
    pointerStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!flipped || !pointerStartRef.current || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - pointerStartRef.current.x;
    const dy = e.touches[0].clientY - pointerStartRef.current.y;
    if (Math.abs(dx) > Math.abs(dy) * 1.2 && Math.abs(dx) > 12) {
      setSwipeDx(Math.max(-140, Math.min(140, dx)));
    }
  };

  const handleTouchEnd = () => {
    if (!pointerStartRef.current) return;
    pointerStartRef.current = null;
    if (flipped && !submittingRating) {
      if (swipeDx <= -SWIPE_THRESHOLD_PX) {
        setSwipeDx(0);
        onRate("again");
        return;
      }
      if (swipeDx >= SWIPE_THRESHOLD_PX) {
        setSwipeDx(0);
        onRate("good");
        return;
      }
    }
    setSwipeDx(0);
  };

  const swipeHint = computeSwipeHint(swipeDx, t("rateAgain"), t("rateGood"));

  return (
    <div
      className="min-h-[100dvh] min-w-0 flex flex-col pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]"
      style={{ backgroundColor: "var(--bg-primary)" }}
    >
      <MobileReviewHeader
        navFlashcardsLabel={t("navFlashcards")}
        dueCount={dueCount}
        dueCountLabel={t("dueCount")}
        dailyStats={dailyStats}
        canUndo={canUndo}
        hasCard={Boolean(card)}
        submittingRating={submittingRating}
        locale={locale}
        onUndo={onUndo}
        onSuspendCard={onSuspendCard}
      />

      <MobileCard
        card={card}
        dailyStats={dailyStats}
        nextReviewAt={nextReviewAt}
        onStudyMoreReview={onStudyMoreReview}
        onStudyMoreNew={onStudyMoreNew}
        locale={locale}
        onUnburyAll={onUnburyAll}
        handleTouchStart={handleTouchStart}
        handleTouchMove={handleTouchMove}
        handleTouchEnd={handleTouchEnd}
        flipped={flipped}
        onFlip={onFlip}
        swipeHint={swipeHint}
        swipeDx={swipeDx}
        isRequeued={isRequeued}
        onRewriteLeech={onRewriteLeech}
        assistLoading={assistLoading}
        leechDraft={leechDraft}
        onApplyLeechDraft={onApplyLeechDraft}
        onDismissLeechDraft={onDismissLeechDraft}
        aiHint={aiHint}
      />

      {card && (
        <MobileReviewFooter
          card={card}
          flipped={flipped}
          submittingRating={submittingRating}
          assistLoading={assistLoading}
          locale={locale}
          t={t}
          onRequestHint={onRequestHint}
          onFlip={onFlip}
          onRate={onRate}
        />
      )}
    </div>
  );
}
