"use client";

import { useState, useCallback } from "react";
import Link from "next/link";
import {
  Layers,
  Download,
  Loader2,
  Trash2,
  AlertCircle,
  Smartphone,
} from "lucide-react";
import { Badge, ConfirmDialog, PageHeader } from "@/components/ui";
import { useStudyTime } from "@/shared/useStudyTime";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import { formatClozeBack, hasClozeSyntax } from "@/lib/learning/cloze";
import {
  FlashcardReviewSession,
  ImageOcclusionView,
  useFlashcardReview,
  useCardQueue,
  type FlashcardItem,
} from "@/features/flashcards";

export default function GlobalFlashcardsPage() {
  const { t, locale } = useApp();
  const { cards, setCards, loading, loadCards, dailyStats, loadError,
    moreNew, moreReview, nextReviewAt } = useCardQueue();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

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

  const handleToggleSuspend = async (card: FlashcardItem) => {
    const prev = cards;
    const nextVal = !card.isSuspended;
    setErrorMsg(null);
    setCards((list) =>
      list.map((x) =>
        x.id === card.id
          ? {
              ...x,
              isSuspended: nextVal,
              isDue: nextVal ? false : x.dueAt <= Date.now() && !x.isBuried,
            }
          : x
      )
    );
    try {
      const res = await fetch(`/api/flashcards/${card.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isSuspended: nextVal }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(
          d.error ||
            (locale === "vi"
              ? "Không thể cập nhật trạng thái thẻ."
              : "Failed to update card status.")
        );
      }
      await loadCards();
    } catch (err) {
      setCards(prev);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : locale === "vi"
            ? "Không thể cập nhật trạng thái thẻ."
            : "Failed to update card status."
      );
    }
  };

  const handleDelete = (id: string) => {
    setPendingDeleteId(id);
  };

  const confirmDelete = async () => {
    if (!pendingDeleteId) return;
    const id = pendingDeleteId;
    const prev = cards;
    setDeleting(true);
    setErrorMsg(null);
    setCards((c) => c.filter((x) => x.id !== id));
    try {
      const res = await fetch(`/api/flashcards/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(
          d.error ||
            (locale === "vi" ? "Không thể xóa thẻ." : "Failed to delete card.")
        );
      }
      setPendingDeleteId(null);
      await loadCards();
    } catch (err) {
      setCards(prev);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : locale === "vi"
            ? "Không thể xóa thẻ."
            : "Failed to delete card."
      );
    } finally {
      setDeleting(false);
    }
  };

  const subtitleText =
    `${review.dueCount} ${t("dueCount")} · ${cards.length} ${t("cardsCount")}` +
    (dailyStats
      ? locale === "vi"
        ? ` · Hôm nay: ${dailyStats.newStudiedToday}/${dailyStats.newLimit} mới, ${dailyStats.reviewsDoneToday}/${dailyStats.reviewLimit} ôn`
        : ` · Today: ${dailyStats.newStudiedToday}/${dailyStats.newLimit} new, ${dailyStats.reviewsDoneToday}/${dailyStats.reviewLimit} rev`
      : "");

  return (
    <>
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 sm:px-8 space-y-6">
        <PageHeader
          icon={Layers}
          title={t("navFlashcards")}
          count={review.dueCount}
          subtitle={subtitleText}
          actions={
            <>
              <Link
                href="/flashcards/review"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-medium text-accent-foreground hover:bg-accent-hover transition-colors"
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span>
                  {locale === "vi" ? "Ôn nhanh 1 tay" : "Focus Review"}
                </span>
              </Link>
              <a
                href="/api/export?format=apkg"
                download
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-accent/40 bg-bg-elevated px-3 text-xs font-medium text-accent hover:bg-accent-soft transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t("exportAnkiApkg")}</span>
              </a>
              <a
                href="/api/export?format=anki"
                download
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-subtle bg-bg-elevated px-3 text-xs font-medium text-text-primary hover:bg-bg-hover transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t("exportAnki")}</span>
              </a>
            </>
          }
        />

        {(loadError || errorMsg) && (
          <div
            className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{loadError || errorMsg}</span>
          </div>
        )}

        {/* Shared FSRS Review Session */}
        <section className="mx-auto w-full max-w-3xl">
          {loading ? (
            <div
              className="rounded-2xl border py-12 flex justify-center"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : (
            <FlashcardReviewSession
              dueCount={review.dueCount}
              card={review.activeCard}
              dailyStats={dailyStats}
              isRequeued={review.isActiveCardRequeued}
              flipped={review.flipped}
              submittingRating={review.submittingRating}
              typedRecall={review.typedRecall}
              assistLoading={review.assistLoading}
              aiHint={review.aiHint}
              recallEval={review.recallEval}
              leechDraft={review.leechDraft}
              canUndo={review.canUndo}
              showDocumentLink
              onTypedRecallChange={review.setTypedRecall}
              onFlip={() => review.setFlipped(true)}
              onRate={(rating) => void review.handleRate(rating)}
              onUndo={() => void review.handleUndo()}
              onAiAssist={(action) => void review.handleAiAssist(action)}
              onSuspendCard={() => void review.handleSuspendActive()}
              onRewriteLeech={() => void review.handleRewriteActiveLeech()}
              onApplyLeechDraft={() => void review.handleApplyLeechDraft()}
              onDismissLeechDraft={() => review.setLeechDraft(null)}
              onStudyMoreNew={moreNew}
            onStudyMoreReview={moreReview}
            nextReviewAt={nextReviewAt}
              onUnburyAll={() => void handleUnburyAll()}
            />
          )}
        </section>

        {/* All Cards List */}
        {cards.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-sm font-semibold">
              {locale === "vi" ? "Tất cả thẻ nhớ" : "All Flashcards"} ({cards.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {cards.map((card) => {
                const isCloze =
                  card.cardType === "cloze" || hasClozeSyntax(card.front);
                return (
                  <div
                    key={card.id}
                    className="rounded-xl border p-3.5 space-y-2"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: card.isDue
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0 font-semibold text-sm space-y-1.5">
                        {card.cardType === "image_occlusion" && card.occlusionData && (
                          <ImageOcclusionView
                            data={card.occlusionData}
                            flipped={false}
                            compact
                          />
                        )}
                        <NoteMarkdown
                          content={
                            isCloze ? formatClozeBack(card.front) : card.front
                          }
                          compact
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDelete(card.id)}
                        className="p-1 cursor-pointer shrink-0"
                        style={{ color: "var(--danger)" }}
                        title={t("delete")}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div
                      className="text-xs"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <NoteMarkdown content={card.back} compact />
                    </div>
                    <div
                      className="flex items-center justify-between pt-1 text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <Link
                        href={`/reader/${card.documentId}?unit=${card.unitIndex}`}
                        className="truncate hover:underline"
                        style={{ color: "var(--accent)" }}
                      >
                        {card.documentTitle} · {card.unitLabel}
                      </Link>
                      <span className="shrink-0 ml-2 flex items-center gap-1.5">
                        {card.isLeech && (
                          <Badge variant="warning" className="text-[10px] px-1.5">
                            LEECH
                          </Badge>
                        )}
                        {card.isSuspended && (
                          <button
                            type="button"
                            onClick={() => void handleToggleSuspend(card)}
                            className="rounded border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer"
                            style={{
                              borderColor: "var(--border-subtle)",
                              color: "var(--accent)",
                            }}
                          >
                            {locale === "vi" ? "Mở lại" : "Unsuspend"}
                          </button>
                        )}
                        {card.isBuried && !card.isSuspended && (
                          <span className="text-[10px] opacity-75">
                            {locale === "vi" ? "Ẩn hôm nay" : "Buried"}
                          </span>
                        )}
                        <span>
                          {card.isDue
                            ? locale === "vi"
                              ? "Đến hạn"
                              : "Due"
                            : `Reps: ${card.reps}`}
                          {card.lapses > 0 ? ` · Lapses: ${card.lapses}` : ""}
                        </span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>

      <ConfirmDialog
        open={pendingDeleteId !== null}
        title={
          locale === "vi" ? "Xóa thẻ nhớ này?" : "Delete this flashcard?"
        }
        confirmLabel={t("delete")}
        cancelLabel={t("cancel")}
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDeleteId(null)}
      />
    </>
  );
}
