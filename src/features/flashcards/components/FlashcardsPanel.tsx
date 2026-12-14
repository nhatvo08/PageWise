"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Plus,
  Sparkles,
  Trash2,
  Download,
  Loader2,
  MapPin,
  AlertCircle,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import { formatClozeBack, hasClozeSyntax } from "@/lib/learning/cloze";
import type { FsrsRatingKey } from "@/lib/learning/fsrs";
import type { FlashcardType } from "@/contracts";
import type { DraftCard, FlashcardItem, PrefillFlashcard } from "../types";
import { FlashcardAiGenerator } from "./FlashcardAiGenerator";
import { FlashcardManualForm } from "./FlashcardManualForm";
import { FlashcardReviewSession } from "./FlashcardReviewSession";

export interface FlashcardsPanelProps {
  documentId: string;
  currentUnit: number;
  totalUnits?: number;
  prefill?: PrefillFlashcard | null;
  startReviewNonce?: number;
  onNavigate?: (unitIndex: number) => void;
  onAskTutor?: (prompt: string, unitIndex: number) => void;
}

export function FlashcardsPanel({
  documentId,
  currentUnit,
  totalUnits = 1,
  prefill,
  startReviewNonce = 0,
  onNavigate,
  onAskTutor,
}: FlashcardsPanelProps) {
  const { t, locale } = useApp();
  const [cards, setCards] = useState<FlashcardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [cardType, setCardType] = useState<FlashcardType>("qa");
  const [unitIndex, setUnitIndex] = useState(currentUnit);

  const [showAiPanel, setShowAiPanel] = useState(false);
  const [aiSource, setAiSource] = useState<
    "unit" | "range" | "highlights" | "notes"
  >("unit");
  const [aiStartUnit, setAiStartUnit] = useState(currentUnit);
  const [aiEndUnit, setAiEndUnit] = useState(
    Math.min(totalUnits, currentUnit + 2)
  );
  const [aiStyle, setAiStyle] = useState<"mixed" | "qa" | "cloze">("mixed");
  const [aiCount, setAiCount] = useState(5);
  const [generating, setGenerating] = useState(false);
  const [drafts, setDrafts] = useState<DraftCard[]>([]);
  const [savingDrafts, setSavingDrafts] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [reviewing, setReviewing] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [submittingRating, setSubmittingRating] = useState(false);

  const [typedRecall, setTypedRecall] = useState("");
  const [assistLoading, setAssistLoading] = useState<
    "hint" | "grade_recall" | null
  >(null);
  const [aiHint, setAiHint] = useState<{
    hint: string;
    mnemonic: string;
  } | null>(null);
  const [recallEval, setRecallEval] = useState<{
    score: number;
    suggestedRating: FsrsRatingKey;
    feedback: string;
  } | null>(null);

  const loadCards = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/flashcards?documentId=${documentId}`);
      if (res.ok) {
        const data = await res.json();
        setCards(data.flashcards || []);
      }
    } finally {
      setLoading(false);
    }
  }, [documentId]);

  useEffect(() => {
    void loadCards();
  }, [loadCards]);

  useEffect(() => {
    setAiStartUnit(currentUnit);
    setAiEndUnit(Math.min(totalUnits, currentUnit + 2));
  }, [currentUnit, totalUnits]);

  useEffect(() => {
    if (startReviewNonce > 0) {
      setReviewing(true);
      setShowForm(false);
      setShowAiPanel(false);
      setFlipped(false);
    }
  }, [startReviewNonce]);

  useEffect(() => {
    if (prefill) {
      setFront(prefill.front);
      setBack(prefill.back);
      setCardType(hasClozeSyntax(prefill.front) ? "cloze" : "qa");
      setUnitIndex(prefill.unitIndex || currentUnit);
      setShowForm(true);
      setShowAiPanel(false);
      setReviewing(false);
    }
  }, [prefill, currentUnit]);

  const resetReviewAssist = () => {
    setTypedRecall("");
    setAiHint(null);
    setRecallEval(null);
    setAssistLoading(null);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!front.trim() || !back.trim()) return;
    setErrorMsg(null);
    const res = await fetch("/api/flashcards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        documentId,
        front: front.trim(),
        back: back.trim(),
        cardType,
        unitIndex,
        unitLabel: `Mục ${unitIndex}`,
      }),
    });
    if (res.ok) {
      setFront("");
      setBack("");
      setCardType("qa");
      setShowForm(false);
      await loadCards();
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
      const data = await res.json();
      if (!res.ok)
        throw new Error(data.error || "Failed to generate flashcards");
      const list: DraftCard[] = (data.drafts || []).map(
        (d: Omit<DraftCard, "selected">) => ({
          ...d,
          selected: !d.isDuplicate,
        })
      );
      setDrafts(list);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Generation failed");
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveSelectedDrafts = async () => {
    const chosen = drafts.filter(
      (d) => d.selected && d.front.trim() && d.back.trim()
    );
    if (chosen.length === 0) return;
    setSavingDrafts(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "batch-create",
          documentId,
          cards: chosen.map((c) => ({
            front: c.front,
            back: c.back,
            cardType: c.cardType,
            unitIndex: c.unitIndex,
            unitLabel: c.unitLabel,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      setDrafts([]);
      setShowAiPanel(false);
      await loadCards();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save drafts");
    } finally {
      setSavingDrafts(false);
    }
  };

  const handleDelete = async (id: string) => {
    setCards((prev) => prev.filter((c) => c.id !== id));
    await fetch(`/api/flashcards/${id}`, { method: "DELETE" });
  };

  const dueCards = cards.filter((c) => c.isDue);
  const activeReviewCard = dueCards[0] || null;
  const isClozeReview = Boolean(
    activeReviewCard &&
      (activeReviewCard.cardType === "cloze" ||
        hasClozeSyntax(activeReviewCard.front))
  );

  const handleRate = async (rating: FsrsRatingKey) => {
    if (!activeReviewCard || submittingRating) return;
    setSubmittingRating(true);
    try {
      const res = await fetch(`/api/flashcards/${activeReviewCard.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating }),
      });
      setFlipped(false);
      resetReviewAssist();
      if (res.ok) {
        const data = await res.json();
        if (data.flashcard) {
          const now = Date.now();
          setCards((prev) =>
            prev.map((c) =>
              c.id === activeReviewCard.id
                ? {
                    ...c,
                    ...data.flashcard,
                    isDue: data.flashcard.dueAt <= now,
                  }
                : c
            )
          );
          return;
        }
      }
      await loadCards();
    } finally {
      setSubmittingRating(false);
    }
  };

  const handleAiAssist = async (action: "hint" | "grade_recall") => {
    if (!activeReviewCard) return;
    setAssistLoading(action);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/flashcards/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          front: activeReviewCard.front,
          back: activeReviewCard.back,
          cardType: isClozeReview ? "cloze" : "qa",
          userAnswer: typedRecall,
          locale,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "AI assist failed");
      if (action === "hint") {
        setAiHint({ hint: data.hint || "", mnemonic: data.mnemonic || "" });
      } else {
        setRecallEval({
          score: data.score ?? 0,
          suggestedRating: data.suggestedRating || "good",
          feedback: data.feedback || "",
        });
        setFlipped(true);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "AI assist failed");
    } finally {
      setAssistLoading(null);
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
        </div>

        <div className="flex items-center gap-1.5">
          {dueCards.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setReviewing((r) => !r);
                setFlipped(false);
                resetReviewAssist();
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
                : `${t("reviewNow")} (${dueCards.length})`}
            </button>
          )}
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
            <span>Anki</span>
          </a>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {errorMsg && (
          <div
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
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
            onStartUnitChange={setAiStartUnit}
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
            dueCount={dueCards.length}
            card={activeReviewCard}
            flipped={flipped}
            submittingRating={submittingRating}
            typedRecall={typedRecall}
            assistLoading={assistLoading}
            aiHint={aiHint}
            recallEval={recallEval}
            onTypedRecallChange={setTypedRecall}
            onFlip={() => setFlipped(true)}
            onRate={(rating) => void handleRate(rating)}
            onAiAssist={(action) => void handleAiAssist(action)}
            onNavigate={onNavigate}
            onAskTutor={onAskTutor}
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
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0 font-semibold">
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
                          isCloze ? formatClozeBack(card.front) : card.front
                        }
                        onNavigate={onNavigate}
                        compact
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDelete(card.id)}
                      className="p-0.5 shrink-0 cursor-pointer"
                      style={{ color: "var(--danger)" }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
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
                    <span>
                      {card.isDue ? "Due now" : `Reps: ${card.reps}`}
                      {card.lapses > 0 ? ` · Lapses: ${card.lapses}` : ""}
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
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
