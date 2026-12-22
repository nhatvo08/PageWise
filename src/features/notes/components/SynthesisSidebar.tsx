"use client";

import {
  Sparkles, Layers, Loader2, Copy, Check, X, BookOpen, StickyNote, CheckSquare, Square,
  FileText, Search,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import type { DocSummary, NoteSummary } from "./CrossDocSynthesisPanel";
import { MAX_SELECTED_DOCS, MAX_SELECTED_NOTES } from "./synthesis-limits";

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
  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden">
      {/* Pinned Sidebar Header matching VaultFileTree / VaultSearchPanel */}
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
          <span
            className="text-[10px]"
            style={{ color: "var(--text-muted)" }}
          >
            {totalSelected >= 2
              ? locale === "vi"
                ? "Sẵn sàng chạy AI"
                : "Ready"
              : locale === "vi"
                ? "Cần ≥ 2 nguồn"
                : "Pick ≥ 2"}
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

      {/* Scrollable Source Pickers + Results */}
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

        {/* Documents checklist */}
        {docs.length > 0 && (
          <div className="space-y-1">
            <div
              className="flex items-center justify-between px-1 text-[10px] font-bold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              <span>
                {locale === "vi" ? "Tài liệu" : "Documents"} ({selectedDocIds.length}/{MAX_SELECTED_DOCS})
              </span>
            </div>
            <div className="space-y-0.5 max-h-44 overflow-y-auto pr-0.5">
              {filteredDocs.length === 0 ? (
                <p
                  className="px-2 py-1.5 text-[11px] italic"
                  style={{ color: "var(--text-muted)" }}
                >
                  {locale === "vi" ? "Không khớp tài liệu nào" : "No matching docs"}
                </p>
              ) : (
                filteredDocs.map((d) => {
                  const checked = selectedDocIds.includes(d.id);
                  const disabled = !checked && docsAtCap;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => !disabled && onToggleDoc(d.id)}
                      className="flex w-full min-w-0 items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      style={{
                        backgroundColor: checked
                          ? "var(--accent-soft)"
                          : undefined,
                        color: checked
                          ? "var(--accent)"
                          : "var(--text-primary)",
                      }}
                      title={
                        disabled
                          ? locale === "vi"
                            ? `Tối đa ${MAX_SELECTED_DOCS} tài liệu`
                            : `Maximum ${MAX_SELECTED_DOCS} documents`
                          : d.title
                      }
                    >
                      {checked ? (
                        <CheckSquare
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: "var(--accent)" }}
                        />
                      ) : (
                        <Square className="h-3.5 w-3.5 shrink-0 opacity-45" />
                      )}
                      <BookOpen className="h-3 w-3 shrink-0 opacity-70" />
                      <span className="min-w-0 flex-1 truncate">{d.title}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Notes checklist */}
        {onToggleNote && (
          <div className="space-y-1">
            <div
              className="flex items-center justify-between px-1 text-[10px] font-bold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              <span>
                {t("filterNotesOnly")} ({selectedNoteIds.length}/{MAX_SELECTED_NOTES})
              </span>
            </div>
            <div className="space-y-0.5 max-h-56 overflow-y-auto pr-0.5">
              {filteredNotes.length === 0 ? (
                <p
                  className="px-2 py-1.5 text-[11px] italic"
                  style={{ color: "var(--text-muted)" }}
                >
                  {locale === "vi" ? "Chưa có ghi chú phù hợp" : "No matching notes"}
                </p>
              ) : (
                filteredNotes.map((n) => {
                  const checked = selectedNoteIds.includes(n.id);
                  const isEmpty = n.hasContent === false;
                  const disabled = isEmpty || (!checked && notesAtCap);
                  const label = n.title.trim() || "Untitled";
                  return (
                    <button
                      key={n.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => !disabled && onToggleNote(n.id)}
                      className="flex w-full min-w-0 items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      style={{
                        backgroundColor: checked
                          ? "var(--accent-soft)"
                          : undefined,
                        color: checked
                          ? "var(--accent)"
                          : "var(--text-primary)",
                      }}
                      title={
                        isEmpty
                          ? locale === "vi"
                            ? "Ghi chú đang trống, chưa thể tổng hợp"
                            : "Empty note cannot be synthesized"
                          : disabled
                            ? locale === "vi"
                              ? `Tối đa ${MAX_SELECTED_NOTES} ghi chú`
                              : `Maximum ${MAX_SELECTED_NOTES} notes`
                            : label
                      }
                    >
                      {checked ? (
                        <CheckSquare
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: "var(--accent)" }}
                        />
                      ) : (
                        <Square className="h-3.5 w-3.5 shrink-0 opacity-45" />
                      )}
                      <FileText className="h-3 w-3 shrink-0 opacity-65" />
                      <span className="min-w-0 flex-1 truncate">{label}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Pinned Bottom Action Controls (never overflows narrow sidebar) */}
      <div
        className="border-t p-2.5 space-y-2 shrink-0"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <input
          type="text"
          value={focusTopic}
          onChange={(e) => setFocusTopic(e.target.value)}
          placeholder={t("crossDocFocusPlaceholder")}
          className="w-full min-w-0 rounded-lg border px-2.5 py-1.5 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        />

        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            disabled={!canRun}
            onClick={() => void runAction("compare_synthesize")}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer hover:opacity-90 disabled:opacity-45"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            {loadingAction === "compare_synthesize" ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="truncate">{t("crossDocCompareBtn")}</span>
          </button>

          <button
            type="button"
            disabled={!canRun}
            onClick={() => void runAction("interleaved_flashcards")}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer hover:opacity-85 disabled:opacity-45"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--accent)",
              color: "var(--accent)",
            }}
          >
            {loadingAction === "interleaved_flashcards" ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
            ) : (
              <Layers className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="truncate">{t("crossDocInterleavedBtn")}</span>
          </button>
        </div>
      </div>

      {/* Full-width Result Reader Modal */}
      {resultModalOpen && markdownResult && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(0,0,0,0.45)" }}
          onClick={() => setResultModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl border shadow-2xl overflow-hidden"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
            }}
          >
            <div
              className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 shrink-0"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="flex items-center gap-2 text-sm font-bold">
                <Sparkles className="h-4 w-4" style={{ color: "var(--accent)" }} />
                <span>
                  {locale === "vi"
                    ? "Kết quả So sánh & Tổng hợp liên tài liệu"
                    : "Cross-Document Comparison & Synthesis"}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-primary)",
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
                  disabled={savingNote || savedNoteMsg}
                  onClick={() => void handleSaveSynthesisToNote()}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer disabled:opacity-60"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-foreground)",
                  }}
                >
                  {savingNote ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : savedNoteMsg ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <StickyNote className="h-3.5 w-3.5" />
                  )}
                  <span>{savedNoteMsg ? t("savedToNote") : t("saveToNote")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setResultModalOpen(false)}
                  className="rounded-lg p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 reader-prose text-sm leading-relaxed">
              <RichMarkdown
                content={markdownResult}
                enableRichBlocks
                enableObsidian
                enableUnitLinks
                onOpenWikiLink={onOpenWikiLink}
                onOpenDocument={onOpenDocument}
                onClickTag={onClickTag}
                bare
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
