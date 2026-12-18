"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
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
  Loader2,
  AlertCircle,
  Plus,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { NoteItem, TextSelectionInfo } from "./types";

export type QuickCardAction = "explain" | "summarize" | "translate" | "flashcard";

interface GeneratedQuickCard {
  front: string;
  back: string;
  cardType: "qa" | "cloze";
}

interface SelectionQuickCardProps {
  documentId: string;
  selection: TextSelectionInfo | null;
  action: QuickCardAction | null;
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
  onClose,
  onContinueInChat,
  onSaveToNote,
  onFlashcardSaved,
}: SelectionQuickCardProps) {
  const { t, locale } = useApp();
  const [tabOverride, setTabOverride] = useState<{
    selection: TextSelectionInfo | null;
    action: QuickCardAction | null;
    tab: QuickCardAction;
  } | null>(null);
  const [content, setContent] = useState("");
  const [cards, setCards] = useState<GeneratedQuickCard[]>([]);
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

  // Derive active tab without mutating refs during render: manual tab selection
  // applies only while the current (selection, action) pair remains active.
  const effectiveAction: QuickCardAction =
    tabOverride &&
    tabOverride.selection === selection &&
    tabOverride.action === action
      ? tabOverride.tab
      : action || "explain";

  const runQuickAction = useCallback(
    async (sel: TextSelectionInfo, act: QuickCardAction) => {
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
          if (abortRef.current === ctrl) {
            setCards(data.cards || []);
          }
        } else {
          const reader = res.body?.getReader();
          const decoder = new TextDecoder();
          let acc = "";
          const flush = () => {
            rafRef.current = null;
            if (abortRef.current === ctrl) {
              setContent(acc);
            }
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
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        if (abortRef.current === ctrl) {
          setErrorMsg(
            err instanceof Error ? err.message : "Quick AI request failed"
          );
        }
      } finally {
        // Only clear loading spinner if this request is still the active one
        if (abortRef.current === ctrl) {
          setLoading(false);
        }
      }
    },
    [documentId, locale]
  );

  useEffect(() => {
    if (!selection || !action) return;
    void runQuickAction(selection, effectiveAction);
    return () => {
      abortRef.current?.abort();
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [selection, action, effectiveAction, runQuickAction]);

  // Attach Escape listener ONLY while the Quick Card is open
  useEffect(() => {
    if (!selection || !action) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selection, action, onClose]);

  if (!selection || !action) return null;

  const cardWidth = 420;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const left = Math.max(
    16,
    Math.min(
      selection.rect.left + selection.rect.width / 2 - cardWidth / 2,
      vw - cardWidth - 16
    )
  );
  const preferBelow = selection.rect.top + selection.rect.height + 12;
  const top =
    preferBelow + 320 > vh
      ? Math.max(58, selection.rect.top - 340)
      : Math.max(58, preferBelow);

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

  const handleSaveNote = async () => {
    if (!onSaveToNote || !content.trim()) return;
    const actionNames: Record<QuickCardAction, string> = {
      explain: locale === "vi" ? "Giải thích" : "Explanation",
      summarize: locale === "vi" ? "Tóm tắt" : "Summary",
      translate: locale === "vi" ? "Bản dịch" : "Translation",
      flashcard: "Flashcards",
    };
    const md = `> ${selection.text.slice(0, 320)}${selection.text.length > 320 ? "..." : ""}\n\n${content}`;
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
    const text =
      effectiveAction === "flashcard"
        ? cards.map((c) => `Q: ${c.front}\nA: ${c.back}`).join("\n\n")
        : content;
    if (!text) return;
    navigator.clipboard?.writeText(text).catch(() => {});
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
    { key: "flashcard", label: t("quickCardAiFlashcard"), icon: Layers },
  ];

  return (
    <div
      data-selection-popover="true"
      onMouseDown={(e) => e.stopPropagation()}
      className="fixed z-50 flex flex-col rounded-2xl border shadow-2xl overflow-hidden"
      style={{
        top: `${top}px`,
        left: `${left}px`,
        width: `min(${cardWidth}px, calc(100vw - 32px))`,
        maxHeight: "min(440px, calc(100vh - 96px))",
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
    >
      {/* Header tabs */}
      <div
        className="flex items-center justify-between gap-1 border-b px-2.5 py-1.5 shrink-0"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-1 overflow-x-auto">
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
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-1 cursor-pointer hover:opacity-75 shrink-0"
          style={{ color: "var(--text-muted)" }}
        >
          <X className="h-3.5 w-3.5" />
        </button>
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

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 text-[13px] leading-relaxed">
        {errorMsg ? (
          <div
            className="flex items-start gap-2 rounded-lg p-2.5 text-xs"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        ) : effectiveAction === "flashcard" ? (
          loading ? (
            <div
              className="flex items-center justify-center gap-2 py-8 text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              <Loader2
                className="h-4 w-4 animate-spin"
                style={{ color: "var(--accent)" }}
              />
              <span>{t("quickCardGenerating")}</span>
            </div>
          ) : (
            <div className="space-y-2.5">
              {cards.map((card, idx) => {
                const isSaved = savedCardIndices.has(idx);
                return (
                  <div
                    key={idx}
                    className="rounded-xl border p-2.5 space-y-1.5"
                    style={{
                      backgroundColor: "var(--bg-primary)",
                      borderColor: isSaved
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase"
                        style={{
                          backgroundColor: "var(--accent-soft)",
                          color: "var(--accent)",
                        }}
                      >
                        {card.cardType === "cloze" ? "Cloze" : "Q&A"}
                      </span>
                      <button
                        type="button"
                        disabled={isSaved || savingCardIdx === idx}
                        onClick={() => handleSaveCard(card, idx)}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium cursor-pointer disabled:opacity-70"
                        style={{
                          backgroundColor: isSaved
                            ? "var(--accent-soft)"
                            : "var(--accent)",
                          color: isSaved
                            ? "var(--accent)"
                            : "var(--accent-foreground)",
                        }}
                      >
                        {savingCardIdx === idx ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : isSaved ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Plus className="h-3 w-3" />
                        )}
                        <span>{isSaved ? t("saved") : t("save")}</span>
                      </button>
                    </div>
                    <div className="text-xs font-semibold">
                      <RichMarkdown content={card.front} enableRichBlocks={false} bare />
                    </div>
                    <div
                      className="text-xs"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <RichMarkdown content={card.back} enableRichBlocks={false} bare />
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          <div className="reader-prose text-[13px] leading-relaxed">
            {content ? (
              <RichMarkdown content={content} enableRichBlocks={false} bare />
            ) : loading ? (
              <div
                className="flex items-center gap-2 py-6 text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                <Loader2
                  className="h-4 w-4 animate-spin"
                  style={{ color: "var(--accent)" }}
                />
                <span>{t("quickCardGenerating")}</span>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div
        className="flex flex-wrap items-center justify-between gap-1.5 border-t px-3 py-2 shrink-0"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopy}
            disabled={!content && cards.length === 0}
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

          {onSaveToNote && effectiveAction !== "flashcard" && content && (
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
            const excerptContext = content.trim()
              ? locale === "vi"
                ? `\n\n(Mình vừa xem nhanh phần tóm lược/giải thích:\n${content.slice(0, 600)})`
                : `\n\n(I just read this quick explanation:\n${content.slice(0, 600)})`
              : "";
            const prompt =
              locale === "vi"
                ? `Hãy đào sâu thêm về đoạn mình vừa chọn (${selection.unitLabel}) — đặc biệt là bản chất, mối liên hệ với phần còn lại của tài liệu và ví dụ thực tế.${excerptContext}`
                : `Let's explore the highlighted passage (${selection.unitLabel}) more deeply — its core mechanism, connections to the rest of the document, and practical examples.${excerptContext}`;
            onContinueInChat(selection, prompt);
            onClose();
          }}
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer hover:opacity-90"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          <MessageSquare className="h-3 w-3" />
          <span>{t("continueInChat")}</span>
        </button>
      </div>
    </div>
  );
}
