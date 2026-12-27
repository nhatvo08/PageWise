"use client";

import {
  Sparkles, Table, Layers, MessageSquare, StickyNote, Copy, Check, X, Loader2,
} from "lucide-react";
import type { Locale, TranslationKey } from "@/lib/i18n/translations";
import type { VisionAction } from "../schemas";

export function getVisionActions(locale: Locale): Array<{
  key: VisionAction;
  label: string;
  icon: typeof Sparkles;
}> {
  return [
    {
      key: "explain_diagram",
      label: locale === "vi" ? "Giải thích biểu đồ" : "Explain Diagram",
      icon: Sparkles,
    },
    {
      key: "extract_table_latex",
      label: locale === "vi" ? "Trích bảng / LaTeX" : "Extract Table / LaTeX",
      icon: Table,
    },
    {
      key: "create_flashcard",
      label: locale === "vi" ? "Tạo Flashcard" : "Create Flashcard",
      icon: Layers,
    },
  ];
}

export function VisionQuickCardHeader({
  unitLabel,
  onClose,
}: {
  unitLabel: string;
  onClose: () => void;
}) {
  return (
    <div
      className="flex items-center justify-between gap-2 border-b px-4 py-3 shrink-0"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Sparkles className="h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />
        <span className="text-sm font-bold truncate">AI Vision Studio</span>
        <span
          className="rounded-md px-1.5 py-0.5 text-[11px] font-medium shrink-0"
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent)",
          }}
        >
          {unitLabel}
        </span>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="rounded-lg p-1 cursor-pointer hover:opacity-70"
        style={{ color: "var(--text-muted)" }}
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export function VisionQuickCardFooter({
  locale,
  t,
  resultMd,
  copied,
  savedNote,
  savingNote,
  savedCard,
  savingCard,
  onSendToChat,
  onCopy,
  onSaveNote,
  onSaveCard,
}: {
  locale: Locale;
  t: (key: TranslationKey) => string;
  resultMd: string;
  copied: boolean;
  savedNote: boolean;
  savingNote: boolean;
  savedCard: boolean;
  savingCard: boolean;
  onSendToChat: () => void;
  onCopy: () => void;
  onSaveNote: () => void;
  onSaveCard: () => void;
}) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5 shrink-0"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <button
        type="button"
        onClick={onSendToChat}
        className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:opacity-85"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
      >
        <MessageSquare className="h-3.5 w-3.5" />
        <span>{locale === "vi" ? "Đưa ảnh vào AI Chat" : "Send to AI Chat"}</span>
      </button>

      <div className="flex flex-wrap items-center gap-1.5">
        {resultMd && (
          <>
            <button
              type="button"
              onClick={onCopy}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-green-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copied ? t("copied") : t("copyMarkdown")}</span>
            </button>

            <button
              type="button"
              disabled={savedNote || savingNote}
              onClick={onSaveNote}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-60"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {savingNote ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : savedNote ? (
                <Check className="h-3.5 w-3.5 text-green-600" />
              ) : (
                <StickyNote className="h-3.5 w-3.5" />
              )}
              <span>{savedNote ? t("savedToNote") : t("saveToNote")}</span>
            </button>

            <button
              type="button"
              disabled={savedCard || savingCard}
              onClick={onSaveCard}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {savingCard ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : savedCard ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Layers className="h-3.5 w-3.5" />
              )}
              <span>
                {savedCard
                  ? locale === "vi"
                    ? "Đã lưu thẻ"
                    : "Saved"
                  : t("actionFlashcard")}
              </span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
