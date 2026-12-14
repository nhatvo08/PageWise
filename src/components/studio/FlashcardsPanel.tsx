"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Plus,
  Sparkles,
  Trash2,
  Download,
  Loader2,
  RotateCw,
  CheckCircle2,
  MapPin,
  AlertCircle,
  Lightbulb,
  Check,
  MessageSquare,
  Brain,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import {
  formatClozeBack,
  formatClozeFront,
  hasClozeSyntax,
} from "@/lib/learning/cloze";
import type { FsrsRatingKey } from "@/lib/learning/fsrs";
import type { FlashcardType } from "@/components/viewer/types";

export interface FlashcardItem {
  id: string;
  documentId: string;
  documentTitle?: string;
  front: string;
  back: string;
  cardType?: FlashcardType;
  unitIndex: number;
  unitLabel: string;
  reps: number;
  lapses: number;
  state: number;
  dueAt: number;
  isDue: boolean;
  nextIntervals: Record<FsrsRatingKey, string>;
}

interface DraftCard {
  front: string;
  back: string;
  cardType: FlashcardType;
  unitIndex: number;
  unitLabel: string;
  isDuplicate: boolean;
  selected: boolean;
}

export interface PrefillFlashcard {
  front: string;
  back: string;
  unitIndex: number;
  unitLabel?: string;
  nonce: number;
}

interface FlashcardsPanelProps {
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

  // Smart AI Generator + Preview state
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

  // Review session state
  const [reviewing, setReviewing] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [submittingRating, setSubmittingRating] = useState(false);

  // Review AI Assist state
  const [typedRecall, setTypedRecall] = useState("");
  const [assistLoading, setAssistLoading] = useState<"hint" | "grade_recall" | null>(null);
  const [aiHint, setAiHint] = useState<{ hint: string; mnemonic: string } | null>(null);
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
    loadCards();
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
      if (!res.ok) throw new Error(data.error || "Failed to generate flashcards");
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
  const isClozeReview =
    activeReviewCard &&
    (activeReviewCard.cardType === "cloze" ||
      hasClozeSyntax(activeReviewCard.front));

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

  const selectedDraftCount = drafts.filter((d) => d.selected).length;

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

        {/* Smart AI Generator + Preview Panel */}
        {showAiPanel && (
          <div
            className="rounded-xl border p-3.5 space-y-3"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--accent)",
            }}
          >
            <div className="flex items-center justify-between">
              <span
                className="text-xs font-semibold flex items-center gap-1.5"
                style={{ color: "var(--accent)" }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {locale === "vi"
                    ? "Sinh thẻ thông minh (Xem trước & Chọn lọc)"
                    : "Smart AI Flashcard Generator (Preview & Select)"}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setShowAiPanel(false)}
                className="p-0.5 cursor-pointer opacity-70 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <select
                value={aiSource}
                onChange={(e) =>
                  setAiSource(
                    e.target.value as "unit" | "range" | "highlights" | "notes"
                  )
                }
                className="rounded-lg border px-2 py-1 outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <option value="unit">
                  {locale === "vi"
                    ? `Mục hiện tại (${currentUnit})`
                    : `Current unit (${currentUnit})`}
                </option>
                {totalUnits > 1 && (
                  <option value="range">
                    {locale === "vi" ? "Khoảng mục A→B" : "Unit range A→B"}
                  </option>
                )}
                <option value="highlights">
                  {locale === "vi" ? "Từ Highlights" : "From Highlights"}
                </option>
                <option value="notes">
                  {locale === "vi" ? "Từ Ghi chú" : "From Notes"}
                </option>
              </select>

              <select
                value={aiStyle}
                onChange={(e) =>
                  setAiStyle(e.target.value as "mixed" | "qa" | "cloze")
                }
                className="rounded-lg border px-2 py-1 outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <option value="mixed">
                  {locale === "vi" ? "Hỗn hợp (Q&A + Cloze)" : "Mixed (Q&A + Cloze)"}
                </option>
                <option value="qa">Q&A</option>
                <option value="cloze">
                  {locale === "vi" ? "Cloze điền khuyết" : "Cloze Deletion"}
                </option>
              </select>

              <select
                value={aiCount}
                onChange={(e) => setAiCount(Number(e.target.value))}
                className="rounded-lg border px-2 py-1 outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {[3, 5, 8].map((n) => (
                  <option key={n} value={n}>
                    {n} {t("cardsCount")}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={generating}
                onClick={handleAiPreviewGenerate}
                className="ml-auto inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                {generating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>{locale === "vi" ? "Tạo bản xem trước" : "Preview Drafts"}</span>
              </button>
            </div>

            {aiSource === "range" && totalUnits > 1 && (
              <div className="flex items-center gap-2 text-xs">
                <span style={{ color: "var(--text-muted)" }}>
                  {locale === "vi" ? "Từ mục:" : "From:"}
                </span>
                <input
                  type="number"
                  min={1}
                  max={totalUnits}
                  value={aiStartUnit}
                  onChange={(e) =>
                    setAiStartUnit(
                      Math.max(1, Math.min(totalUnits, Number(e.target.value) || 1))
                    )
                  }
                  className="w-16 rounded-md border px-2 py-0.5 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
                <span>→</span>
                <input
                  type="number"
                  min={aiStartUnit}
                  max={totalUnits}
                  value={aiEndUnit}
                  onChange={(e) =>
                    setAiEndUnit(
                      Math.max(
                        aiStartUnit,
                        Math.min(totalUnits, Number(e.target.value) || aiStartUnit)
                      )
                    )
                  }
                  className="w-16 rounded-md border px-2 py-0.5 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
              </div>
            )}

            {/* Draft Review List */}
            {drafts.length > 0 && (
              <div className="space-y-2 pt-2 border-t" style={{ borderColor: "var(--border-subtle)" }}>
                <div className="flex items-center justify-between text-[11px]">
                  <span style={{ color: "var(--text-secondary)" }}>
                    {locale === "vi"
                      ? `Chọn & chỉnh sửa thẻ muốn lưu (${selectedDraftCount}/${drafts.length}):`
                      : `Review & edit cards to save (${selectedDraftCount}/${drafts.length}):`}
                  </span>
                  <button
                    type="button"
                    disabled={savingDrafts || selectedDraftCount === 0}
                    onClick={handleSaveSelectedDrafts}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer disabled:opacity-45"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-foreground)",
                    }}
                  >
                    {savingDrafts ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Check className="h-3 w-3" />
                    )}
                    <span>
                      {locale === "vi"
                        ? `Lưu ${selectedDraftCount} thẻ`
                        : `Save ${selectedDraftCount} cards`}
                    </span>
                  </button>
                </div>

                {drafts.map((draft, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border p-2.5 space-y-1.5 text-xs"
                    style={{
                      backgroundColor: "var(--bg-primary)",
                      borderColor: draft.selected
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                      opacity: draft.selected ? 1 : 0.6,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
                        <input
                          type="checkbox"
                          checked={draft.selected}
                          onChange={(e) =>
                            setDrafts((prev) =>
                              prev.map((d, i) =>
                                i === idx ? { ...d, selected: e.target.checked } : d
                              )
                            )
                          }
                          className="accent-[var(--accent)]"
                        />
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase"
                          style={{
                            backgroundColor: "var(--accent-soft)",
                            color: "var(--accent)",
                          }}
                        >
                          {draft.cardType === "cloze" ? "Cloze" : "Q&A"}
                        </span>
                        <span
                          className="text-[10px]"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {draft.unitLabel}
                        </span>
                      </label>
                      {draft.isDuplicate && (
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                          style={{
                            backgroundColor: "var(--danger-soft)",
                            color: "var(--danger)",
                          }}
                        >
                          {locale === "vi" ? "Có thể trùng thẻ cũ" : "Possible duplicate"}
                        </span>
                      )}
                    </div>
                    <input
                      value={draft.front}
                      onChange={(e) =>
                        setDrafts((prev) =>
                          prev.map((d, i) =>
                            i === idx ? { ...d, front: e.target.value } : d
                          )
                        )
                      }
                      className="w-full rounded border px-2 py-1 text-xs font-semibold outline-none"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-subtle)",
                      }}
                    />
                    <textarea
                      rows={2}
                      value={draft.back}
                      onChange={(e) =>
                        setDrafts((prev) =>
                          prev.map((d, i) =>
                            i === idx ? { ...d, back: e.target.value } : d
                          )
                        )
                      }
                      className="w-full rounded border px-2 py-1 text-xs outline-none"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-subtle)",
                      }}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Manual Creation Form */}
        {showForm && (
          <form
            onSubmit={handleCreate}
            className="rounded-xl border p-3.5 space-y-3"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
            }}
          >
            <div className="flex items-center gap-2 text-xs">
              {(["qa", "cloze"] as const).map((ct) => (
                <button
                  key={ct}
                  type="button"
                  onClick={() => setCardType(ct)}
                  className="rounded-md border px-2 py-0.5 font-medium cursor-pointer"
                  style={{
                    backgroundColor:
                      cardType === ct ? "var(--accent-soft)" : "var(--bg-primary)",
                    borderColor:
                      cardType === ct ? "var(--accent)" : "var(--border-subtle)",
                    color:
                      cardType === ct ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  {ct === "cloze"
                    ? locale === "vi"
                      ? "Cloze {{c1::từ}}"
                      : "Cloze {{c1::term}}"
                    : "Q&A"}
                </button>
              ))}
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">
                {t("frontLabel")}
              </label>
              <textarea
                required
                rows={2}
                value={front}
                onChange={(e) => setFront(e.target.value)}
                placeholder={
                  cardType === "cloze"
                    ? "VD: Thuật toán {{c1::FSRS}} tối ưu lịch ôn tập giãn cách."
                    : ""
                }
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">
                {t("backLabel")}
              </label>
              <textarea
                required
                rows={3}
                value={back}
                onChange={(e) => setBack(e.target.value)}
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg border px-3 py-1 text-xs cursor-pointer"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                {t("cancel")}
              </button>
              <button
                type="submit"
                className="rounded-lg px-3 py-1 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                {t("save")}
              </button>
            </div>
          </form>
        )}

        {/* Active Recall Review Session */}
        {reviewing ? (
          activeReviewCard ? (
            <div
              className="rounded-2xl border p-4 space-y-4 shadow-xs"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-strong)",
              }}
            >
              <div
                className="flex items-center justify-between text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                <span className="flex items-center gap-1.5">
                  <span>
                    FSRS · {dueCards.length} {t("dueCount")}
                  </span>
                  {isClozeReview && (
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
                </span>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate(activeReviewCard.unitIndex)}
                    className="inline-flex items-center gap-1 cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    <MapPin className="h-3 w-3" />
                    <span>{activeReviewCard.unitLabel}</span>
                  </button>
                )}
              </div>

              <div className="min-h-[110px] flex flex-col justify-center space-y-3">
                <div className="text-sm font-semibold leading-snug">
                  <NoteMarkdown
                    content={
                      isClozeReview
                        ? flipped
                          ? formatClozeBack(activeReviewCard.front)
                          : formatClozeFront(activeReviewCard.front)
                        : activeReviewCard.front
                    }
                    onNavigate={onNavigate}
                  />
                </div>

                {/* AI Hint / Mnemonic Box */}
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
                    <p>{aiHint.hint}</p>
                    {aiHint.mnemonic && (
                      <p
                        className="italic text-[11px]"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        💡 {aiHint.mnemonic}
                      </p>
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
                    <NoteMarkdown
                      content={activeReviewCard.back}
                      onNavigate={onNavigate}
                    />
                  </div>
                )}

                {/* AI Typed Recall Evaluation */}
                {recallEval && (
                  <div
                    className="rounded-xl border p-2.5 text-xs space-y-1"
                    style={{
                      backgroundColor:
                        recallEval.score >= 0.7
                          ? "var(--accent-soft)"
                          : "var(--danger-soft)",
                      borderColor:
                        recallEval.score >= 0.7
                          ? "var(--accent)"
                          : "var(--danger)",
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
                    <p style={{ color: "var(--text-primary)" }}>
                      {recallEval.feedback}
                    </p>
                  </div>
                )}
              </div>

              {!flipped ? (
                <div className="space-y-2.5">
                  <textarea
                    rows={2}
                    value={typedRecall}
                    onChange={(e) => setTypedRecall(e.target.value)}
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
                      onClick={() => handleAiAssist("hint")}
                      className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-medium cursor-pointer disabled:opacity-50"
                      style={{
                        backgroundColor: "var(--bg-primary)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      {assistLoading === "hint" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Lightbulb className="h-3.5 w-3.5" />
                      )}
                      <span>{locale === "vi" ? "Gợi ý AI" : "AI Hint"}</span>
                    </button>

                    {typedRecall.trim() && (
                      <button
                        type="button"
                        disabled={assistLoading !== null}
                        onClick={() => handleAiAssist("grade_recall")}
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
                      onClick={() => setFlipped(true)}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl py-2 px-3 text-xs font-semibold cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-foreground)",
                      }}
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                      <span>{t("showAnswer")}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-4 gap-2">
                    {(
                      [
                        { key: "again", label: t("rateAgain"), color: "#dc2626" },
                        { key: "hard", label: t("rateHard"), color: "#d97706" },
                        { key: "good", label: t("rateGood"), color: "#16a34a" },
                        { key: "easy", label: t("rateEasy"), color: "#2563eb" },
                      ] as const
                    ).map((btn) => {
                      const recommended =
                        recallEval?.suggestedRating === btn.key;
                      return (
                        <button
                          key={btn.key}
                          type="button"
                          disabled={submittingRating}
                          onClick={() => handleRate(btn.key)}
                          className="rounded-xl border py-2 px-1 text-center cursor-pointer transition-all hover:opacity-85"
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
                            {activeReviewCard.nextIntervals?.[btn.key]}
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
                            ? `Mình đang ôn thẻ Flashcard này (${activeReviewCard.unitLabel}) nhưng muốn hiểu bản chất sâu hơn:\n- **Mặt trước:** ${activeReviewCard.front}\n- **Mặt sau:** ${activeReviewCard.back}\n\nHãy giải thích rõ mối liên hệ với tài liệu và cho 1 ví dụ dễ nhớ.`
                            : `I'm reviewing this flashcard (${activeReviewCard.unitLabel}) and want deeper understanding:\n- **Front:** ${activeReviewCard.front}\n- **Back:** ${activeReviewCard.back}\n\nExplain how it connects to the document and give a memorable example.`;
                        onAskTutor(prompt, activeReviewCard.unitIndex);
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
          ) : (
            <div className="py-10 text-center space-y-2">
              <CheckCircle2
                className="mx-auto h-8 w-8"
                style={{ color: "var(--accent)" }}
              />
              <p className="text-sm font-medium">{t("allCaughtUp")}</p>
            </div>
          )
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
                      onClick={() => handleDelete(card.id)}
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
