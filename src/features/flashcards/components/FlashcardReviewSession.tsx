"use client";

import { Brain, CheckCircle2, Lightbulb, RotateCcw, Sparkles } from "lucide-react";
import { QueueNotice } from "./QueueNotice";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import { formatClozeBack, formatClozeFront, hasClozeSyntax } from "@/lib/learning/cloze";
import type { FsrsRatingKey } from "@/lib/learning/fsrs";
import type { LeechRewriteDraft } from "../hooks/useFlashcardReview";
import type { FlashcardDailyStatsClient, FlashcardItem } from "../types";
import { ImageOcclusionView } from "./ImageOcclusionView";
import { ReviewHeader } from "./ReviewHeader";
import { RatingActions } from "./RatingActions";

export interface FlashcardReviewSessionProps {
  dueCount: number;
  card: FlashcardItem | null;
  dailyStats?: FlashcardDailyStatsClient | null;
  isRequeued?: boolean;
  flipped: boolean;
  submittingRating: boolean;
  typedRecall: string;
  assistLoading: "hint" | "grade_recall" | "rewrite_leech" | null;
  aiHint: { hint: string; mnemonic: string } | null;
  recallEval: {
    score: number;
    suggestedRating: FsrsRatingKey;
    feedback: string;
  } | null;
  leechDraft?: LeechRewriteDraft | null;
  canUndo?: boolean;
  showDocumentLink?: boolean;
  onTypedRecallChange: (v: string) => void;
  onFlip: () => void;
  onRate: (rating: FsrsRatingKey) => void;
  onUndo?: () => void;
  onAiAssist: (action: "hint" | "grade_recall") => void;
  onSuspendCard?: () => void;
  onRewriteLeech?: () => void;
  onApplyLeechDraft?: () => void;
  onDismissLeechDraft?: () => void;
  onStudyMoreReview?: () => void;
  nextReviewAt?: number;
  onStudyMoreNew?: () => void;
  onUnburyAll?: () => void;
  onNavigate?: (unitIndex: number) => void;
  onAskTutor?: (prompt: string, unitIndex: number) => void;
  onExitReview?: () => void;
}

export function FlashcardReviewSession({
  dueCount,
  card,
  dailyStats,
  isRequeued = false,
  flipped,
  submittingRating,
  typedRecall,
  assistLoading,
  aiHint,
  recallEval,
  leechDraft,
  canUndo = false,
  showDocumentLink = false,
  onTypedRecallChange,
  onFlip,
  onRate,
  onUndo,
  onAiAssist,
  onSuspendCard,
  onRewriteLeech,
  onApplyLeechDraft,
  onDismissLeechDraft,
  nextReviewAt,
  onStudyMoreReview,
  onStudyMoreNew,
  onUnburyAll,
  onNavigate,
  onAskTutor,
  onExitReview,
}: FlashcardReviewSessionProps) {
  const { t, locale } = useApp();

  if (!card) {
    const hasBuried = dailyStats && dailyStats.buriedCount > 0;

    return (
      <div className="py-10 text-center space-y-3">
        <CheckCircle2
          className="mx-auto h-8 w-8"
          style={{ color: "var(--accent)" }}
        />
        <QueueNotice dailyStats={dailyStats} nextReviewAt={nextReviewAt}
          onStudyMoreReview={onStudyMoreReview} onStudyMoreNew={onStudyMoreNew} />
        {dailyStats && (
          <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
            {locale === "vi"
              ? `Hôm nay: ${dailyStats.newStudiedToday}/${dailyStats.newLimit} thẻ mới · ${dailyStats.reviewsDoneToday}/${dailyStats.reviewLimit} thẻ ôn`
              : `Today: ${dailyStats.newStudiedToday}/${dailyStats.newLimit} new · ${dailyStats.reviewsDoneToday}/${dailyStats.reviewLimit} reviewed`}
            {hasBuried
              ? locale === "vi"
                ? ` · ${dailyStats.buriedCount} thẻ sibling tạm ẩn`
                : ` · ${dailyStats.buriedCount} sibling(s) buried`
              : ""}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {hasBuried && onUnburyAll && (
            <button
              type="button"
              onClick={onUnburyAll}
              className="rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {locale === "vi"
                ? `Mở ${dailyStats.buriedCount} thẻ sibling`
                : `Unbury ${dailyStats.buriedCount} sibling(s)`}
            </button>
          )}
          {canUndo && onUndo && (
            <button
              type="button"
              disabled={submittingRating}
              onClick={onUndo}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{locale === "vi" ? "Hoàn tác thẻ vừa ôn (Z)" : "Undo last rating (Z)"}</span>
            </button>
          )}
          {onExitReview && (
            <button
              type="button"
              onClick={onExitReview}
              className="rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--accent)",
                color: "var(--accent)",
              }}
            >
              {locale === "vi" ? "Quay về danh sách" : "Back to list"}
            </button>
          )}
        </div>
      </div>
    );
  }

  const isCloze = card.cardType === "cloze" || hasClozeSyntax(card.front);
  const isOcclusion =
    card.cardType === "image_occlusion" && Boolean(card.occlusionData);

  return (
    <div
      className="rounded-2xl border p-4 space-y-4 shadow-xs"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
    >
      <ReviewHeader {...{
        showDocumentLink, card, dueCount, t, isCloze, isOcclusion, isRequeued, locale,
        onRewriteLeech, assistLoading, submittingRating, onSuspendCard, canUndo, onUndo,
        onNavigate,
      }} />

      {leechDraft && leechDraft.cardId === card.id && (
        <div
          className="rounded-xl border p-3 text-xs space-y-2"
          style={{
            backgroundColor: "rgba(217, 119, 6, 0.08)",
            borderColor: "rgba(217, 119, 6, 0.45)",
          }}
        >
          <div className="flex items-center justify-between gap-2 font-semibold" style={{ color: "#b45309" }}>
            <span className="inline-flex items-center gap-1">
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {locale === "vi"
                  ? "Đề xuất AI viết lại thẻ Leech"
                  : "AI Leech Rewrite Suggestion"}
              </span>
            </span>
            <div className="flex items-center gap-1.5">
              {onApplyLeechDraft && (
                <button
                  type="button"
                  disabled={submittingRating}
                  onClick={onApplyLeechDraft}
                  className="rounded-md px-2 py-0.5 text-[11px] font-semibold cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-foreground)",
                  }}
                >
                  {locale === "vi" ? "Áp dụng & gỡ Leech" : "Apply & Clear Leech"}
                </button>
              )}
              {onDismissLeechDraft && (
                <button
                  type="button"
                  onClick={onDismissLeechDraft}
                  className="rounded-md border px-2 py-0.5 text-[11px] cursor-pointer"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  {locale === "vi" ? "Bỏ qua" : "Dismiss"}
                </button>
              )}
            </div>
          </div>
          <div className="space-y-1">
            <div className="font-semibold">
              {locale === "vi" ? "Mặt trước: " : "Front: "}
              <NoteMarkdown content={leechDraft.front} compact />
            </div>
            <div style={{ color: "var(--text-secondary)" }}>
              {locale === "vi" ? "Mặt sau: " : "Back: "}
              <NoteMarkdown content={leechDraft.back} compact />
            </div>
          </div>
        </div>
      )}

      <div className="min-h-[110px] flex flex-col justify-center space-y-3">
        {isOcclusion && card.occlusionData && (
          <ImageOcclusionView data={card.occlusionData} flipped={flipped} />
        )}
        <div className="text-sm font-semibold leading-snug">
          <NoteMarkdown
            content={
              isCloze
                ? flipped
                  ? formatClozeBack(card.front)
                  : formatClozeFront(card.front)
                : card.front
            }
            onNavigate={onNavigate}
          />
        </div>

        {aiHint && (
          <div
            className="rounded-xl border p-2.5 text-xs space-y-1"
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
              <span>
                {locale === "vi" ? "Gợi ý & Mẹo nhớ AI" : "AI Hint & Mnemonic"}
              </span>
            </div>
            <NoteMarkdown content={aiHint.hint} compact />
            {aiHint.mnemonic && (
              <div
                className="italic text-[11px]"
                style={{ color: "var(--text-secondary)" }}
              >
                <NoteMarkdown content={`💡 ${aiHint.mnemonic}`} compact />
              </div>
            )}
          </div>
        )}

        {flipped && (
          <div
            className="border-t pt-3 text-sm leading-relaxed"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <NoteMarkdown content={card.back} onNavigate={onNavigate} />
          </div>
        )}

        {recallEval && (
          <div
            className="rounded-xl border p-2.5 text-xs space-y-1"
            style={{
              backgroundColor:
                recallEval.score >= 0.75
                  ? "var(--accent-soft)"
                  : "var(--danger-soft)",
              borderColor:
                recallEval.score >= 0.75 ? "var(--accent)" : "var(--danger)",
            }}
          >
            <div className="flex items-center justify-between font-semibold">
              <span className="flex items-center gap-1">
                <Brain className="h-3.5 w-3.5" />
                <span>
                  {locale === "vi"
                    ? `AI đánh giá Active Recall (${Math.round(recallEval.score * 100)}%)`
                    : `AI Recall Check (${Math.round(recallEval.score * 100)}%)`}
                </span>
              </span>
              <span className="uppercase text-[10px]">
                {locale === "vi" ? "Gợi ý: " : "Suggested: "}
                {recallEval.suggestedRating}
              </span>
            </div>
            <div style={{ color: "var(--text-primary)" }}>
              <NoteMarkdown content={recallEval.feedback} compact />
            </div>
          </div>
        )}
      </div>

      <RatingActions {...{
        flipped, typedRecall, onTypedRecallChange, locale, assistLoading, onAiAssist, onFlip,
        t, recallEval, submittingRating, onRate, card, onAskTutor,
      }} />
    </div>
  );
}
