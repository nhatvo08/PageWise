"use client";

import {
  BookOpen,
  Check,
  CheckSquare,
  Copy,
  FileText,
  Layers,
  Loader2,
  Sparkles,
  Square,
  StickyNote,
  X,
} from "lucide-react";
import type { useApp } from "@/components/providers/AppProvider";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import type { DocSummary, NoteSummary } from "./CrossDocSynthesisPanel";
import { MAX_SELECTED_DOCS, MAX_SELECTED_NOTES } from "./synthesis-limits";

type Translator = ReturnType<typeof useApp>["t"];

export function SynthesisDocChecklist({
  filteredDocs,
  selectedDocIds,
  docsAtCap,
  locale,
  onToggleDoc,
}: {
  filteredDocs: DocSummary[];
  selectedDocIds: string[];
  docsAtCap: boolean;
  locale: "vi" | "en";
  onToggleDoc: (docId: string) => void;
}) {
  return (
    <div className="space-y-1">
      <div
        className="flex items-center justify-between px-1 text-[10px] font-bold uppercase tracking-wider"
        style={{ color: "var(--text-muted)" }}
      >
        <span>
          {locale === "vi" ? "Tài liệu" : "Documents"} ({selectedDocIds.length}/
          {MAX_SELECTED_DOCS})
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
            const title = disabled
              ? locale === "vi"
                ? `Tối đa ${MAX_SELECTED_DOCS} tài liệu`
                : `Maximum ${MAX_SELECTED_DOCS} documents`
              : d.title;
            return (
              <button
                key={d.id}
                type="button"
                disabled={disabled}
                onClick={() => !disabled && onToggleDoc(d.id)}
                className="flex w-full min-w-0 items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: checked ? "var(--accent-soft)" : undefined,
                  color: checked ? "var(--accent)" : "var(--text-primary)",
                }}
                title={title}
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
  );
}

export function SynthesisNoteChecklist({
  filteredNotes,
  selectedNoteIds,
  notesAtCap,
  locale,
  t,
  onToggleNote,
}: {
  filteredNotes: NoteSummary[];
  selectedNoteIds: string[];
  notesAtCap: boolean;
  locale: "vi" | "en";
  t: Translator;
  onToggleNote: (noteId: string) => void;
}) {
  return (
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
            const title = isEmpty
              ? locale === "vi"
                ? "Ghi chú đang trống, chưa thể tổng hợp"
                : "Empty note cannot be synthesized"
              : disabled
                ? locale === "vi"
                  ? `Tối đa ${MAX_SELECTED_NOTES} ghi chú`
                  : `Maximum ${MAX_SELECTED_NOTES} notes`
                : label;
            return (
              <button
                key={n.id}
                type="button"
                disabled={disabled}
                onClick={() => !disabled && onToggleNote(n.id)}
                className="flex w-full min-w-0 items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: checked ? "var(--accent-soft)" : undefined,
                  color: checked ? "var(--accent)" : "var(--text-primary)",
                }}
                title={title}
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
  );
}

export function SynthesisFooterActions({
  focusTopic,
  setFocusTopic,
  canRun,
  loadingAction,
  runAction,
  t,
}: {
  focusTopic: string;
  setFocusTopic: React.Dispatch<React.SetStateAction<string>>;
  canRun: boolean;
  loadingAction: "compare_synthesize" | "interleaved_flashcards" | null;
  runAction: (
    action: "compare_synthesize" | "interleaved_flashcards"
  ) => Promise<void>;
  t: Translator;
}) {
  return (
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
  );
}

export function SynthesisResultModal({
  markdownResult,
  locale,
  t,
  copied,
  savingNote,
  savedNoteMsg,
  onClose,
  onCopyMarkdown,
  onSaveSynthesisToNote,
  onOpenWikiLink,
  onOpenDocument,
  onClickTag,
}: {
  markdownResult: string;
  locale: "vi" | "en";
  t: Translator;
  copied: boolean;
  savingNote: boolean;
  savedNoteMsg: boolean;
  onClose: () => void;
  onCopyMarkdown: () => void;
  onSaveSynthesisToNote: () => Promise<void>;
  onOpenWikiLink: ((targetTitle: string, heading?: string) => void) | undefined;
  onOpenDocument: ((docId: string) => void) | undefined;
  onClickTag: ((tag: string) => void) | undefined;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0,0,0,0.45)" }}
      onClick={onClose}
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
              onClick={onCopyMarkdown}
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
              onClick={() => void onSaveSynthesisToNote()}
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
              onClick={onClose}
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
  );
}
