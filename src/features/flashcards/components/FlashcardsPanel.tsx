"use client";

import { usePreferences, usePreferenceDefault } from "@/features/settings";
import { useEffect, useState, useCallback, useRef } from "react";
import { Loader2, AlertCircle } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { hasClozeSyntax } from "@/lib/learning/cloze";
import type { DraftCard, FlashcardItem, PrefillFlashcard } from "../types";
import { useCardQueue } from "../hooks/useCardQueue";
import { useFlashcardReview } from "../hooks/useFlashcardReview";
import { FlashcardAiGenerator } from "./FlashcardAiGenerator";
import { FlashcardManualForm } from "./FlashcardManualForm";
import { FlashcardReviewSession } from "./FlashcardReviewSession";
import { ImageOcclusionEditorModal } from "./ImageOcclusionEditorModal";
import { useCardPreviews } from "./useCardPreviews";
import { FlashcardsToolbar } from "./FlashcardsToolbar";
import { FlashcardsList } from "./FlashcardsList";

export interface FlashcardsPanelProps {
  documentId: string;
  currentUnit: number;
  totalUnits?: number;
  isActiveTab?: boolean;
  prefill?: PrefillFlashcard | null;
  onConsumePrefill?: () => void;
  startReviewNonce?: number;
  refreshKey?: number;
  onNavigate?: (unitIndex: number) => void;
  onAskTutor?: (prompt: string, unitIndex: number) => void;
  onReviewCompleted?: () => void;
}

export function FlashcardsPanel({
  documentId,
  currentUnit,
  totalUnits = 1,
  isActiveTab = true,
  prefill,
  onConsumePrefill,
  startReviewNonce = 0,
  refreshKey = 0,
  onNavigate,
  onAskTutor,
  onReviewCompleted,
}: FlashcardsPanelProps) {
  const { t, locale } = useApp();
  const { cards, setCards, loading, loadCards, dailyStats, loadError,
    moreNew, moreReview, nextReviewAt } = useCardQueue(documentId, isActiveTab, refreshKey);
  const [showForm, setShowForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [cardType, setCardType] = useState<"qa" | "cloze">("qa");
  const [unitIndex, setUnitIndex] = useState(currentUnit);
  const [showOcclusionModal, setShowOcclusionModal] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFront, setEditFront] = useState("");
  const [editBack, setEditBack] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [rewritingId, setRewritingId] = useState<string | null>(null);

  const [showAiPanel, setShowAiPanel] = useState(false);
  const [aiSource, setAiSource] = useState<
    "unit" | "range" | "highlights" | "notes"
  >("unit");
  const [aiStartUnit, setAiStartUnit] = useState(currentUnit);
  const [aiEndUnit, setAiEndUnit] = useState(
    Math.min(totalUnits, currentUnit + 2)
  );
  const [aiStyle, setAiStyle] = usePreferenceDefault<"mixed" | "qa" | "cloze">(usePreferences().flashcardStyle);
  const [aiCount, setAiCount] = usePreferenceDefault(usePreferences().flashcardCount);
  const [generating, setGenerating] = useState(false);
  const [drafts, setDrafts] = useState<DraftCard[]>([]);
  const [savingDrafts, setSavingDrafts] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const handleUnburyAll = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "unbury-all", documentId }),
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
  }, [documentId, loadCards, locale]);

  const review = useFlashcardReview({
    cards,
    setCards,
    active: reviewing && isActiveTab,
    locale,
    onReload: loadCards,
    onReviewCompleted,
    onError: setErrorMsg,
  });

  // Keep a user-chosen AI range when the reader scrolls; reset only per document.
  const aiRangeDocRef = useRef(documentId);
  useEffect(() => {
    if (aiRangeDocRef.current === documentId) return;
    aiRangeDocRef.current = documentId;
    setAiStartUnit(currentUnit);
    setAiEndUnit(Math.min(totalUnits, currentUnit + 2));
  }, [documentId, currentUnit, totalUnits]);

  useEffect(() => {
    if (startReviewNonce > 0) {
      setReviewing(true);
      setShowForm(false);
      setShowAiPanel(false);
      review.setFlipped(false);
      review.resetReviewAssist();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startReviewNonce]);

  useEffect(() => {
    if (!prefill) return;
    setFront(prefill.front);
    setBack(prefill.back);
    setCardType(hasClozeSyntax(prefill.front) ? "cloze" : "qa");
    setUnitIndex(prefill.unitIndex || currentUnit);
    setShowForm(true);
    setShowAiPanel(false);
    setReviewing(false);
    onConsumePrefill?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!front.trim() || !back.trim() || creating) return;
    setCreating(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          front: front.trim(),
          back: back.trim(),
          cardType: hasClozeSyntax(front) ? "cloze" : cardType,
          unitIndex,
          unitLabel:
            locale === "vi" ? `Mục ${unitIndex}` : `Section ${unitIndex}`,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Failed to create flashcard");
      }
      setFront("");
      setBack("");
      setShowForm(false);
      await loadCards();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Create failed");
    } finally {
      setCreating(false);
    }
  };

  const handleRewriteLeech = async (card: FlashcardItem) => {
    if (rewritingId || card.cardType === "image_occlusion") return;
    setRewritingId(card.id);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/flashcards/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "rewrite_leech",
          front: card.front,
          back: card.back,
          cardType: card.cardType,
          locale,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "AI rewrite failed");
      setEditingId(card.id);
      setEditFront(data.front || card.front);
      setEditBack(data.back || card.back);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "AI rewrite failed");
    } finally {
      setRewritingId(null);
    }
  };

  const handleSaveEdit = async (id: string) => {
    if (!editFront.trim() || !editBack.trim() || savingEdit) return;
    setSavingEdit(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/flashcards/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          front: editFront.trim(),
          back: editBack.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Update failed");
      await loadCards();
      setEditingId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSavingEdit(false);
    }
  };

  const { handleAiPreviewGenerate, handleSaveSelectedDrafts } = useCardPreviews({
    setGenerating, setErrorMsg, setDrafts, documentId, aiSource, currentUnit, aiStartUnit,
    aiEndUnit, aiStyle, aiCount, locale, drafts, setSavingDrafts, setShowAiPanel, loadCards,
  });

  const handleDelete = async (id: string) => {
    const prevCards = cards;
    setErrorMsg(null);
    setCards((prev) => prev.filter((c) => c.id !== id));
    try {
      const res = await fetch(`/api/flashcards/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(
          d.error ||
            (locale === "vi" ? "Không thể xóa thẻ." : "Failed to delete card.")
        );
      }
      await loadCards();
    } catch (err) {
      setCards(prevCards);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : locale === "vi"
            ? "Không thể xóa thẻ."
            : "Failed to delete card."
      );
    }
  };

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <FlashcardsToolbar {...{
        setReviewing, setShowAiPanel, setShowForm, setUnitIndex, currentUnit, showForm, t,
        locale, setShowOcclusionModal, reviewing, review, dailyStats, documentId,
      }} />

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {(loadError || errorMsg) && (
          <div
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{loadError || errorMsg}</span>
          </div>
        )}

        {showAiPanel && (
          <FlashcardAiGenerator
            currentUnit={currentUnit}
            totalUnits={totalUnits}
            aiSource={aiSource}
            aiStartUnit={aiStartUnit}
            aiEndUnit={aiEndUnit}
            aiStyle={aiStyle}
            aiCount={aiCount}
            generating={generating}
            drafts={drafts}
            savingDrafts={savingDrafts}
            onSourceChange={setAiSource}
            onStartUnitChange={(v) => {
              setAiStartUnit(v);
              if (aiEndUnit < v) setAiEndUnit(v);
            }}
            onEndUnitChange={setAiEndUnit}
            onStyleChange={setAiStyle}
            onCountChange={setAiCount}
            onGenerate={() => void handleAiPreviewGenerate()}
            onDraftsChange={setDrafts}
            onSaveDrafts={() => void handleSaveSelectedDrafts()}
            onClose={() => setShowAiPanel(false)}
          />
        )}

        {showForm && (
          <FlashcardManualForm
            cardType={cardType}
            front={front}
            back={back}
            onCardTypeChange={setCardType}
            onFrontChange={setFront}
            onBackChange={setBack}
            onCancel={() => setShowForm(false)}
            onSubmit={handleCreate}
          />
        )}

        {reviewing ? (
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
            onNavigate={onNavigate}
            onAskTutor={onAskTutor}
            onExitReview={() => setReviewing(false)}
          />
        ) : loading ? (
          <div className="py-10 flex justify-center">
            <Loader2
              className="h-5 w-5 animate-spin"
              style={{ color: "var(--text-muted)" }}
            />
          </div>
        ) : cards.length === 0 ? (
          <div
            className="py-10 text-center text-xs space-y-2"
            style={{ color: "var(--text-secondary)" }}
          >
            <p>
              {locale === "vi"
                ? "Chưa có thẻ nhớ nào cho tài liệu này. Hãy tạo thủ công, bôi đen văn bản, hoặc nhấn 'Tạo thẻ AI' để sinh & xem trước thẻ Q&A / Cloze."
                : "No flashcards yet. Create manually, highlight text, or click 'AI Generate' to preview Q&A and Cloze cards."}
            </p>
          </div>
        ) : (
          <FlashcardsList {...{
            cards, editingId, editFront, setEditFront, editBack, setEditBack, setEditingId, t,
            savingEdit, handleSaveEdit, onNavigate, locale, handleDelete, rewritingId,
            handleRewriteLeech,
          }} />
        )}
      </div>

      <ImageOcclusionEditorModal
        open={showOcclusionModal}
        documentId={documentId}
        unitIndex={currentUnit}
        unitLabel={
          locale === "vi" ? `Mục ${currentUnit}` : `Section ${currentUnit}`
        }
        onClose={() => setShowOcclusionModal(false)}
        onCreated={() => void loadCards()}
      />
    </div>
  );
}
