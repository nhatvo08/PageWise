"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  EyeOff,
  Lightbulb,
  Loader2,
  RotateCcw,
  RotateCw,
  Sparkles,
} from "lucide-react";
import { QueueNotice } from "./QueueNotice";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import {
  formatClozeBack,
  formatClozeFront,
  hasClozeSyntax,
} from "@/lib/learning/cloze";
import type { FsrsRatingKey } from "@/lib/learning/fsrs";
import type { LeechRewriteDraft } from "../hooks/useFlashcardReview";
import type { FlashcardDailyStatsClient, FlashcardItem } from "../types";
import { ImageOcclusionView } from "./ImageOcclusionView";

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

  const swipeHint =
    swipeDx <= -SWIPE_THRESHOLD_PX
      ? {
          label: t("rateAgain"),
          color: "var(--danger)",
          bg: "var(--danger-soft)",
        }
      : swipeDx >= SWIPE_THRESHOLD_PX
        ? {
            label: t("rateGood"),
            color: "#15803d",
            bg: "rgba(21, 128, 61, 0.14)",
          }
        : null;

  return (
    <div
      className="min-h-[100dvh] flex flex-col"
      style={{ backgroundColor: "var(--bg-primary)" }}
    >
      {/* Compact Sticky Mobile Header */}
      <header
        className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b px-3 py-2.5"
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
          <span>{t("navFlashcards")}</span>
        </Link>

        <div className="flex items-center gap-1.5 text-[11px] font-mono">
          <span
            className="rounded-full px-2.5 py-0.5 font-semibold"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            {dueCount} {t("dueCount")}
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
          {card && (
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
              title={
                locale === "vi" ? "Tạm ẩn thẻ này" : "Suspend this card"
              }
            >
              <EyeOff className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {/* Main Centered Card Viewport */}
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-5">
        {!card ? (
          <div
            className="rounded-3xl border p-8 text-center space-y-4"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <CheckCircle2
              className="mx-auto h-12 w-12"
              style={{ color: "var(--accent)" }}
            />
            <QueueNotice dailyStats={dailyStats} nextReviewAt={nextReviewAt}
          onStudyMoreReview={onStudyMoreReview} onStudyMoreNew={onStudyMoreNew} />
            {dailyStats && (
              <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                {locale === "vi"
                  ? `Hôm nay: ${dailyStats.newStudiedToday}/${dailyStats.newLimit} thẻ mới · ${dailyStats.reviewsDoneToday}/${dailyStats.reviewLimit} thẻ ôn tập`
                  : `Today: ${dailyStats.newStudiedToday}/${dailyStats.newLimit} new · ${dailyStats.reviewsDoneToday}/${dailyStats.reviewLimit} reviewed`}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              {dailyStats && dailyStats.buriedCount > 0 && (
                <button
                  type="button"
                  onClick={onUnburyAll}
                  className="rounded-xl border px-4 py-2.5 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {locale === "vi"
                    ? `Mở ${dailyStats.buriedCount} thẻ sibling`
                    : `Unbury ${dailyStats.buriedCount} sibling(s)`}
                </button>
              )}
              <Link
                href="/flashcards"
                className="rounded-xl border px-4 py-2.5 text-xs font-medium"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {locale === "vi" ? "Về danh sách thẻ" : "Back to Deck"}
              </Link>
            </div>
          </div>
        ) : (
          <div
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onClick={() => {
              if (!flipped) onFlip();
            }}
            className="relative rounded-3xl border p-5 sm:p-6 shadow-sm space-y-4 transition-transform select-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: swipeHint ? swipeHint.color : "var(--border-strong)",
              transform: swipeDx ? `translateX(${swipeDx * 0.45}px)` : undefined,
              cursor: flipped ? "default" : "pointer",
            }}
          >
            {swipeHint && (
              <div
                className="absolute top-3 right-3 rounded-full px-3 py-1 text-xs font-bold"
                style={{
                  backgroundColor: swipeHint.bg,
                  color: swipeHint.color,
                }}
              >
                {swipeHint.label}
              </div>
            )}

            {/* Metadata Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <Link
                href={`/reader/${card.documentId}?unit=${card.unitIndex}`}
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 font-medium truncate max-w-[75%] hover:underline"
                style={{ color: "var(--accent)" }}
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {card.documentTitle} · {card.unitLabel}
                </span>
              </Link>

              <div className="flex items-center gap-1">
                {isRequeued && (
                  <span
                    className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                    style={{
                      backgroundColor: "var(--danger-soft)",
                      color: "var(--danger)",
                    }}
                  >
                    {locale === "vi" ? "Ôn lại" : "Again"}
                  </span>
                )}
                {card.isLeech && card.cardType !== "image_occlusion" && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRewriteLeech();
                    }}
                    disabled={assistLoading !== null}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold cursor-pointer"
                    style={{
                      backgroundColor: "rgba(217, 119, 6, 0.16)",
                      color: "#b45309",
                    }}
                  >
                    {assistLoading === "rewrite_leech" ? (
                      <Loader2 className="h-2.5 w-2.5 animate-spin" />
                    ) : (
                      <AlertTriangle className="h-2.5 w-2.5" />
                    )}
                    <span>
                      LEECH · {locale === "vi" ? "AI sửa" : "AI Fix"}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {leechDraft && leechDraft.cardId === card.id && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="rounded-2xl border p-3 text-xs space-y-2"
                style={{
                  backgroundColor: "rgba(217, 119, 6, 0.08)",
                  borderColor: "rgba(217, 119, 6, 0.45)",
                }}
              >
                <div className="flex items-center justify-between gap-2 font-semibold" style={{ color: "#b45309" }}>
                  <span className="inline-flex items-center gap-1">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{locale === "vi" ? "Bản viết lại dễ nhớ hơn" : "Easier AI Rewrite"}</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onApplyLeechDraft}
                      className="rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-foreground)",
                      }}
                    >
                      {locale === "vi" ? "Áp dụng" : "Apply"}
                    </button>
                    <button
                      type="button"
                      onClick={onDismissLeechDraft}
                      className="rounded-lg border px-2 py-1 text-[11px] cursor-pointer"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      ✕
                    </button>
                  </div>
                </div>
                <NoteMarkdown content={leechDraft.front} compact />
                <div style={{ color: "var(--text-secondary)" }}>
                  <NoteMarkdown content={leechDraft.back} compact />
                </div>
              </div>
            )}

            {/* Front Content */}
            <div className="min-h-[140px] flex flex-col justify-center gap-3 py-2 text-base font-semibold leading-relaxed select-text">
              {card.cardType === "image_occlusion" && card.occlusionData && (
                <ImageOcclusionView
                  data={card.occlusionData}
                  flipped={flipped}
                />
              )}
              <NoteMarkdown
                content={
                  card.cardType === "cloze" || hasClozeSyntax(card.front)
                    ? flipped
                      ? formatClozeBack(card.front)
                      : formatClozeFront(card.front)
                    : card.front
                }
              />
            </div>

            {aiHint && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="rounded-2xl border p-3 text-xs space-y-1"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div
                  className="font-semibold flex items-center gap-1"
                  style={{ color: "var(--accent)" }}
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  <span>{locale === "vi" ? "Gợi ý AI" : "AI Hint"}</span>
                </div>
                <NoteMarkdown content={aiHint.hint} compact />
                {aiHint.mnemonic && (
                  <p className="italic opacity-80">💡 {aiHint.mnemonic}</p>
                )}
              </div>
            )}

            {/* Back Content */}
            {flipped ? (
              <div
                className="border-t pt-4 text-sm leading-relaxed select-text"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <NoteMarkdown content={card.back} />
                <p
                  className="mt-4 text-center text-[10px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  {locale === "vi"
                    ? "Mẹo: Vuốt trái = Quên · Vuốt phải = Tốt · Hoặc bấm nút bên dưới"
                    : "Tip: Swipe left = Again · Swipe right = Good · Or tap below"}
                </p>
              </div>
            ) : (
              <p
                className="text-center text-[11px] pt-2"
                style={{ color: "var(--text-muted)" }}
              >
                {locale === "vi"
                  ? "Chạm vào thẻ để lật đáp án"
                  : "Tap anywhere on the card to reveal answer"}
              </p>
            )}
          </div>
        )}
      </main>

      {/* Thumb-Friendly Sticky Bottom Action Bar */}
      {card && (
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
                {(
                  [
                    {
                      key: "again" as const,
                      label: t("rateAgain"),
                      color: "var(--danger)",
                      bg: "var(--danger-soft)",
                    },
                    {
                      key: "hard" as const,
                      label: t("rateHard"),
                      color: "#b45309",
                      bg: "rgba(217, 119, 6, 0.14)",
                    },
                    {
                      key: "good" as const,
                      label: t("rateGood"),
                      color: "#15803d",
                      bg: "rgba(21, 128, 61, 0.14)",
                    },
                    {
                      key: "easy" as const,
                      label: t("rateEasy"),
                      color: "var(--accent)",
                      bg: "var(--accent-soft)",
                    },
                  ] as const
                ).map((btn) => (
                  <button
                    key={btn.key}
                    type="button"
                    disabled={submittingRating}
                    onClick={() => onRate(btn.key)}
                    className="flex flex-col items-center justify-center rounded-2xl py-3 px-1 text-center cursor-pointer active:scale-95 transition-transform disabled:opacity-50"
                    style={{
                      backgroundColor: btn.bg,
                      color: btn.color,
                    }}
                  >
                    <span className="text-xs font-bold">{btn.label}</span>
                    <span className="mt-0.5 text-[10px] font-mono opacity-85">
                      {card.nextIntervals[btn.key]}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </footer>
      )}
    </div>
  );
}
