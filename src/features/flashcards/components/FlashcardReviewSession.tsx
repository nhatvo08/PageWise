"use client";

import Link from "next/link";
import {
  AlertTriangle,
  BookOpen,
  Brain,
  CheckCircle2,
  EyeOff,
  Lightbulb,
  Loader2,
  MapPin,
  MessageSquare,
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
      <div
        className="flex flex-wrap items-center justify-between gap-2 text-xs"
        style={{ color: "var(--text-muted)" }}
      >
        <span className="flex flex-wrap items-center gap-1.5">
          {showDocumentLink && card.documentTitle ? (
            <Link
              href={`/reader/${card.documentId}?unit=${card.unitIndex}`}
              className="inline-flex items-center gap-1 font-medium hover:underline"
              style={{ color: "var(--accent)" }}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>
                {card.documentTitle} · {card.unitLabel}
              </span>
            </Link>
          ) : (
            <span>
              FSRS · {dueCount} {t("dueCount")}
            </span>
          )}
          {isCloze && (
            <span
              className="rounded px-1.5 py-0.5 text-[10px] font-bold"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              CLOZE
            </span>
          )}
          {isOcclusion && (
            <span
              className="rounded px-1.5 py-0.5 text-[10px] font-bold"
              style={{
                backgroundColor: "rgba(234, 88, 12, 0.14)",
                color: "#c2410c",
              }}
            >
              OCCLUSION
            </span>
          )}
          {isRequeued && (
            <span
              className="rounded px-1.5 py-0.5 text-[10px] font-bold"
              style={{
                backgroundColor: "var(--danger-soft)",
                color: "var(--danger)",
              }}
            >
              {locale === "vi" ? "Ôn lại trong phiên" : "Re-queued"}
            </span>
          )}
          {card.isLeech && (
            <span
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold"
              style={{
                backgroundColor: "rgba(217, 119, 6, 0.16)",
                color: "#b45309",
              }}
              title={
                locale === "vi"
                  ? `Thẻ khó nhớ (${card.lapses} lần quên) — nên dùng AI viết lại dễ nhớ hơn`
                  : `Leech card (${card.lapses} lapses) — rewrite with AI to make it easier to remember`
              }
            >
              <AlertTriangle className="h-2.5 w-2.5" />
              <span>LEECH ({card.lapses})</span>
            </span>
          )}
        </span>

        <div className="flex items-center gap-1.5">
          {card.isLeech && onRewriteLeech && card.cardType !== "image_occlusion" && (
            <button
              type="button"
              disabled={assistLoading !== null || submittingRating}
              onClick={onRewriteLeech}
              className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold cursor-pointer hover:opacity-85 disabled:opacity-50"
              style={{
                backgroundColor: "rgba(217, 119, 6, 0.12)",
                borderColor: "rgba(217, 119, 6, 0.45)",
                color: "#b45309",
              }}
            >
              {assistLoading === "rewrite_leech" ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Sparkles className="h-3 w-3" />
              )}
              <span>
                {locale === "vi" ? "AI viết lại" : "AI Rewrite"}
              </span>
            </button>
          )}
          {onSuspendCard && (
            <button
              type="button"
              disabled={submittingRating}
              onClick={onSuspendCard}
              className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium cursor-pointer hover:opacity-80 disabled:opacity-50"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
              title={
                locale === "vi"
                  ? "Tạm ẩn thẻ này khỏi hàng đợi ôn"
                  : "Suspend card from review queue"
              }
            >
              <EyeOff className="h-3 w-3" />
            </button>
          )}
          {canUndo && onUndo && (
            <button
              type="button"
              disabled={submittingRating}
              onClick={onUndo}
              className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium cursor-pointer hover:opacity-80 disabled:opacity-50"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              title={locale === "vi" ? "Hoàn tác (Z)" : "Undo (Z)"}
            >
              <RotateCcw className="h-3 w-3" />
              <span>{locale === "vi" ? "Hoàn tác" : "Undo"}</span>
            </button>
          )}
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate(card.unitIndex)}
              className="inline-flex items-center gap-1 cursor-pointer"
              style={{ color: "var(--accent)" }}
            >
              <MapPin className="h-3 w-3" />
              <span>{card.unitLabel}</span>
            </button>
          )}
        </div>
      </div>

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

      {!flipped ? (
        <div className="space-y-2.5">
          <textarea
            rows={2}
            value={typedRecall}
            onChange={(e) => onTypedRecallChange(e.target.value)}
            placeholder={
              locale === "vi"
                ? "(Tùy chọn) Gõ nhanh những gì bạn nhớ để AI chấm & gợi ý mức FSRS..."
                : "(Optional) Type what you recall for AI grading & FSRS suggestion..."
            }
            className="w-full rounded-xl border px-2.5 py-2 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          />

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={assistLoading !== null}
              onClick={() => onAiAssist("hint")}
              className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-medium cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              title="Shortcut: H"
            >
              {assistLoading === "hint" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Lightbulb className="h-3.5 w-3.5" />
              )}
              <span>{locale === "vi" ? "Gợi ý AI (H)" : "AI Hint (H)"}</span>
            </button>

            {typedRecall.trim() && (
              <button
                type="button"
                disabled={assistLoading !== null}
                onClick={() => onAiAssist("grade_recall")}
                className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  borderColor: "var(--accent)",
                  color: "var(--accent)",
                }}
              >
                {assistLoading === "grade_recall" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Brain className="h-3.5 w-3.5" />
                )}
                <span>{locale === "vi" ? "AI Chấm" : "AI Check"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onFlip}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl py-2 px-3 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
              title="Shortcut: Space"
            >
              <RotateCw className="h-3.5 w-3.5" />
              <span>{t("showAnswer")} (Space)</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="grid grid-cols-4 gap-2">
            {(
              [
                { key: "again", num: "1", label: t("rateAgain"), color: "#dc2626" },
                { key: "hard", num: "2", label: t("rateHard"), color: "#d97706" },
                { key: "good", num: "3", label: t("rateGood"), color: "#16a34a" },
                { key: "easy", num: "4", label: t("rateEasy"), color: "#2563eb" },
              ] as const
            ).map((btn) => {
              const recommended = recallEval?.suggestedRating === btn.key;
              return (
                <button
                  key={btn.key}
                  type="button"
                  disabled={submittingRating}
                  onClick={() => onRate(btn.key)}
                  className="rounded-xl border py-2 px-1 text-center cursor-pointer transition-all hover:opacity-85 disabled:opacity-50"
                  style={{
                    borderColor: btn.color,
                    borderWidth: recommended ? "2px" : "1px",
                    color: btn.color,
                    backgroundColor: recommended
                      ? `color-mix(in srgb, ${btn.color} 12%, var(--bg-primary))`
                      : "var(--bg-primary)",
                  }}
                >
                  <div className="text-xs font-bold">
                    {recommended ? "★ " : ""}
                    {btn.label}
                  </div>
                  <div className="text-[10px] opacity-80">
                    [{btn.num}] {card.nextIntervals?.[btn.key]}
                  </div>
                </button>
              );
            })}
          </div>

          {onAskTutor && (
            <button
              type="button"
              onClick={() => {
                const prompt =
                  locale === "vi"
                    ? `Mình đang ôn thẻ Flashcard này (${card.unitLabel}) nhưng muốn hiểu bản chất sâu hơn:\n- **Mặt trước:** ${card.front}\n- **Mặt sau:** ${card.back}\n\nHãy giải thích rõ mối liên hệ với tài liệu và cho 1 ví dụ dễ nhớ.`
                    : `I'm reviewing this flashcard (${card.unitLabel}) and want deeper understanding:\n- **Front:** ${card.front}\n- **Back:** ${card.back}\n\nExplain how it connects to the document and give a memorable example.`;
                onAskTutor(prompt, card.unitIndex);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[11px] font-medium cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <MessageSquare className="h-3 w-3" />
              <span>
                {locale === "vi"
                  ? "Hỏi Gia sư AI giải thích sâu hơn về thẻ này"
                  : "Ask AI Tutor to explain deeper"}
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
