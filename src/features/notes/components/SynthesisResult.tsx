"use client";

import {
  Sparkles, Layers, Loader2, BookOpen, CheckSquare, Square, FileText, Search,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { DocSummary, NoteSummary } from "./CrossDocSynthesisPanel";
import { MAX_SELECTED_DOCS, MAX_SELECTED_NOTES } from "./synthesis-limits";

interface SynthesisResultProps {
  t: ReturnType<typeof useApp>["t"];
  selectedNoteIds: string[];
  locale: "vi" | "en";
  selectedDocIds: string[];
  totalSelected: number;
  handleClearAll: () => void;
  docs: DocSummary[];
  docsAtCap: boolean;
  onToggleDoc: (docId: string) => void;
  notes: NoteSummary[];
  onToggleNote: ((noteId: string) => void) | undefined;
  sourceQuery: string;
  setSourceQuery: React.Dispatch<React.SetStateAction<string>>;
  filteredNotes: NoteSummary[];
  notesAtCap: boolean;
  focusTopic: string;
  setFocusTopic: React.Dispatch<React.SetStateAction<string>>;
  canRun: boolean;
  runAction: (action: 'compare_synthesize' | 'interleaved_flashcards') => Promise<void>;
  loadingAction: 'compare_synthesize' | 'interleaved_flashcards' | null;
  statusBanners: React.JSX.Element;
}

export function SynthesisResult({
  t, selectedNoteIds, locale, selectedDocIds, totalSelected, handleClearAll, docs, docsAtCap,
  onToggleDoc, notes, onToggleNote, sourceQuery, setSourceQuery, filteredNotes, notesAtCap,
  focusTopic, setFocusTopic, canRun, runAction, loadingAction, statusBanners,
}: SynthesisResultProps) {
  return (
    <section
      className="min-w-0 w-full rounded-2xl border p-4 space-y-3 overflow-hidden"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--accent)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Sparkles className="h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />
          <h2 className="text-sm font-bold">{t("crossDocMode")}</h2>
          <span
            className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            {selectedNoteIds.length} {locale === "vi" ? "ghi chú" : "notes"} ·{" "}
            {selectedDocIds.length} {locale === "vi" ? "tài liệu" : "docs"}
          </span>
        </div>

        {totalSelected > 0 && (
          <button
            type="button"
            onClick={handleClearAll}
            className="text-xs font-medium cursor-pointer hover:underline"
            style={{ color: "var(--text-muted)" }}
          >
            {locale === "vi" ? "Bỏ chọn tất cả" : "Clear selection"}
          </button>
        )}
      </div>

      <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
        {t("crossDocSelectHint")}
      </p>

      {docs.length > 0 && (
        <div className="space-y-1.5">
          <div
            className="text-[11px] font-medium"
            style={{ color: "var(--text-muted)" }}
          >
            {t("crossDocDocsPicker")} ({selectedDocIds.length}/{MAX_SELECTED_DOCS})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {docs.map((d) => {
              const active = selectedDocIds.includes(d.id);
              const disabled = !active && docsAtCap;
              return (
                <button
                  key={d.id}
                  type="button"
                  disabled={disabled}
                  title={
                    disabled
                      ? locale === "vi"
                        ? `Tối đa ${MAX_SELECTED_DOCS} tài liệu`
                        : `Maximum ${MAX_SELECTED_DOCS} documents`
                      : d.title
                  }
                  onClick={() => !disabled && onToggleDoc(d.id)}
                  className="inline-flex max-w-full sm:max-w-[260px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "var(--bg-primary)",
                    borderColor: active
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  <BookOpen className="h-3 w-3 shrink-0" />
                  <span className="truncate">{d.title}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {notes.length > 0 && onToggleNote && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="text-[11px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              {locale === "vi" ? "Chọn ghi chú để đối chiếu:" : "Select notes to compare:"} ({selectedNoteIds.length}/{MAX_SELECTED_NOTES})
            </div>
            {notes.length > 6 && (
              <div
                className="flex items-center gap-1 rounded-lg border px-2 py-0.5 w-48"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <Search className="h-3 w-3 shrink-0 opacity-60" />
                <input
                  type="text"
                  value={sourceQuery}
                  onChange={(e) => setSourceQuery(e.target.value)}
                  placeholder={locale === "vi" ? "Lọc ghi chú..." : "Filter notes..."}
                  className="w-full bg-transparent text-[11px] outline-none"
                />
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto">
            {filteredNotes.map((n) => {
              const active = selectedNoteIds.includes(n.id);
              const isEmpty = n.hasContent === false;
              const disabled = isEmpty || (!active && notesAtCap);
              return (
                <button
                  key={n.id}
                  type="button"
                  disabled={disabled}
                  title={
                    isEmpty
                      ? locale === "vi"
                        ? "Ghi chú đang trống, chưa thể tổng hợp"
                        : "Empty note cannot be synthesized"
                      : disabled
                        ? locale === "vi"
                          ? `Tối đa ${MAX_SELECTED_NOTES} ghi chú`
                          : `Maximum ${MAX_SELECTED_NOTES} notes`
                        : n.title || "Untitled"
                  }
                  onClick={() => !disabled && onToggleNote(n.id)}
                  className="inline-flex max-w-full sm:max-w-[240px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "var(--bg-primary)",
                    borderColor: active
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  {active ? (
                    <CheckSquare className="h-3 w-3 shrink-0" />
                  ) : (
                    <Square className="h-3 w-3 shrink-0 opacity-50" />
                  )}
                  <FileText className="h-3 w-3 shrink-0 opacity-70" />
                  <span className="truncate">{n.title || "Untitled"}</span>
                  {isEmpty && (
                    <span className="text-[10px] opacity-70 shrink-0">
                      ({locale === "vi" ? "trống" : "empty"})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <input
          type="text"
          value={focusTopic}
          onChange={(e) => setFocusTopic(e.target.value)}
          placeholder={t("crossDocFocusPlaceholder")}
          className="flex-1 min-w-0 sm:min-w-[200px] w-full sm:w-auto rounded-xl border px-3 py-1.5 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        />
        <button
          type="button"
          disabled={!canRun}
          onClick={() => void runAction("compare_synthesize")}
          className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer hover:opacity-90 disabled:opacity-45"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          {loadingAction === "compare_synthesize" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          <span>{t("crossDocCompareBtn")}</span>
        </button>

        <button
          type="button"
          disabled={!canRun}
          onClick={() => void runAction("interleaved_flashcards")}
          className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer hover:opacity-85 disabled:opacity-45"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--accent)",
            color: "var(--accent)",
          }}
        >
          {loadingAction === "interleaved_flashcards" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Layers className="h-3.5 w-3.5" />
          )}
          <span>{t("crossDocInterleavedBtn")}</span>
        </button>
      </div>

      {statusBanners}
    </section>
  );
}
