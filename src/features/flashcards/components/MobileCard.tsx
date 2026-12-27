"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, BookOpen, CheckCircle2, Lightbulb, Loader2, Sparkles } from "lucide-react";
import { QueueNotice } from "./QueueNotice";
import dynamic from "next/dynamic";
import { formatClozeBack, formatClozeFront, hasClozeSyntax } from "@/lib/learning/cloze";
import type { LeechRewriteDraft } from "../hooks/useFlashcardReview";
import type { FlashcardDailyStatsClient, FlashcardItem } from "../types";

const NoteMarkdown = dynamic(() =>
  import("@/components/studio/NoteMarkdown").then((m) => m.NoteMarkdown)
);
const ImageOcclusionView = dynamic(() =>
  import("./ImageOcclusionView").then((m) => m.ImageOcclusionView)
);

interface MobileCardProps {
  card: FlashcardItem | null;
  dailyStats: FlashcardDailyStatsClient | null;
  nextReviewAt: number | undefined;
  onStudyMoreReview: (() => void) | undefined;
  onStudyMoreNew: () => void;
  locale: "vi" | "en";
  onUnburyAll: () => void;
  handleTouchStart: (e: React.TouchEvent<HTMLDivElement>) => void;
  handleTouchMove: (e: React.TouchEvent<HTMLDivElement>) => void;
  handleTouchEnd: () => void;
  flipped: boolean;
  onFlip: () => void;
  swipeHint: { label: string; color: string; bg: string } | null;
  swipeDx: number;
  isRequeued: boolean;
  onRewriteLeech: () => void;
  assistLoading: "hint" | "grade_recall" | "rewrite_leech" | null;
  leechDraft: LeechRewriteDraft | null;
  onApplyLeechDraft: () => void;
  onDismissLeechDraft: () => void;
  aiHint: { hint: string; mnemonic: string } | null;
}

function MobileCardEmptyState({
  dailyStats,
  nextReviewAt,
  locale,
  onStudyMoreReview,
  onStudyMoreNew,
  onUnburyAll,
}: {
  dailyStats: FlashcardDailyStatsClient | null;
  nextReviewAt: number | undefined;
  locale: "vi" | "en";
  onStudyMoreReview: (() => void) | undefined;
  onStudyMoreNew: () => void;
  onUnburyAll: () => void;
}) {
  return (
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
      <QueueNotice
        dailyStats={dailyStats}
        nextReviewAt={nextReviewAt}
        onStudyMoreReview={onStudyMoreReview}
        onStudyMoreNew={onStudyMoreNew}
      />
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
  );
}

function MobileCardMetadata({
  card,
  isRequeued,
  assistLoading,
  locale,
  onRewriteLeech,
}: {
  card: FlashcardItem;
  isRequeued: boolean;
  assistLoading: "hint" | "grade_recall" | "rewrite_leech" | null;
  locale: "vi" | "en";
  onRewriteLeech: () => void;
}) {
  return (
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
            <span>LEECH · {locale === "vi" ? "AI sửa" : "AI Fix"}</span>
          </button>
        )}
      </div>
    </div>
  );
}

function MobileLeechDraftBanner({
  leechDraft,
  locale,
  onApplyLeechDraft,
  onDismissLeechDraft,
}: {
  leechDraft: LeechRewriteDraft;
  locale: "vi" | "en";
  onApplyLeechDraft: () => void;
  onDismissLeechDraft: () => void;
}) {
  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="rounded-2xl border p-3 text-xs space-y-2"
      style={{
        backgroundColor: "rgba(217, 119, 6, 0.08)",
        borderColor: "rgba(217, 119, 6, 0.45)",
      }}
    >
      <div
        className="flex items-center justify-between gap-2 font-semibold"
        style={{ color: "#b45309" }}
      >
        <span className="inline-flex items-center gap-1">
          <Sparkles className="h-3.5 w-3.5" />
          <span>
            {locale === "vi" ? "Bản viết lại dễ nhớ hơn" : "Easier AI Rewrite"}
          </span>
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
  );
}

function MobileAiHintBox({
  aiHint,
  locale,
}: {
  aiHint: { hint: string; mnemonic: string };
  locale: "vi" | "en";
}) {
  return (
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
  );
}

export function MobileCard({
  card,
  dailyStats,
  nextReviewAt,
  onStudyMoreReview,
  onStudyMoreNew,
  locale,
  onUnburyAll,
  handleTouchStart,
  handleTouchMove,
  handleTouchEnd,
  flipped,
  onFlip,
  swipeHint,
  swipeDx,
  isRequeued,
  onRewriteLeech,
  assistLoading,
  leechDraft,
  onApplyLeechDraft,
  onDismissLeechDraft,
  aiHint,
}: MobileCardProps) {
  const isCloze = card ? card.cardType === "cloze" || hasClozeSyntax(card.front) : false;
  const frontContent = card
    ? isCloze
      ? flipped
        ? formatClozeBack(card.front)
        : formatClozeFront(card.front)
      : card.front
    : "";

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-5">
      {!card ? (
        <MobileCardEmptyState
          dailyStats={dailyStats}
          nextReviewAt={nextReviewAt}
          locale={locale}
          onStudyMoreReview={onStudyMoreReview}
          onStudyMoreNew={onStudyMoreNew}
          onUnburyAll={onUnburyAll}
        />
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

          <MobileCardMetadata
            card={card}
            isRequeued={isRequeued}
            assistLoading={assistLoading}
            locale={locale}
            onRewriteLeech={onRewriteLeech}
          />

          {leechDraft && leechDraft.cardId === card.id && (
            <MobileLeechDraftBanner
              leechDraft={leechDraft}
              locale={locale}
              onApplyLeechDraft={onApplyLeechDraft}
              onDismissLeechDraft={onDismissLeechDraft}
            />
          )}

          <div className="min-h-[140px] flex flex-col justify-center gap-3 py-2 text-base font-semibold leading-relaxed select-text">
            {card.cardType === "image_occlusion" && card.occlusionData && (
              <ImageOcclusionView data={card.occlusionData} flipped={flipped} />
            )}
            <NoteMarkdown content={frontContent} />
          </div>

          {aiHint && <MobileAiHintBox aiHint={aiHint} locale={locale} />}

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
  );
}
