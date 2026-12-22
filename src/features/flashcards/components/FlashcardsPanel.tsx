"use client";

import { usePreferences, usePreferenceDefault } from "@/features/settings";
import { useEffect, useState, useCallback, useRef } from "react";
import {
  Plus,
  Sparkles,
  Trash2,
  Download,
  Image as ImageIcon,
  Loader2,
  MapPin,
  AlertCircle,
  Pencil,
  Check,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import { formatClozeBack, hasClozeSyntax } from "@/lib/learning/cloze";
import type {
  DraftCard,
  FlashcardItem,
  PrefillFlashcard,
} from "../types";
import { useCardQueue } from "../hooks/useCardQueue";
import { useFlashcardReview } from "../hooks/useFlashcardReview";
import { FlashcardAiGenerator } from "./FlashcardAiGenerator";
import { FlashcardManualForm } from "./FlashcardManualForm";
import { FlashcardReviewSession } from "./FlashcardReviewSession";
import { ImageOcclusionEditorModal } from "./ImageOcclusionEditorModal";
import { ImageOcclusionView } from "./ImageOcclusionView";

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

  const handleAiPreviewGenerate = async () => {
    setGenerating(true);
    setErrorMsg(null);
    setDrafts([]);
    try {
      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ai-generate",
          documentId,
          source: aiSource,
          unitIndex: currentUnit,
          startUnit: aiStartUnit,
          endUnit: Math.max(aiStartUnit, aiEndUnit),
          cardStyle: aiStyle,
          count: aiCount,
          previewOnly: true,
          locale,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Generation failed");
      const received: DraftCard[] = (data.drafts || []).map(
        (d: Omit<DraftCard, "selected">) => ({
          ...d,
          selected: !d.isDuplicate,
        })
      );
      setDrafts(received);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "AI flashcard generation failed"
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveSelectedDrafts = async () => {
    const selected = drafts.filter(
      (d) => d.selected && d.front.trim() && d.back.trim()
    );
    if (selected.length === 0) return;
    setSavingDrafts(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "batch-create",
          documentId,
          cards: selected.map((d) => ({
            front: d.front.trim(),
            back: d.back.trim(),
            cardType: d.cardType,
            unitIndex: d.unitIndex,
            unitLabel: d.unitLabel,
          })),
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to save flashcards");
      }
      setDrafts([]);
      setShowAiPanel(false);
      await loadCards();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save flashcards"
      );
    } finally {
      setSavingDrafts(false);
    }
  };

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
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 shrink-0"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setReviewing(false);
              setShowAiPanel(false);
              setShowForm((s) => !s);
              setUnitIndex(currentUnit);
            }}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: showForm
                ? "var(--accent-soft)"
                : "var(--bg-elevated)",
              borderColor: showForm ? "var(--accent)" : "var(--border-subtle)",
              color: showForm ? "var(--accent)" : "var(--text-primary)",
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t("createCard")}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setReviewing(false);
              setShowForm(false);
              setShowAiPanel((s) => !s);
            }}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{locale === "vi" ? "Tạo thẻ AI" : "AI Generate"}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowOcclusionModal(true)}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium cursor-pointer hover:opacity-85"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
            title={t("occlusionEditorTitle")}
          >
            <ImageIcon className="h-3.5 w-3.5" style={{ color: "#c2410c" }} />
            <span className="hidden sm:inline">{t("occlusionBtnLabel")}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {(reviewing || review.dueCount > 0 || Boolean(dailyStats?.rawDueCount)) && (
            <button
              type="button"
              onClick={() => {
                setReviewing((r) => !r);
                review.setFlipped(false);
                review.resetReviewAssist();
                setShowForm(false);
                setShowAiPanel(false);
              }}
              className="rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: reviewing
                  ? "var(--accent-soft)"
                  : "var(--bg-elevated)",
                borderColor: "var(--accent)",
                color: "var(--accent)",
              }}
            >
              {reviewing
                ? locale === "vi"
                  ? "Danh sách"
                  : "List"
                : `${t("reviewNow")} (${review.dueCount})`}
            </button>
          )}
          <a
            href={`/api/export?documentId=${documentId}&format=apkg`}
            download
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold hover:opacity-80"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--accent)",
            }}
            title={t("exportAnkiApkg")}
          >
            <Download className="h-3 w-3" />
            <span>.apkg</span>
          </a>
          <a
            href={`/api/export?documentId=${documentId}&format=anki`}
            download
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium hover:opacity-80"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
            title={t("exportAnki")}
          >
            <Download className="h-3 w-3" />
            <span>.tsv</span>
          </a>
        </div>
      </div>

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
          <div className="space-y-2.5">
            {cards.map((card) => {
              const isCloze =
                card.cardType === "cloze" || hasClozeSyntax(card.front);
              const isEditing = editingId === card.id;
              return (
                <div
                  key={card.id}
                  className="rounded-xl border p-3 space-y-1.5"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: card.isDue
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  }}
                >
                  {isEditing ? (
                    <div className="space-y-2">
                      <textarea
                        rows={2}
                        value={editFront}
                        onChange={(e) => setEditFront(e.target.value)}
                        className="w-full rounded-lg border px-2 py-1.5 text-xs outline-none"
                        style={{
                          backgroundColor: "var(--bg-primary)",
                          borderColor: "var(--border-subtle)",
                        }}
                      />
                      <textarea
                        rows={2}
                        value={editBack}
                        onChange={(e) => setEditBack(e.target.value)}
                        className="w-full rounded-lg border px-2 py-1.5 text-xs outline-none"
                        style={{
                          backgroundColor: "var(--bg-primary)",
                          borderColor: "var(--border-subtle)",
                        }}
                      />
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] cursor-pointer"
                          style={{ borderColor: "var(--border-subtle)" }}
                        >
                          <X className="h-3 w-3" />
                          <span>{t("cancel")}</span>
                        </button>
                        <button
                          type="button"
                          disabled={savingEdit}
                          onClick={() => void handleSaveEdit(card.id)}
                          className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-50"
                          style={{
                            backgroundColor: "var(--accent)",
                            color: "var(--accent-foreground)",
                          }}
                        >
                          <Check className="h-3 w-3" />
                          <span>{t("save")}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0 font-semibold space-y-1.5">
                          {card.cardType === "image_occlusion" &&
                            card.occlusionData && (
                              <ImageOcclusionView
                                data={card.occlusionData}
                                flipped={false}
                                compact
                              />
                            )}
                          <div>
                            {card.cardType === "image_occlusion" && (
                              <span
                                className="mr-1.5 inline-block rounded px-1 py-0.5 text-[9px] font-bold uppercase align-middle"
                                style={{
                                  backgroundColor: "rgba(234, 88, 12, 0.14)",
                                  color: "#c2410c",
                                }}
                              >
                                Occlusion
                              </span>
                            )}
                            {isCloze && (
                              <span
                                className="mr-1.5 inline-block rounded px-1 py-0.5 text-[9px] font-bold uppercase align-middle"
                                style={{
                                  backgroundColor: "var(--accent-soft)",
                                  color: "var(--accent)",
                                }}
                              >
                                Cloze
                              </span>
                            )}
                            <NoteMarkdown
                              content={
                                isCloze
                                  ? formatClozeBack(card.front)
                                  : card.front
                              }
                              onNavigate={onNavigate}
                              compact
                            />
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(card.id);
                              setEditFront(card.front);
                              setEditBack(card.back);
                            }}
                            className="p-0.5 cursor-pointer opacity-75 hover:opacity-100"
                            style={{ color: "var(--text-secondary)" }}
                            title={locale === "vi" ? "Sửa thẻ" : "Edit card"}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(card.id)}
                            className="p-0.5 cursor-pointer"
                            style={{ color: "var(--danger)" }}
                            title={t("delete")}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <div style={{ color: "var(--text-secondary)" }}>
                        <NoteMarkdown
                          content={card.back}
                          onNavigate={onNavigate}
                          compact
                        />
                      </div>
                      <div
                        className="flex items-center justify-between pt-1 text-[10px]"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <span className="flex items-center gap-1.5 flex-wrap">
                          <span>
                            {card.isDue
                              ? locale === "vi"
                                ? "Đến hạn ôn"
                                : "Due now"
                              : `Reps: ${card.reps}`}
                            {card.lapses > 0 ? ` · Lapses: ${card.lapses}` : ""}
                          </span>
                          {card.lapses >= 2 && card.cardType !== "image_occlusion" && (
                            <button
                              type="button"
                              disabled={rewritingId === card.id}
                              onClick={() => void handleRewriteLeech(card)}
                              className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer hover:opacity-85 disabled:opacity-50"
                              style={{
                                backgroundColor: "var(--danger-soft)",
                                color: "var(--danger)",
                              }}
                              title={
                                locale === "vi"
                                  ? "Thẻ hay quên (Leech) — nhờ AI viết lại dễ nhớ hơn"
                                  : "Leech card — ask AI to rewrite more clearly"
                              }
                            >
                              {rewritingId === card.id ? (
                                <Loader2 className="h-2.5 w-2.5 animate-spin" />
                              ) : (
                                <Sparkles className="h-2.5 w-2.5" />
                              )}
                              <span>
                                {locale === "vi"
                                  ? "Leech · AI viết lại"
                                  : "Leech · AI Rewrite"}
                              </span>
                            </button>
                          )}
                        </span>
                        {onNavigate && (
                          <button
                            type="button"
                            onClick={() => onNavigate(card.unitIndex)}
                            className="inline-flex items-center gap-0.5 cursor-pointer"
                            style={{ color: "var(--accent)" }}
                          >
                            <MapPin className="h-2.5 w-2.5" />
                            <span>{card.unitLabel}</span>
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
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
