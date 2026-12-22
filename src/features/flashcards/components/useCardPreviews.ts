"use client";

import type { DraftCard } from "../types";

interface UseCardPreviewsArgs {
  setGenerating: React.Dispatch<React.SetStateAction<boolean>>;
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  setDrafts: React.Dispatch<React.SetStateAction<DraftCard[]>>;
  documentId: string;
  aiSource: 'highlights' | 'range' | 'unit' | 'notes';
  currentUnit: number;
  aiStartUnit: number;
  aiEndUnit: number;
  aiStyle: 'mixed' | 'qa' | 'cloze';
  aiCount: number;
  locale: "vi" | "en";
  drafts: DraftCard[];
  setSavingDrafts: React.Dispatch<React.SetStateAction<boolean>>;
  setShowAiPanel: React.Dispatch<React.SetStateAction<boolean>>;
  loadCards: () => Promise<void>;
}

export function useCardPreviews({
  setGenerating, setErrorMsg, setDrafts, documentId, aiSource, currentUnit, aiStartUnit,
  aiEndUnit, aiStyle, aiCount, locale, drafts, setSavingDrafts, setShowAiPanel, loadCards,
}: UseCardPreviewsArgs) {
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

  return { handleAiPreviewGenerate, handleSaveSelectedDrafts };
}
