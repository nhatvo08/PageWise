"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { CrossDocComparePopover } from "@/features/workspace";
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
  documentId: string;
  selection: TextSelectionInfo | null;
  visibleActions?: Partial<Record<QuickAiPopoverAction, boolean>>;
  onHighlight: (color: HighlightColor, openNote: boolean) => void;
  onQuickAi: (action: QuickAiAction) => void;
}

export function SelectionPopover({
  documentId,
  selection,
  visibleActions,
  onHighlight,
  onQuickAi,
}: SelectionPopoverProps) {
  const { t } = useApp();
  const { readerDefaultHighlightColor } = usePreferences().knowledgeWorkspaceSettings;
  const toolbar = useRef<HTMLDivElement>(null);
  const [compareAbove, setCompareAbove] = useState(false);

  useLayoutEffect(() => {
    const el = toolbar.current;
    if (!el || !selection) return;
    const current = window.getSelection();
    const range = current?.rangeCount ? current.getRangeAt(0).cloneRange() : null;
    let rafId = 0;
    function position() {
      if (!el || !selection) return;
      const bounds = range?.getBoundingClientRect();
      const rect = bounds?.height ? bounds : selection.rect;
      const { innerWidth: width, innerHeight: height } = window;
      const bottom = rect.top + rect.height;
      const gap = 8;
      // Read layout geometry before mutating styles to avoid forced reflows
      const h = el.offsetHeight;
      const half = el.offsetWidth / 2;
      const visible = !(bottom < 0 || rect.top > height);
      const above = rect.top - h - gap;
      const below = bottom + gap;
      const top = above >= gap || (below + h > height - gap && rect.top > height - bottom)
        ? above : below;
      const y = Math.max(gap, Math.min(top, height - h - gap));
      el.style.visibility = visible ? "visible" : "hidden";
      el.style.top = y + "px";
      el.style.left = Math.max(half + gap, Math.min(rect.left + rect.width / 2, width - half - gap)) + "px";
      setCompareAbove(y > height - y - h);
    }
    const schedulePosition = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        position();
      });
    };
    position();
    const resize = new ResizeObserver(schedulePosition);
    resize.observe(el);
    window.addEventListener("resize", schedulePosition, { passive: true });
    window.addEventListener("scroll", schedulePosition, { capture: true, passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      resize.disconnect();
      window.removeEventListener("resize", schedulePosition);
      window.removeEventListener("scroll", schedulePosition, true);
    };
  }, [selection]);

  if (!selection) return null;

  const show = (action: QuickAiPopoverAction) =>
    visibleActions?.[action] !== false;

  return (
    <div
      ref={toolbar}
      data-selection-popover="true"
      onMouseDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      className="fixed z-50 -translate-x-1/2 flex flex-wrap items-center gap-1 rounded-xl border px-2 py-1.5 shadow-lg"
      style={{
        width: "min(480px, calc(100vw - 24px))",
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
    >
      <CrossDocComparePopover key={selection.text} documentId={documentId} text={selection.text} unit={selection.unitIndex} above={compareAbove} />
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
