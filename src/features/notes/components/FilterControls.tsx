"use client";

import Link from "next/link";
import {
  Check, Combine, Copy, Download, ExternalLink, Highlighter, Loader2, Plus, Search, Sparkles,
  StickyNote, X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { usePreferences } from "@/features/settings";
import { AnchoredMenu } from "./AnchoredMenu";

interface FilterControlsProps {
  onNewNote: () => void;
  t: ReturnType<typeof useApp>["t"];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  highlightsCount: number;
  synthesizing: boolean;
  onAiSynthesizeHighlights: () => void;
  merging: boolean;
  onMergeHighlights: () => void;
  documentId: string;
  exportBtnRef: React.RefObject<HTMLButtonElement | null>;
  setShowExportMenu: React.Dispatch<React.SetStateAction<boolean>>;
  setShowFilterPopover: React.Dispatch<React.SetStateAction<boolean>>;
  copiedAll: boolean;
  showExportMenu: boolean;
  onCopyAllMarkdown: () => void;
}

export function FilterControls({
  onNewNote, t, searchQuery, onSearchChange, highlightsCount, synthesizing,
  onAiSynthesizeHighlights, merging, onMergeHighlights, documentId, exportBtnRef,
  setShowExportMenu, setShowFilterPopover, copiedAll, showExportMenu, onCopyAllMarkdown,
}: FilterControlsProps) {
  const { selfStudyFocusMode } = usePreferences();
  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={onNewNote}
        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer shrink-0 hover:opacity-90"
        style={{
          backgroundColor: "var(--accent)",
          color: "var(--accent-foreground)",
        }}
        title={`${t("newNote")} (Alt+N)`}
      >
        <Plus className="h-3.5 w-3.5" />
        <span>{t("newNote")}</span>
      </button>

      <div
        className="flex flex-1 min-w-0 items-center gap-1.5 rounded-lg border px-2 py-1"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <Search
          className="h-3.5 w-3.5 shrink-0"
          style={{ color: "var(--text-muted)" }}
        />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={t("searchNotesPlaceholder")}
          className="w-full min-w-0 bg-transparent text-xs outline-none"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange("")}
            className="cursor-pointer opacity-60 hover:opacity-100 shrink-0"
            aria-label={t("clearFilters")}
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {highlightsCount > 0 && (
        <>
          {!selfStudyFocusMode && (
            <button
              type="button"
              disabled={synthesizing}
              onClick={onAiSynthesizeHighlights}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold cursor-pointer hover:opacity-85 shrink-0 disabled:opacity-50"
              style={{
                backgroundColor: "var(--accent-soft)",
                borderColor: "var(--accent)",
                color: "var(--accent)",
              }}
              title={t("aiSynthesizeHighlights")}
              aria-label={t("aiSynthesizeHighlights")}
            >
              {synthesizing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
            </button>
          )}
          <button
            type="button"
            disabled={merging}
            onClick={onMergeHighlights}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium cursor-pointer hover:opacity-80 shrink-0 disabled:opacity-50"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title={t("compileHighlightsOffline")}
            aria-label={t("compileHighlightsOffline")}
          >
            {merging ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Combine className="h-3.5 w-3.5" />
            )}
          </button>
        </>
      )}

      <Link
        href={`/notes?documentId=${encodeURIComponent(documentId)}`}
        className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium hover:opacity-80 shrink-0"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
          color: "var(--accent)",
        }}
        title={t("vaultOpenInVault")}
        aria-label={t("vaultOpenInVault")}
      >
        <ExternalLink className="h-3.5 w-3.5" />
      </Link>

      <button
        ref={exportBtnRef}
        type="button"
        onClick={() => {
          setShowExportMenu((v) => !v);
          setShowFilterPopover(false);
        }}
        className="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium cursor-pointer hover:opacity-80 shrink-0"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-secondary)",
        }}
        title={t("exportNotes")}
        aria-label={t("exportNotes")}
      >
        {copiedAll ? (
          <Check className="h-3.5 w-3.5 text-green-600" />
        ) : (
          <Download className="h-3.5 w-3.5" />
        )}
      </button>

      <AnchoredMenu
        open={showExportMenu}
        anchorRef={exportBtnRef}
        onClose={() => setShowExportMenu(false)}
        align="right"
        width={216}
      >
        <a
          role="menuitem"
          href={`/api/export?documentId=${documentId}&format=markdown&include=all`}
          download
          onClick={() => setShowExportMenu(false)}
          className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-[var(--bg-secondary)]"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{t("exportAllMarkdown")}</span>
        </a>
        <a
          role="menuitem"
          href={`/api/export?documentId=${documentId}&format=markdown&include=notes`}
          download
          onClick={() => setShowExportMenu(false)}
          className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-[var(--bg-secondary)]"
        >
          <StickyNote className="h-3.5 w-3.5" />
          <span>{t("exportNotesOnlyMarkdown")}</span>
        </a>
        <a
          role="menuitem"
          href={`/api/export?documentId=${documentId}&format=markdown&include=highlights`}
          download
          onClick={() => setShowExportMenu(false)}
          className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-[var(--bg-secondary)]"
        >
          <Highlighter className="h-3.5 w-3.5" />
          <span>{t("exportHighlightsOnlyMarkdown")}</span>
        </a>
        <div
          className="my-1 border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        />
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            setShowExportMenu(false);
            onCopyAllMarkdown();
          }}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-secondary)] cursor-pointer"
        >
          <Copy className="h-3.5 w-3.5" />
          <span>{t("copyMarkdown")}</span>
        </button>
      </AnchoredMenu>
    </div>
  );
}
