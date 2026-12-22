"use client";

import React from "react";
import { MessageSquare, StickyNote, Copy, Check } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { NoteItem, TextSelectionInfo } from "./types";
import type { QuickCardAction } from "./SelectionQuickCard";

interface SelectionCardFooterProps {
  handleCopy: () => void;
  activeTextForExport: string;
  copied: boolean;
  t: ReturnType<typeof useApp>["t"];
  onSaveToNote: ((payload: { title: string; content: string; unitIndex: number | null; sourceType: 'ai_chat'; }) => Promise<NoteItem | null>) | undefined;
  effectiveAction: QuickCardAction;
  handleSaveNote: () => Promise<void>;
  savedNote: boolean;
  locale: "vi" | "en";
  selection: TextSelectionInfo;
  onContinueInChat: (selection: TextSelectionInfo, prompt: string) => void;
  onClose: () => void;
  startResize: (e: React.PointerEvent<HTMLElement>) => void;
}

export function SelectionCardFooter({
  handleCopy, activeTextForExport, copied, t, onSaveToNote, effectiveAction, handleSaveNote,
  savedNote, locale, selection, onContinueInChat, onClose, startResize,
}: SelectionCardFooterProps) {
  return (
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
  );
}
