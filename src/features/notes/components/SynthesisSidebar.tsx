"use client";

import { Search, Sparkles, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { DocSummary, NoteSummary } from "./CrossDocSynthesisPanel";
import {
  SynthesisDocChecklist,
  SynthesisFooterActions,
  SynthesisNoteChecklist,
  SynthesisResultModal,
} from "./SynthesisSidebarParts";

interface SynthesisSidebarProps {
  t: ReturnType<typeof useApp>["t"];
  totalSelected: number;
  handleClearAll: () => void;
  locale: "vi" | "en";
  selectedDocIds: string[];
  selectedNoteIds: string[];
  docs: DocSummary[];
  notes: NoteSummary[];
  sourceQuery: string;
  setSourceQuery: React.Dispatch<React.SetStateAction<string>>;
  statusBanners: React.JSX.Element;
  markdownResult: string | null;
  error: string | null;
  createdCardsCount: number | null;
  filteredDocs: DocSummary[];
  docsAtCap: boolean;
  onToggleDoc: (docId: string) => void;
  onToggleNote: ((noteId: string) => void) | undefined;
  filteredNotes: NoteSummary[];
  notesAtCap: boolean;
  focusTopic: string;
  setFocusTopic: React.Dispatch<React.SetStateAction<string>>;
  canRun: boolean;
  runAction: (action: 'compare_synthesize' | 'interleaved_flashcards') => Promise<void>;
  loadingAction: 'compare_synthesize' | 'interleaved_flashcards' | null;
  resultModalOpen: boolean;
  setResultModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  handleCopyMarkdown: () => void;
  copied: boolean;
  savingNote: boolean;
  savedNoteMsg: boolean;
  handleSaveSynthesisToNote: () => Promise<void>;
  onOpenWikiLink: ((targetTitle: string, heading?: string) => void) | undefined;
  onOpenDocument: ((docId: string) => void) | undefined;
  onClickTag: ((tag: string) => void) | undefined;
}

export function SynthesisSidebar({
  t, totalSelected, handleClearAll, locale, selectedDocIds, selectedNoteIds, docs, notes,
  sourceQuery, setSourceQuery, statusBanners, markdownResult, error, createdCardsCount,
  filteredDocs, docsAtCap, onToggleDoc, onToggleNote, filteredNotes, notesAtCap, focusTopic,
  setFocusTopic, canRun, runAction, loadingAction, resultModalOpen, setResultModalOpen,
  handleCopyMarkdown, copied, savingNote, savedNoteMsg, handleSaveSynthesisToNote,
  onOpenWikiLink, onOpenDocument, onClickTag,
}: SynthesisSidebarProps) {
  const readyStatus =
    totalSelected >= 2
      ? locale === "vi"
        ? "Sẵn sàng chạy AI"
        : "Ready"
      : locale === "vi"
        ? "Cần ≥ 2 nguồn"
        : "Pick ≥ 2";

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden">
      <div
        className="border-b px-2.5 py-2 space-y-2 shrink-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center justify-between gap-1.5">
          <div
            className="flex min-w-0 items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            <Sparkles
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            <span className="truncate">{t("crossDocMode")}</span>
          </div>
          {totalSelected > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="shrink-0 text-[10px] font-medium cursor-pointer hover:underline"
              style={{ color: "var(--text-muted)" }}
            >
              {locale === "vi" ? "Bỏ chọn" : "Clear"}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-1">
          <span
            className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold"
            style={{
              backgroundColor:
                totalSelected >= 2 ? "var(--accent-soft)" : "var(--bg-elevated)",
              color:
                totalSelected >= 2 ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            {selectedDocIds.length} {locale === "vi" ? "tài liệu" : "docs"} ·{" "}
            {selectedNoteIds.length} {locale === "vi" ? "ghi chú" : "notes"}
          </span>
          <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>
            {readyStatus}
          </span>
        </div>

        {(docs.length > 4 || notes.length > 5) && (
          <div
            className="flex items-center gap-1.5 rounded-lg border px-2 py-1"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <Search
              className="h-3 w-3 shrink-0"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="text"
              value={sourceQuery}
              onChange={(e) => setSourceQuery(e.target.value)}
              placeholder={
                locale === "vi"
                  ? "Lọc tài liệu / ghi chú..."
                  : "Filter docs / notes..."
              }
              className="w-full min-w-0 bg-transparent text-xs outline-none"
              style={{ color: "var(--text-primary)" }}
            />
            {sourceQuery && (
              <button
                type="button"
                onClick={() => setSourceQuery("")}
                className="shrink-0 cursor-pointer opacity-60 hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2.5 space-y-3">
        {statusBanners}

        {!markdownResult && !error && createdCardsCount === null && (
          <p
            className="text-[11px] leading-relaxed"
            style={{ color: "var(--text-secondary)" }}
          >
            {t("crossDocSelectHint")}
          </p>
        )}

        {docs.length > 0 && (
          <SynthesisDocChecklist
            filteredDocs={filteredDocs}
            selectedDocIds={selectedDocIds}
            docsAtCap={docsAtCap}
            locale={locale}
            onToggleDoc={onToggleDoc}
          />
        )}

        {onToggleNote && (
          <SynthesisNoteChecklist
            filteredNotes={filteredNotes}
            selectedNoteIds={selectedNoteIds}
            notesAtCap={notesAtCap}
            locale={locale}
            t={t}
            onToggleNote={onToggleNote}
          />
        )}
      </div>

      <SynthesisFooterActions
        focusTopic={focusTopic}
        setFocusTopic={setFocusTopic}
        canRun={canRun}
        loadingAction={loadingAction}
        runAction={runAction}
        t={t}
      />

      {resultModalOpen && markdownResult && (
        <SynthesisResultModal
          markdownResult={markdownResult}
          locale={locale}
          t={t}
          copied={copied}
          savingNote={savingNote}
          savedNoteMsg={savedNoteMsg}
          onClose={() => setResultModalOpen(false)}
          onCopyMarkdown={handleCopyMarkdown}
          onSaveSynthesisToNote={handleSaveSynthesisToNote}
          onOpenWikiLink={onOpenWikiLink}
          onOpenDocument={onOpenDocument}
          onClickTag={onClickTag}
        />
      )}
    </div>
  );
}
