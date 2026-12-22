"use client";

import { usePreferences } from "@/features/settings";
import {
  Sparkles,
  Languages,
  FileText,
  MessageSquare,
  StickyNote,
  Layers,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { QuickAiPopoverAction } from "@/features/settings";
import type {
  HighlightColor,
  QuickAiAction,
  TextSelectionInfo,
} from "./types";

const COLORS: { key: HighlightColor; swatch: string }[] = [
  { key: "yellow", swatch: "#facc15" },
  { key: "green", swatch: "#4ade80" },
  { key: "blue", swatch: "#60a5fa" },
  { key: "pink", swatch: "#f472b6" },
  { key: "purple", swatch: "#a78bfa" },
];

interface SelectionPopoverProps {
  selection: TextSelectionInfo | null;
  visibleActions?: Partial<Record<QuickAiPopoverAction, boolean>>;
  onHighlight: (color: HighlightColor, openNote: boolean) => void;
  onQuickAi: (action: QuickAiAction) => void;
}

export function SelectionPopover({
  selection,
  visibleActions,
  onHighlight,
  onQuickAi,
}: SelectionPopoverProps) {
  const { t } = useApp();
  const { readerDefaultHighlightColor } = usePreferences().knowledgeWorkspaceSettings;
  if (!selection) return null;

  const show = (action: QuickAiPopoverAction) =>
    visibleActions?.[action] !== false;

  const viewportW = typeof window !== "undefined" ? window.innerWidth : 1024;
  const halfWidth = Math.min(240, Math.max(120, viewportW / 2 - 12));
  const top = Math.max(60, selection.rect.top - 52);
  const left = Math.min(
    Math.max(halfWidth + 12, selection.rect.left + selection.rect.width / 2),
    Math.max(halfWidth + 12, viewportW - halfWidth - 12)
  );

  return (
    <div
      data-selection-popover="true"
      onMouseDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      className="fixed z-50 -translate-x-1/2 flex flex-wrap items-center gap-1 rounded-xl border px-2 py-1.5 shadow-lg backdrop-blur-md"
      style={{
        top: `${top}px`,
        left: `${left}px`,
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
    >
      {/* 5 highlight colors */}
      <div className="flex items-center gap-1 pr-1.5 border-r" style={{ borderColor: "var(--border-subtle)" }}>
        {COLORS.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => onHighlight(c.key, false)}
            className="h-5 w-5 rounded-full border border-black/15 transition-transform hover:scale-115 cursor-pointer"
            style={{ backgroundColor: c.swatch }}
            title={`${t("actionHighlight")} (${c.key})`}
          />
        ))}
        <button
          type="button"
          onClick={() => onHighlight(readerDefaultHighlightColor, true)}
          className="ml-0.5 flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium hover:opacity-80 cursor-pointer"
          style={{ color: "var(--text-primary)" }}
          title={t("actionNote")}
        >
          <StickyNote className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* AI quick actions */}
      {show("explain") && (
        <button
          type="button"
          onClick={() => onQuickAi("explain")}
          className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors cursor-pointer hover:opacity-85"
          style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>{t("actionExplain")}</span>
        </button>
      )}

      {show("summarize") && (
        <button
          type="button"
          onClick={() => onQuickAi("summarize")}
          className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium hover:opacity-80 cursor-pointer"
          style={{ color: "var(--text-primary)" }}
        >
          <FileText className="h-3.5 w-3.5" />
          <span>{t("actionSummarize")}</span>
        </button>
      )}

      {show("translate") && (
        <button
          type="button"
          onClick={() => onQuickAi("translate")}
          className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium hover:opacity-80 cursor-pointer"
          style={{ color: "var(--text-primary)" }}
        >
          <Languages className="h-3.5 w-3.5" />
          <span>{t("actionTranslate")}</span>
        </button>
      )}

      {show("ask") && (
        <button
          type="button"
          onClick={() => onQuickAi("ask")}
          className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium hover:opacity-80 cursor-pointer"
          style={{ color: "var(--text-primary)" }}
        >
          <MessageSquare className="h-3.5 w-3.5" />
          <span>{t("actionAskAi")}</span>
        </button>
      )}

      {show("flashcard") && (
        <button
          type="button"
          onClick={() => onQuickAi("flashcard")}
          className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium hover:opacity-80 cursor-pointer"
          style={{ color: "var(--text-primary)" }}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>{t("actionFlashcard")}</span>
        </button>
      )}
    </div>
  );
}
