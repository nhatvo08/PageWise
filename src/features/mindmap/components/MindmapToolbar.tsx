"use client";

import { Sparkles, Loader2, RefreshCw, StickyNote, X, Zap, Edit3, ArrowUpCircle } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { usePreferences } from "@/features/settings";
import type { NoteItem, SummaryFormat } from "@/contracts";
import { type MindmapSaveMode } from "../note-export";
import { MindmapSaveMenu } from "./MindmapSaveMenu";
import type { SummaryRecord } from "./MindmapPanel";

interface MindmapToolbarProps {
  scope: 'unit' | 'book';
  setScope: React.Dispatch<React.SetStateAction<'unit' | 'book'>>;
  t: ReturnType<typeof useApp>["t"];
  currentUnitLabel: string | undefined;
  currentUnit: number;
  format: SummaryFormat;
  setFormat: React.Dispatch<React.SetStateAction<SummaryFormat>>;
  locale: "vi" | "en";
  generating: boolean;
  upgrading?: boolean;
  editingManual?: boolean;
  handleGenerate: (forceRegenerate?: boolean) => Promise<void>;
  handleGenerateDeterministic: () => Promise<void>;
  handleUpgradeWithAi?: () => Promise<void>;
  onToggleManualEdit?: () => void;
  summaries: SummaryRecord[];
  activeId: string;
  handleSelectSummary: (id: string) => void;
  active: SummaryRecord | null;
  onSaveToNote: ((payload: { title: string; content: string; unitIndex: number | null; sourceType: 'summary'; tags?: string[]; properties?: Record<string, string>; }) => Promise<NoteItem | null>) | undefined;
  hasMermaid: boolean;
  hasSummary: boolean;
  savingNote: boolean;
  activeSavedToast: { summaryId: string; updatedAt: number; noteId: string; label: string; } | null;
  activeSavedNoteId: string | null;
  documentNotes: NoteItem[];
  handleSaveNewNote: (mode: MindmapSaveMode) => Promise<NoteItem | null>;
  onAppendToNote: ((payload: { noteId: string; content: string; tags?: string[]; properties?: Record<string, string>; }) => Promise<NoteItem | null>) | undefined;
  handleAppendExistingNote: (targetNote: NoteItem, mode: MindmapSaveMode) => Promise<void>;
  onOpenNote: ((noteId: string) => void) | undefined;
  handleRequestRegenerate: () => void;
  confirmRegenerate: boolean;
  setConfirmRegenerate: React.Dispatch<React.SetStateAction<boolean>>;
  handleSaveAndRegenerate: () => Promise<void>;
}

export function MindmapToolbar({
  scope, setScope, t, currentUnitLabel, currentUnit, format, setFormat, locale, generating,
  upgrading, editingManual, handleGenerate, handleGenerateDeterministic, handleUpgradeWithAi,
  onToggleManualEdit, summaries, activeId, handleSelectSummary, active, onSaveToNote, hasMermaid,
  hasSummary, savingNote, activeSavedToast, activeSavedNoteId, documentNotes,
  handleSaveNewNote, onAppendToNote, handleAppendExistingNote, onOpenNote,
  handleRequestRegenerate, confirmRegenerate, setConfirmRegenerate, handleSaveAndRegenerate,
}: MindmapToolbarProps) {
  const { selfStudyFocusMode } = usePreferences();
  const canUpgradeActive =
    !selfStudyFocusMode &&
    Boolean(handleUpgradeWithAi) &&
    (active?.sourceType === "deterministic" || active?.sourceType === "manual");
  return (
    <div
      className="border-b p-3 space-y-2 shrink-0"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <select
          value={scope}
          onChange={(e) => setScope(e.target.value as "book" | "unit")}
          className="rounded-lg border px-2 py-1 outline-none max-w-[165px]"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <option value="book">{t("scopeWholeBook")}</option>
          <option value="unit">
            {currentUnitLabel || `${t("scopeCurrentUnit")} (${currentUnit})`}
          </option>
        </select>

        <select
          value={format}
          onChange={(e) => setFormat(e.target.value as SummaryFormat)}
          className="rounded-lg border px-2 py-1 outline-none"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <option value="overview">
            {locale === "vi" ? "Tổng quan" : "Overview"}
          </option>
          <option value="study_guide">Study Guide</option>
          <option value="glossary">
            {locale === "vi" ? "Bảng thuật ngữ" : "Glossary"}
          </option>
          <option value="cheatsheet">Cheat Sheet</option>
        </select>

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={generating}
            onClick={() => void handleGenerateDeterministic()}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-50 hover:opacity-90"
            style={{
              backgroundColor: "rgba(16, 185, 129, 0.12)",
              borderColor: "rgba(16, 185, 129, 0.4)",
              color: "#059669",
            }}
            title={t("mindmapGenerateOfflineHint")}
          >
            {generating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Zap className="h-3.5 w-3.5" />
            )}
            <span>{t("mindmapGenerateOffline")}</span>
          </button>

          {!selfStudyFocusMode && (
            <button
              type="button"
              disabled={generating}
              onClick={() => void handleGenerate(false)}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {generating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>{t("generateSummary")}</span>
            </button>
          )}
        </div>
      </div>

      {summaries.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={activeId}
            onChange={(e) => handleSelectSummary(e.target.value)}
            className="flex-1 min-w-[140px] rounded-lg border px-2 py-1 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {summaries.map((s) => (
              <option key={s.id} value={s.id}>
                {s.scopeLabel}
              </option>
            ))}
          </select>

          {active && onSaveToNote && (
            <MindmapSaveMenu
              hasMermaid={hasMermaid}
              hasSummary={hasSummary}
              saving={savingNote}
              justSavedLabel={activeSavedToast?.label ?? null}
              savedNoteId={activeSavedNoteId}
              documentNotes={documentNotes}
              onSaveNew={async (mode) => {
                await handleSaveNewNote(mode);
              }}
              onAppendExisting={
                onAppendToNote ? handleAppendExistingNote : undefined
              }
              onOpenNote={onOpenNote}
            />
          )}

          {active && onToggleManualEdit && (
            <button
              type="button"
              onClick={onToggleManualEdit}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer shrink-0"
              style={{
                backgroundColor: editingManual ? "var(--accent-soft)" : "var(--bg-elevated)",
                borderColor: editingManual ? "var(--accent)" : "var(--border-subtle)",
                color: editingManual ? "var(--accent)" : "var(--text-primary)",
              }}
              title={t("mindmapManualEditTitle")}
            >
              <Edit3 className="h-3 w-3" />
              <span className="hidden sm:inline">{t("mindmapManualEditBtn")}</span>
            </button>
          )}

          {canUpgradeActive && handleUpgradeWithAi && (
            <button
              type="button"
              disabled={upgrading || generating}
              onClick={() => void handleUpgradeWithAi()}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-50 shrink-0"
              style={{
                backgroundColor: "var(--accent-soft)",
                borderColor: "var(--accent)",
                color: "var(--accent)",
              }}
              title={t("mindmapAiDeepenHint")}
            >
              {upgrading ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <ArrowUpCircle className="h-3 w-3" />
              )}
              <span>{t("mindmapAiDeepenBtn")}</span>
            </button>
          )}

          <button
            type="button"
            disabled={generating || savingNote || !active}
            onClick={handleRequestRegenerate}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-50 shrink-0"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
            title={locale === "vi" ? "Tạo lại" : "Regenerate"}
          >
            <RefreshCw
              className={`h-3 w-3 ${generating ? "animate-spin" : ""}`}
            />
          </button>
        </div>
      )}

      {/* Inline Unsaved Regenerate Guard */}
      {confirmRegenerate && active && (
        <div
          className="rounded-xl border px-3 py-2.5 text-xs space-y-2"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--accent)",
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <StickyNote
                className="h-3.5 w-3.5 shrink-0 mt-0.5"
                style={{ color: "var(--accent)" }}
              />
              <span style={{ color: "var(--text-primary)" }}>
                {t("regenerateUnsavedWarning")}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setConfirmRegenerate(false)}
              className="p-0.5 cursor-pointer opacity-60 hover:opacity-100"
              aria-label={t("cancel")}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={savingNote || generating}
              onClick={() => void handleSaveAndRegenerate()}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {savingNote ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <StickyNote className="h-3 w-3" />
              )}
              <span>{t("saveAndRegenerate")}</span>
            </button>
            <button
              type="button"
              disabled={savingNote || generating}
              onClick={() => void handleGenerate(true)}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-50 hover:opacity-85"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <span>{t("regenerateOverwrite")}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
