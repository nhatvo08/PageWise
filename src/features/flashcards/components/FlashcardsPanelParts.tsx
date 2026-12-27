"use client";

import React, { useCallback } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import type { useApp } from "@/components/providers/AppProvider";
import { hasClozeSyntax } from "@/lib/learning/cloze";
import type { DraftCard, FlashcardDailyStatsClient, FlashcardItem } from "../types";
import type { useFlashcardReview } from "../hooks/useFlashcardReview";
import { FlashcardAiGenerator } from "./FlashcardAiGenerator";
import { FlashcardManualForm } from "./FlashcardManualForm";
import { FlashcardReviewSession } from "./FlashcardReviewSession";
import { FlashcardsList } from "./FlashcardsList";

interface UseFlashcardsPanelActionsParams {
  documentId: string;
  locale: "vi" | "en";
  cards: FlashcardItem[];
  setCards: React.Dispatch<React.SetStateAction<FlashcardItem[]>>;
  loadCards: () => Promise<void>;
  setErrorMsg: (msg: string | null) => void;
  front: string;
  back: string;
  cardType: "qa" | "cloze";
  unitIndex: number;
  creating: boolean;
  setCreating: (v: boolean) => void;
  setFront: (v: string) => void;
  setBack: (v: string) => void;
  setShowForm: (v: boolean) => void;
  rewritingId: string | null;
  setRewritingId: (v: string | null) => void;
  setEditingId: (v: string | null) => void;
  editFront: string;
  editBack: string;
  setEditFront: (v: string) => void;
  setEditBack: (v: string) => void;
  savingEdit: boolean;
  setSavingEdit: (v: boolean) => void;
}

export function useFlashcardsPanelActions(p: UseFlashcardsPanelActionsParams) {
  const handleUnburyAll = useCallback(async () => {
    p.setErrorMsg(null);
    try {
      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "unbury-all", documentId: p.documentId }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(
          d.error ||
            (p.locale === "vi"
              ? "Không thể mở lại các thẻ tạm ẩn."
              : "Failed to unbury cards.")
        );
      }
      await p.loadCards();
    } catch (err) {
      p.setErrorMsg(
        err instanceof Error
          ? err.message
          : p.locale === "vi"
            ? "Không thể mở lại các thẻ tạm ẩn."
            : "Failed to unbury cards."
      );
    }
  }, [p]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!p.front.trim() || !p.back.trim() || p.creating) return;
    p.setCreating(true);
    p.setErrorMsg(null);
    try {
      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: p.documentId,
          front: p.front.trim(),
          back: p.back.trim(),
          cardType: hasClozeSyntax(p.front) ? "cloze" : p.cardType,
          unitIndex: p.unitIndex,
          unitLabel:
            p.locale === "vi" ? `Mục ${p.unitIndex}` : `Section ${p.unitIndex}`,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Failed to create flashcard");
      }
      p.setFront("");
      p.setBack("");
      p.setShowForm(false);
      await p.loadCards();
    } catch (err) {
      p.setErrorMsg(err instanceof Error ? err.message : "Create failed");
    } finally {
      p.setCreating(false);
    }
  };

  const handleRewriteLeech = async (card: FlashcardItem) => {
    if (p.rewritingId || card.cardType === "image_occlusion") return;
    p.setRewritingId(card.id);
    p.setErrorMsg(null);
    try {
      const res = await fetch("/api/flashcards/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "rewrite_leech",
          front: card.front,
          back: card.back,
          cardType: card.cardType,
          locale: p.locale,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "AI rewrite failed");
      p.setEditingId(card.id);
      p.setEditFront(data.front || card.front);
      p.setEditBack(data.back || card.back);
    } catch (err) {
      p.setErrorMsg(err instanceof Error ? err.message : "AI rewrite failed");
    } finally {
      p.setRewritingId(null);
    }
  };

  const handleSaveEdit = async (id: string) => {
    if (!p.editFront.trim() || !p.editBack.trim() || p.savingEdit) return;
    p.setSavingEdit(true);
    p.setErrorMsg(null);
    try {
      const res = await fetch(`/api/flashcards/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          front: p.editFront.trim(),
          back: p.editBack.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Update failed");
      await p.loadCards();
      p.setEditingId(null);
    } catch (err) {
      p.setErrorMsg(err instanceof Error ? err.message : "Update failed");
    } finally {
      p.setSavingEdit(false);
    }
  };

  const handleDelete = async (id: string) => {
    const prevCards = p.cards;
    p.setErrorMsg(null);
    p.setCards((prev) => prev.filter((c) => c.id !== id));
    try {
      const res = await fetch(`/api/flashcards/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(
          d.error ||
            (p.locale === "vi" ? "Không thể xóa thẻ." : "Failed to delete card.")
        );
      }
      await p.loadCards();
    } catch (err) {
      p.setCards(prevCards);
      p.setErrorMsg(
        err instanceof Error
          ? err.message
          : p.locale === "vi"
            ? "Không thể xóa thẻ."
            : "Failed to delete card."
      );
    }
  };

  return {
    handleUnburyAll,
    handleCreate,
    handleRewriteLeech,
    handleSaveEdit,
    handleDelete,
  };
}

interface FlashcardsPanelBodyProps {
  activeError: string | null;
  showAiPanel: boolean;
  currentUnit: number;
  totalUnits: number;
  aiSource: "unit" | "range" | "highlights" | "notes";
  aiStartUnit: number;
  aiEndUnit: number;
  aiStyle: "mixed" | "qa" | "cloze";
  aiCount: number;
  generating: boolean;
  drafts: DraftCard[];
  savingDrafts: boolean;
  setAiSource: (v: "unit" | "range" | "highlights" | "notes") => void;
  setAiStartUnit: (v: number) => void;
  setAiEndUnit: (v: number) => void;
  setAiStyle: (v: "mixed" | "qa" | "cloze") => void;
  setAiCount: (v: number) => void;
  onAiPreviewGenerate: () => void;
  setDrafts: React.Dispatch<React.SetStateAction<DraftCard[]>>;
  onSaveSelectedDrafts: () => void;
  onCloseAiPanel: () => void;
  showForm: boolean;
  cardType: "qa" | "cloze";
  front: string;
  back: string;
  setCardType: (v: "qa" | "cloze") => void;
  setFront: (v: string) => void;
  setBack: (v: string) => void;
  onCancelForm: () => void;
  onSubmitForm: (e: React.FormEvent) => void;
  reviewing: boolean;
  review: ReturnType<typeof useFlashcardReview>;
  dailyStats: FlashcardDailyStatsClient | null;
  moreNew: () => void;
  moreReview: () => void;
  nextReviewAt: number | undefined;
  onUnburyAll: () => void;
  onNavigate?: (unitIndex: number) => void;
  onAskTutor?: (prompt: string, unitIndex: number) => void;
  onExitReview: () => void;
  loading: boolean;
  cards: FlashcardItem[];
  editingId: string | null;
  editFront: string;
  setEditFront: React.Dispatch<React.SetStateAction<string>>;
  editBack: string;
  setEditBack: React.Dispatch<React.SetStateAction<string>>;
  setEditingId: React.Dispatch<React.SetStateAction<string | null>>;
  t: ReturnType<typeof useApp>["t"];
  savingEdit: boolean;
  handleSaveEdit: (id: string) => Promise<void>;
  locale: "vi" | "en";
  handleDelete: (id: string) => Promise<void>;
  rewritingId: string | null;
  handleRewriteLeech: (card: FlashcardItem) => Promise<void>;
}

export function FlashcardsPanelBody(props: FlashcardsPanelBodyProps) {
  return (
    <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
      {props.activeError && (
        <div
          className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs"
          style={{
            backgroundColor: "var(--danger-soft)",
            color: "var(--danger)",
          }}
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{props.activeError}</span>
        </div>
      )}

      {props.showAiPanel && (
        <FlashcardAiGenerator
          currentUnit={props.currentUnit}
          totalUnits={props.totalUnits}
          aiSource={props.aiSource}
          aiStartUnit={props.aiStartUnit}
          aiEndUnit={props.aiEndUnit}
          aiStyle={props.aiStyle}
          aiCount={props.aiCount}
          generating={props.generating}
          drafts={props.drafts}
          savingDrafts={props.savingDrafts}
          onSourceChange={props.setAiSource}
          onStartUnitChange={(v) => {
            props.setAiStartUnit(v);
            if (props.aiEndUnit < v) props.setAiEndUnit(v);
          }}
          onEndUnitChange={props.setAiEndUnit}
          onStyleChange={props.setAiStyle}
          onCountChange={props.setAiCount}
          onGenerate={props.onAiPreviewGenerate}
          onDraftsChange={props.setDrafts}
          onSaveDrafts={props.onSaveSelectedDrafts}
          onClose={props.onCloseAiPanel}
        />
      )}

      {props.showForm && (
        <FlashcardManualForm
          cardType={props.cardType}
          front={props.front}
          back={props.back}
          onCardTypeChange={props.setCardType}
          onFrontChange={props.setFront}
          onBackChange={props.setBack}
          onCancel={props.onCancelForm}
          onSubmit={props.onSubmitForm}
        />
      )}

      {props.reviewing ? (
        <FlashcardReviewSession
          dueCount={props.review.dueCount}
          card={props.review.activeCard}
          dailyStats={props.dailyStats}
          isRequeued={props.review.isActiveCardRequeued}
          flipped={props.review.flipped}
          submittingRating={props.review.submittingRating}
          typedRecall={props.review.typedRecall}
          assistLoading={props.review.assistLoading}
          aiHint={props.review.aiHint}
          recallEval={props.review.recallEval}
          leechDraft={props.review.leechDraft}
          canUndo={props.review.canUndo}
          onTypedRecallChange={props.review.setTypedRecall}
          onFlip={() => props.review.setFlipped(true)}
          onRate={(rating) => void props.review.handleRate(rating)}
          onUndo={() => void props.review.handleUndo()}
          onAiAssist={(action) => void props.review.handleAiAssist(action)}
          onSuspendCard={() => void props.review.handleSuspendActive()}
          onRewriteLeech={() => void props.review.handleRewriteActiveLeech()}
          onApplyLeechDraft={() => void props.review.handleApplyLeechDraft()}
          onDismissLeechDraft={() => props.review.setLeechDraft(null)}
          onStudyMoreNew={props.moreNew}
          onStudyMoreReview={props.moreReview}
          nextReviewAt={props.nextReviewAt}
          onUnburyAll={props.onUnburyAll}
          onNavigate={props.onNavigate}
          onAskTutor={props.onAskTutor}
          onExitReview={props.onExitReview}
        />
      ) : props.loading ? (
        <div className="py-10 flex justify-center">
          <Loader2
            className="h-5 w-5 animate-spin"
            style={{ color: "var(--text-muted)" }}
          />
        </div>
      ) : props.cards.length === 0 ? (
        <div
          className="py-10 text-center text-xs space-y-2"
          style={{ color: "var(--text-secondary)" }}
        >
          <p>
            {props.locale === "vi"
              ? "Chưa có thẻ nhớ nào cho tài liệu này. Hãy tạo thủ công, bôi đen văn bản, hoặc nhấn 'Tạo thẻ AI' để sinh & xem trước thẻ Q&A / Cloze."
              : "No flashcards yet. Create manually, highlight text, or click 'AI Generate' to preview Q&A and Cloze cards."}
          </p>
        </div>
      ) : (
        <FlashcardsList
          cards={props.cards}
          editingId={props.editingId}
          editFront={props.editFront}
          setEditFront={props.setEditFront}
          editBack={props.editBack}
          setEditBack={props.setEditBack}
          setEditingId={props.setEditingId}
          t={props.t}
          savingEdit={props.savingEdit}
          handleSaveEdit={props.handleSaveEdit}
          onNavigate={props.onNavigate}
          locale={props.locale}
          handleDelete={props.handleDelete}
          rewritingId={props.rewritingId}
          handleRewriteLeech={props.handleRewriteLeech}
        />
      )}
    </div>
  );
}
