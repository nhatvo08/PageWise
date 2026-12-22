"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import Link from "next/link";
import {
  X,
  Sparkles,
  FileText,
  Languages,
  Layers,
  MessageSquare,
  StickyNote,
  Copy,
  Check,
  Pin,
  PinOff,
  Minus,
  Maximize2,
  Settings,
  GripHorizontal,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { NoteItem, TextSelectionInfo } from "./types";
import {
  QuickAiCardBody,
  type GeneratedQuickCard,
  type QuickAskTurn,
} from "./QuickAiCardBody";
import { useFloatingCardLayout } from "./useFloatingCardLayout";
import { useQuickAiSettings } from "./useQuickAiSettings";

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

  const streamResponse = useCallback(
    async (
      res: Response,
      ctrl: AbortController,
      onChunk: (fullText: string) => void
    ) => {
      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      const flush = () => {
        rafRef.current = null;
        if (abortRef.current === ctrl) onChunk(acc);
      };
      if (reader) {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          acc += decoder.decode(value, { stream: true });
          if (rafRef.current === null) {
            rafRef.current = requestAnimationFrame(flush);
          }
        }
        const tail = decoder.decode();
        if (tail) acc += tail;
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        flush();
      }
      return acc;
    },
    []
  );

  const runQuickAction = useCallback(
    async (sel: TextSelectionInfo, act: QuickCardAction) => {
      if (act === "ask") return;
      abortRef.current?.abort();
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }

      const ctrl = new AbortController();
      abortRef.current = ctrl;

      setLoading(true);
      setErrorMsg(null);
      setContent("");
      setCards([]);
      setSavedCardIndices(new Set());
      setSavedNote(false);

      try {
        const res = await fetch("/api/ai/quick", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ctrl.signal,
          body: JSON.stringify({
            documentId,
            action: act,
            selectedText: sel.text,
            unitIndex: sel.unitIndex,
            unitLabel: sel.unitLabel,
            locale,
          }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || `HTTP ${res.status}`);
        }
        if (act === "flashcard") {
          const data = await res.json();
          if (abortRef.current === ctrl) setCards(data.cards || []);
        } else {
          await streamResponse(res, ctrl, (text) => setContent(text));
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        if (abortRef.current === ctrl) {
          setErrorMsg(
            err instanceof Error ? err.message : "Quick AI request failed"
          );
        }
      } finally {
        if (abortRef.current === ctrl) setLoading(false);
      }
    },
    [documentId, locale, streamResponse]
  );

  const handleSubmitAsk = useCallback(async () => {
    if (!selection) return;
    const question = askInput.trim();
    if (!question || loading) return;

    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    const priorHistory = askHistory;
    setAskInput("");
    setErrorMsg(null);
    setLoading(true);
    setAskHistory([
      ...priorHistory,
      { role: "user", content: question },
      { role: "assistant", content: "" },
    ]);

    try {
      const res = await fetch("/api/ai/quick", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ctrl.signal,
        body: JSON.stringify({
          documentId,
          action: "ask",
          selectedText: selection.text,
          question,
          history: priorHistory,
          unitIndex: selection.unitIndex,
          unitLabel: selection.unitLabel,
          locale,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }
      await streamResponse(res, ctrl, (text) => {
        setAskHistory((prev) => {
          const next = [...prev];
          if (next.length > 0 && next[next.length - 1].role === "assistant") {
            next[next.length - 1] = { role: "assistant", content: text };
          }
          return next;
        });
      });
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return;
      if (abortRef.current === ctrl) {
        setErrorMsg(
          err instanceof Error ? err.message : "Quick AI request failed"
        );
      }
    } finally {
      if (abortRef.current === ctrl) setLoading(false);
    }
  }, [askHistory, askInput, documentId, loading, locale, selection, streamResponse]);

  useEffect(() => {
    setAskHistory([]);
    setAskInput("");
  }, [selection]);

  useEffect(() => {
    if (!selection || !action) return;
    if (effectiveAction === "ask") return;
    void runQuickAction(selection, effectiveAction);
    return () => {
      abortRef.current?.abort();
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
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

  const activeTextForExport =
    effectiveAction === "flashcard"
      ? cards.map((c) => `Q: ${c.front}\nA: ${c.back}`).join("\n\n")
      : effectiveAction === "ask"
        ? askHistory
            .map((m) => `${m.role === "user" ? "Q" : "A"}: ${m.content}`)
            .join("\n\n")
        : content;

  const handleSaveNote = async () => {
    if (!onSaveToNote || !activeTextForExport.trim()) return;
    const actionNames: Record<QuickCardAction, string> = {
      explain: locale === "vi" ? "Giải thích" : "Explanation",
      summarize: locale === "vi" ? "Tóm tắt" : "Summary",
      translate: locale === "vi" ? "Bản dịch" : "Translation",
      ask: locale === "vi" ? "Hỏi AI" : "Ask AI",
      flashcard: "Flashcards",
    };
    const md = `> ${selection.text.slice(0, 400)}${selection.text.length > 400 ? "..." : ""}\n\n${activeTextForExport}`;
    const created = await onSaveToNote({
      title: `${actionNames[effectiveAction]} · ${selection.unitLabel}`,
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
          backdropFilter: quickSettings.bgBlur ? "blur(12px)" : undefined,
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
          onClick={() => setMinimized(false)}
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
      <div
        onPointerDown={startDrag}
        className="flex items-center justify-between gap-1 border-b px-2 py-1.5 shrink-0 cursor-grab active:cursor-grabbing select-none"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-1 overflow-x-auto min-w-0">
          <GripHorizontal
            className="h-3.5 w-3.5 shrink-0 opacity-50"
            style={{ color: "var(--text-muted)" }}
          />
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = effectiveAction === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() =>
                  setTabOverride({ selection, action, tab: tab.key })
                }
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "transparent",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                <Icon className="h-3 w-3" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {onTogglePin && (
            <button
              type="button"
              onClick={onTogglePin}
              className="rounded-md p-1 cursor-pointer hover:opacity-75"
              style={{
                color: pinned ? "var(--accent)" : "var(--text-muted)",
                backgroundColor: pinned ? "var(--accent-soft)" : "transparent",
              }}
              title={
                pinned
                  ? locale === "vi"
                    ? "Bỏ ghim thẻ"
                    : "Unpin card"
                  : locale === "vi"
                    ? "Ghim thẻ (bôi đen mới sẽ mở thẻ khác)"
                    : "Pin card (new selection opens another card)"
              }
            >
              {pinned ? (
                <PinOff className="h-3.5 w-3.5" />
              ) : (
                <Pin className="h-3.5 w-3.5" />
              )}
            </button>
          )}
          <Link
            href="/settings?tab=quick-ai"
            className="rounded-md p-1 hover:opacity-75"
            style={{ color: "var(--text-muted)" }}
            title={
              locale === "vi" ? "Cài đặt AI Bôi đen" : "Quick AI Settings"
            }
          >
            <Settings className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => setMinimized(true)}
            className="rounded-md p-1 cursor-pointer hover:opacity-75"
            style={{ color: "var(--text-muted)" }}
            title={locale === "vi" ? "Thu gọn" : "Minimize"}
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 cursor-pointer hover:opacity-75"
            style={{ color: "var(--text-muted)" }}
            title={locale === "vi" ? "Đóng" : "Close"}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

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
      <div
        className="relative flex flex-wrap items-center justify-between gap-1.5 border-t px-3 py-2 shrink-0"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopy}
            disabled={!activeTextForExport}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-45"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            {copied ? (
              <Check className="h-3 w-3 text-green-600" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            <span>{copied ? t("copied") : "Copy"}</span>
          </button>

          {onSaveToNote && effectiveAction !== "flashcard" && activeTextForExport && (
            <button
              type="button"
              onClick={handleSaveNote}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer"
              style={{
                backgroundColor: savedNote
                  ? "var(--accent-soft)"
                  : "var(--bg-elevated)",
                borderColor: savedNote
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: savedNote ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              {savedNote ? (
                <Check className="h-3 w-3" />
              ) : (
                <StickyNote className="h-3 w-3" />
              )}
              <span>{savedNote ? t("savedToNote") : t("saveToNote")}</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            const excerpt = activeTextForExport.trim();
            const excerptContext = excerpt
              ? locale === "vi"
                ? `\n\n(Mình vừa xem nhanh phần phân tích:\n${excerpt.slice(0, 1200)})`
                : `\n\n(I just read this quick analysis:\n${excerpt.slice(0, 1200)})`
              : "";
            const prompt =
              locale === "vi"
                ? `Hãy đào sâu thêm về đoạn mình vừa chọn (${selection.unitLabel}) — đặc biệt là bản chất, mối liên hệ với phần còn lại của tài liệu và ví dụ thực tế.${excerptContext}`
                : `Let's explore the highlighted passage (${selection.unitLabel}) more deeply — its core mechanism, connections to the rest of the document, and practical examples.${excerptContext}`;
            onContinueInChat(selection, prompt);
            onClose();
          }}
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer hover:opacity-90 mr-3"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          <MessageSquare className="h-3 w-3" />
          <span>{t("continueInChat")}</span>
        </button>

        {/* Bottom-right resize handle */}
        <div
          onPointerDown={startResize}
          className="absolute bottom-0 right-0 h-4 w-4 cursor-nwse-resize"
          title={locale === "vi" ? "Kéo để đổi kích thước" : "Drag to resize"}
          aria-label="Resize quick card"
        >
          <svg
            viewBox="0 0 12 12"
            className="h-3 w-3 ml-0.5 mt-0.5 opacity-45"
            style={{ color: "var(--text-muted)" }}
          >
            <path
              d="M11 1L1 11M11 5L5 11M11 9L9 11"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>
    </div>
  );
}
