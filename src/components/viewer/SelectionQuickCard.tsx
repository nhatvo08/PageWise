"use client";

import { useEffect, useState, useRef } from "react";
import {
  X, Sparkles, FileText, Languages, Layers, MessageSquare, Pin, PinOff, Maximize2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { NoteItem, TextSelectionInfo } from "./types";
import { QuickAiCardBody, type GeneratedQuickCard, type QuickAskTurn } from "./QuickAiCardBody";
import { useFloatingCardLayout } from "./useFloatingCardLayout";
import { useQuickAiSettings } from "./useQuickAiSettings";
import { useQuickActions } from "./useQuickActions";
import { SelectionCardHeader } from "./SelectionCardHeader";
import { SelectionCardFooter } from "./SelectionCardFooter";

export type QuickCardAction =
  | "explain"
  | "summarize"
  | "translate"
  | "ask"
  | "flashcard";

interface SelectionQuickCardProps {
  documentId: string;
  selection: TextSelectionInfo | null;
  action: QuickCardAction | null;
  pinned?: boolean;
  cascadeIndex?: number;
  zIndex?: number;
  onFocus?: () => void;
  onTogglePin?: () => void;
  onClose: () => void;
  onContinueInChat: (selection: TextSelectionInfo, prompt: string) => void;
  onSaveToNote?: (payload: {
    title: string;
    content: string;
    unitIndex: number | null;
    sourceType: "ai_chat";
  }) => Promise<NoteItem | null>;
  onFlashcardSaved?: () => void;
}

const ACTION_NAMES: Record<QuickCardAction, { vi: string; en: string }> = {
  explain: { vi: "Giải thích", en: "Explanation" },
  summarize: { vi: "Tóm tắt", en: "Summary" },
  translate: { vi: "Bản dịch", en: "Translation" },
  ask: { vi: "Hỏi AI", en: "Ask AI" },
  flashcard: { vi: "Flashcards", en: "Flashcards" },
};

function formatQuickExportText(
  effectiveAction: QuickCardAction,
  cards: GeneratedQuickCard[],
  askHistory: QuickAskTurn[],
  content: string
): string {
  if (effectiveAction === "flashcard") {
    return cards.map((c) => `Q: ${c.front}\nA: ${c.back}`).join("\n\n");
  }
  if (effectiveAction === "ask") {
    return askHistory
      .map((m) => `${m.role === "user" ? "Q" : "A"}: ${m.content}`)
      .join("\n\n");
  }
  return content;
}

function MinimizedQuickCard({
  layout,
  zIndex,
  cardBg,
  pinned,
  bgBlur,
  selection,
  locale,
  startDrag,
  onFocus,
  onTogglePin,
  onExpand,
  onClose,
}: {
  layout: { x: number; y: number };
  zIndex: number;
  cardBg: string;
  pinned: boolean;
  bgBlur: boolean;
  selection: TextSelectionInfo;
  locale: "vi" | "en";
  startDrag: (e: React.PointerEvent<HTMLDivElement>) => void;
  onFocus?: () => void;
  onTogglePin?: () => void;
  onExpand: () => void;
  onClose: () => void;
}) {
  return (
    <div
      data-selection-popover="true"
      onMouseDown={(e) => {
        e.stopPropagation();
        onFocus?.();
      }}
      onPointerDown={startDrag}
      className="fixed flex items-center gap-2 rounded-full border px-3 py-1.5 shadow-lg cursor-grab active:cursor-grabbing select-none"
      style={{
        top: `${layout.y}px`,
        left: `${layout.x}px`,
        zIndex,
        backgroundColor: cardBg,
        borderColor: pinned ? "var(--accent)" : "var(--border-strong)",
        backdropFilter: bgBlur ? "blur(12px)" : undefined,
      }}
    >
      <Sparkles className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
      <span className="max-w-[160px] truncate text-xs font-medium">
        {selection.unitLabel} · “{selection.text.slice(0, 28)}”
      </span>
      {onTogglePin && (
        <button
          type="button"
          onClick={onTogglePin}
          className="rounded p-0.5 cursor-pointer hover:opacity-75"
          style={{ color: pinned ? "var(--accent)" : "var(--text-muted)" }}
          title={pinned ? (locale === "vi" ? "Bỏ ghim" : "Unpin") : (locale === "vi" ? "Ghim" : "Pin")}
        >
          {pinned ? <PinOff className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
        </button>
      )}
      <button
        type="button"
        onClick={onExpand}
        className="rounded p-0.5 cursor-pointer hover:opacity-75"
        style={{ color: "var(--text-secondary)" }}
        title={locale === "vi" ? "Mở rộng" : "Expand"}
      >
        <Maximize2 className="h-3 w-3" />
      </button>
      <button
        type="button"
        onClick={onClose}
        className="rounded p-0.5 cursor-pointer hover:opacity-75"
        style={{ color: "var(--text-muted)" }}
        title={locale === "vi" ? "Đóng" : "Close"}
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}

export function SelectionQuickCard({
  documentId,
  selection,
  action,
  pinned = false,
  cascadeIndex = 0,
  zIndex = 50,
  onFocus,
  onTogglePin,
  onClose,
  onContinueInChat,
  onSaveToNote,
  onFlashcardSaved,
}: SelectionQuickCardProps) {
  const { t, locale } = useApp();
  const quickSettings = useQuickAiSettings();
  const { layout, startDrag, startResize } = useFloatingCardLayout({
    anchorRect: selection?.rect ?? null,
    cascadeIndex,
  });

  const [minimized, setMinimized] = useState(false);
  const [tabOverride, setTabOverride] = useState<{
    selection: TextSelectionInfo | null;
    action: QuickCardAction | null;
    tab: QuickCardAction;
  } | null>(null);
  const [content, setContent] = useState("");
  const [cards, setCards] = useState<GeneratedQuickCard[]>([]);
  const [askHistory, setAskHistory] = useState<QuickAskTurn[]>([]);
  const [askInput, setAskInput] = useState("");
  const [savedCardIndices, setSavedCardIndices] = useState<Set<number>>(
    new Set()
  );
  const [savingCardIdx, setSavingCardIdx] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedNote, setSavedNote] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const rafRef = useRef<number | null>(null);

  const effectiveAction: QuickCardAction =
    tabOverride &&
    tabOverride.selection === selection &&
    tabOverride.action === action
      ? tabOverride.tab
      : action || "explain";

  const { runQuickAction, handleSubmitAsk } = useQuickActions({
    rafRef, abortRef, setLoading, setErrorMsg, setContent, setCards, setSavedCardIndices,
    setSavedNote, documentId, locale, selection, askInput, loading, askHistory, setAskInput,
    setAskHistory,
  });

  useEffect(() => {
    setAskHistory([]);
    setAskInput("");
  }, [selection]);

  useEffect(() => {
    if (!selection || !action) return;
    if (effectiveAction === "ask") return;
    void runQuickAction(selection, effectiveAction);
    const cancelAction = () => {
      abortRef.current?.abort();
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
    return () => cancelAction();
  }, [selection, action, effectiveAction, runQuickAction]);

  // Only bind Escape if user explicitly enabled closeOnEscape in Settings
  useEffect(() => {
    if (!selection || !action || !quickSettings.closeOnEscape) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selection, action, onClose, quickSettings.closeOnEscape]);

  if (!selection || !action) return null;

  const handleSaveCard = async (card: GeneratedQuickCard, idx: number) => {
    setSavingCardIdx(idx);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          front: card.front,
          back: card.back,
          cardType: card.cardType,
          unitIndex: selection.unitIndex,
          unitLabel: selection.unitLabel,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to save flashcard");
      }
      setSavedCardIndices((prev) => new Set(prev).add(idx));
      onFlashcardSaved?.();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save flashcard"
      );
    } finally {
      setSavingCardIdx(null);
    }
  };

  const activeTextForExport = formatQuickExportText(
    effectiveAction,
    cards,
    askHistory,
    content
  );

  const handleSaveNote = async () => {
    if (!onSaveToNote || !activeTextForExport.trim()) return;
    const md = `> ${selection.text.slice(0, 400)}${selection.text.length > 400 ? "..." : ""}\n\n${activeTextForExport}`;
    const created = await onSaveToNote({
      title: `${ACTION_NAMES[effectiveAction][locale]} · ${selection.unitLabel}`,
      content: md,
      unitIndex: selection.unitIndex,
      sourceType: "ai_chat",
    });
    if (created) {
      setSavedNote(true);
      setTimeout(() => setSavedNote(false), 2200);
    }
  };

  const handleCopy = () => {
    if (!activeTextForExport) return;
    navigator.clipboard?.writeText(activeTextForExport).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const tabs: Array<{
    key: QuickCardAction;
    label: string;
    icon: typeof Sparkles;
  }> = [
    { key: "explain", label: t("actionExplain"), icon: Sparkles },
    { key: "summarize", label: t("actionSummarize"), icon: FileText },
    { key: "translate", label: t("actionTranslate"), icon: Languages },
    { key: "ask", label: t("actionAskAi"), icon: MessageSquare },
    { key: "flashcard", label: t("quickCardAiFlashcard"), icon: Layers },
  ];

  const cardBg = `color-mix(in srgb, var(--bg-elevated) ${quickSettings.bgOpacity}%, transparent)`;

  if (minimized) {
    return (
      <MinimizedQuickCard
        layout={layout}
        zIndex={zIndex}
        cardBg={cardBg}
        pinned={pinned}
        bgBlur={quickSettings.bgBlur}
        selection={selection}
        locale={locale}
        startDrag={startDrag}
        onFocus={onFocus}
        onTogglePin={onTogglePin}
        onExpand={() => setMinimized(false)}
        onClose={onClose}
      />
    );
  }

  return (
    <div
      data-selection-popover="true"
      onMouseDown={(e) => {
        e.stopPropagation();
        onFocus?.();
      }}
      className="fixed flex flex-col rounded-2xl border shadow-2xl overflow-hidden"
      style={{
        top: `${layout.y}px`,
        left: `${layout.x}px`,
        width: `${layout.width}px`,
        height: `${layout.height}px`,
        zIndex,
        backgroundColor: cardBg,
        borderColor: pinned ? "var(--accent)" : "var(--border-strong)",
        backdropFilter: quickSettings.bgBlur ? "blur(12px)" : undefined,
      }}
    >
      {/* Draggable Header */}
      <SelectionCardHeader {...{
        startDrag, tabs, effectiveAction, setTabOverride, selection, action, onTogglePin,
        pinned, locale, setMinimized, onClose,
      }} />

      {/* Selected quote preview */}
      <div
        className="border-b px-3 py-1.5 text-[11px] italic line-clamp-2 shrink-0"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
      >
        “{selection.text}” ·{" "}
        <span className="not-italic font-medium">{selection.unitLabel}</span>
      </div>

      <QuickAiCardBody
        effectiveAction={effectiveAction}
        content={content}
        cards={cards}
        savedCardIndices={savedCardIndices}
        savingCardIdx={savingCardIdx}
        askHistory={askHistory}
        askInput={askInput}
        loading={loading}
        errorMsg={errorMsg}
        fontSize={quickSettings.fontSize}
        onSaveCard={handleSaveCard}
        onAskInputChange={setAskInput}
        onSubmitAsk={() => void handleSubmitAsk()}
      />

      {/* Footer Actions */}
      <SelectionCardFooter {...{
        handleCopy, activeTextForExport, copied, t, onSaveToNote, effectiveAction,
        handleSaveNote, savedNote, locale, selection, onContinueInChat, onClose, startResize,
      }} />
    </div>
  );
}
