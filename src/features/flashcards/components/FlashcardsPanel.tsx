"use client";

import { usePreferences, usePreferenceDefault } from "@/features/settings";
import { useEffect, useState, useRef } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { hasClozeSyntax } from "@/lib/learning/cloze";
import type { DraftCard, PrefillFlashcard } from "../types";
import { useCardQueue } from "../hooks/useCardQueue";
import { useFlashcardReview } from "../hooks/useFlashcardReview";
import { ImageOcclusionEditorModal } from "./ImageOcclusionEditorModal";
import { useCardPreviews } from "./useCardPreviews";
import { FlashcardsToolbar } from "./FlashcardsToolbar";
import {
  FlashcardsPanelBody,
  useFlashcardsPanelActions,
} from "./FlashcardsPanelParts";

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
  const {
    cards,
    setCards,
    loading,
    loadCards,
    dailyStats,
    loadError,
    moreNew,
    moreReview,
    nextReviewAt,
  } = useCardQueue(documentId, isActiveTab, refreshKey);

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
  const [aiStyle, setAiStyle] = usePreferenceDefault<"mixed" | "qa" | "cloze">(
    usePreferences().flashcardStyle
  );
  const [aiCount, setAiCount] = usePreferenceDefault(
    usePreferences().flashcardCount
  );
  const [generating, setGenerating] = useState(false);
  const [drafts, setDrafts] = useState<DraftCard[]>([]);
  const [savingDrafts, setSavingDrafts] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);

  const actions = useFlashcardsPanelActions({
    documentId,
    locale,
    cards,
    setCards,
    loadCards,
    setErrorMsg,
    front,
    back,
    cardType,
    unitIndex,
    creating,
    setCreating,
    setFront,
    setBack,
    setShowForm,
    rewritingId,
    setRewritingId,
    setEditingId,
    editFront,
    editBack,
    setEditFront,
    setEditBack,
    savingEdit,
    setSavingEdit,
  });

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

  const reviewRef = useRef(review);
  reviewRef.current = review;
  const prefillDepsRef = useRef({ currentUnit, onConsumePrefill });
  prefillDepsRef.current = { currentUnit, onConsumePrefill };

  useEffect(() => {
    if (startReviewNonce > 0) {
      setReviewing(true);
      setShowForm(false);
      setShowAiPanel(false);
      reviewRef.current.setFlipped(false);
      reviewRef.current.resetReviewAssist();
    }
  }, [startReviewNonce]);

  useEffect(() => {
    if (!prefill) return;
    setFront(prefill.front);
    setBack(prefill.back);
    setCardType(hasClozeSyntax(prefill.front) ? "cloze" : "qa");
    setUnitIndex(prefill.unitIndex || prefillDepsRef.current.currentUnit);
    setShowForm(true);
    setShowAiPanel(false);
    setReviewing(false);
    prefillDepsRef.current.onConsumePrefill?.();
  }, [prefill]);

  const { handleAiPreviewGenerate, handleSaveSelectedDrafts } = useCardPreviews({
    setGenerating,
    setErrorMsg,
    setDrafts,
    documentId,
    aiSource,
    currentUnit,
    aiStartUnit,
    aiEndUnit,
    aiStyle,
    aiCount,
    locale,
    drafts,
    setSavingDrafts,
    setShowAiPanel,
    loadCards,
  });

  return (
    <div className="flex h-full flex-col">
      <FlashcardsToolbar
        setReviewing={setReviewing}
        setShowAiPanel={setShowAiPanel}
        setShowForm={setShowForm}
        setUnitIndex={setUnitIndex}
        currentUnit={currentUnit}
        showForm={showForm}
        t={t}
        locale={locale}
        setShowOcclusionModal={setShowOcclusionModal}
        reviewing={reviewing}
        review={review}
        dailyStats={dailyStats}
        documentId={documentId}
      />

      <FlashcardsPanelBody
        activeError={loadError || errorMsg}
        showAiPanel={showAiPanel}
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
        setAiSource={setAiSource}
        setAiStartUnit={setAiStartUnit}
        setAiEndUnit={setAiEndUnit}
        setAiStyle={setAiStyle}
        setAiCount={setAiCount}
        onAiPreviewGenerate={() => void handleAiPreviewGenerate()}
        setDrafts={setDrafts}
        onSaveSelectedDrafts={() => void handleSaveSelectedDrafts()}
        onCloseAiPanel={() => setShowAiPanel(false)}
        showForm={showForm}
        cardType={cardType}
        front={front}
        back={back}
        setCardType={setCardType}
        setFront={setFront}
        setBack={setBack}
        onCancelForm={() => setShowForm(false)}
        onSubmitForm={actions.handleCreate}
        reviewing={reviewing}
        review={review}
        dailyStats={dailyStats}
        moreNew={moreNew}
        moreReview={moreReview}
        nextReviewAt={nextReviewAt}
        onUnburyAll={() => void actions.handleUnburyAll()}
        onNavigate={onNavigate}
        onAskTutor={onAskTutor}
        onExitReview={() => setReviewing(false)}
        loading={loading}
        cards={cards}
        editingId={editingId}
        editFront={editFront}
        setEditFront={setEditFront}
        editBack={editBack}
        setEditBack={setEditBack}
        setEditingId={setEditingId}
        t={t}
        savingEdit={savingEdit}
        handleSaveEdit={actions.handleSaveEdit}
        locale={locale}
        handleDelete={actions.handleDelete}
        rewritingId={rewritingId}
        handleRewriteLeech={actions.handleRewriteLeech}
      />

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
