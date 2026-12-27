"use client";

import { ArrowLeft, Check, FileText } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { type NoteTemplate } from "@/lib/learning/note-templates";
import type { NoteCategory, NoteItem } from "@/contracts";
import { AnchoredMenu } from "./AnchoredMenu";
import { NoteAiMenu } from "./NoteAiMenu";
import { NoteDownloadMenu } from "./NoteDownloadMenu";
import type { NoteAiAction } from "../schemas";
import {
  NoteToolbarMoreMenu,
  NoteToolbarSaveStatus,
} from "./NoteToolbarParts";

interface NoteToolbarProps {
  handleBack: () => Promise<void>;
  backLabel: string | undefined;
  t: ReturnType<typeof useApp>["t"];
  saveState: 'saved' | 'saving' | 'error' | 'idle';
  persistNote: (leaving?: boolean) => Promise<NoteItem | null>;
  locale: "vi" | "en";
  templatesBtnRef: React.RefObject<HTMLButtonElement | null>;
  setShowTemplates: React.Dispatch<React.SetStateAction<boolean>>;
  setShowAiMenu: React.Dispatch<React.SetStateAction<boolean>>;
  setShowMoreMenu: React.Dispatch<React.SetStateAction<boolean>>;
  showTemplates: boolean;
  availableTemplates: NoteTemplate[];
  applyTemplate: (tpl: NoteTemplate) => void;
  showAiMenu: boolean;
  aiLoading: string | null;
  effectiveDocId: string | null;
  content: string;
  handleRunAi: (action: NoteAiAction) => Promise<void>;
  initialNote: NoteItem | null;
  noteId: string | null;
  title: string;
  folderId: string | null;
  category: NoteCategory;
  tags: string[];
  aliases: string[];
  isPinned: boolean;
  unitIndex: number | null;
  unitLabel: string;
  moreBtnRef: React.RefObject<HTMLButtonElement | null>;
  showMoreMenu: boolean;
  markDirty: () => void;
  setIsPinned: React.Dispatch<React.SetStateAction<boolean>>;
  handleCopyMarkdown: () => void;
  copied: boolean;
  onCreateFlashcardFromNote: ((note: NoteItem) => void) | undefined;
  handleManualFlashcard: () => Promise<void>;
  handleOpenInVault: () => Promise<void>;
  setExpanded: React.Dispatch<React.SetStateAction<boolean>>;
  expanded: boolean;
  onDelete: ((note: NoteItem) => void) | undefined;
  editVersionRef: React.RefObject<number>;
  savedVersionRef: React.RefObject<number>;
  deletedRef: React.RefObject<boolean>;
  onBack: (skipRefresh?: boolean) => void;
}

export function NoteToolbar({
  handleBack, backLabel, t, saveState, persistNote, locale, templatesBtnRef, setShowTemplates,
  setShowAiMenu, setShowMoreMenu, showTemplates, availableTemplates, applyTemplate,
  showAiMenu, aiLoading, effectiveDocId, content, handleRunAi, initialNote, noteId, title,
  folderId, category, tags, aliases, isPinned, unitIndex, unitLabel, moreBtnRef, showMoreMenu,
  markDirty, setIsPinned, handleCopyMarkdown, copied, onCreateFlashcardFromNote,
  handleManualFlashcard, handleOpenInVault, setExpanded, expanded, onDelete, editVersionRef,
  savedVersionRef, deletedRef, onBack,
}: NoteToolbarProps) {
  return (
    <div
      className="flex items-center justify-between gap-1.5 border-b px-2.5 py-1.5 shrink-0"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <button
          type="button"
          onClick={() => void handleBack()}
          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium cursor-pointer hover:opacity-80 max-w-[150px]"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
          title={backLabel || t("backToList")}
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{backLabel || t("backToList")}</span>
        </button>

        <NoteToolbarSaveStatus
          saveState={saveState}
          locale={locale}
          t={t}
          onRetry={() => void persistNote()}
        />
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          ref={templatesBtnRef}
          type="button"
          onClick={() => {
            setShowTemplates((v) => !v);
            setShowAiMenu(false);
            setShowMoreMenu(false);
          }}
          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer hover:opacity-80"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
          title={t("chooseTemplate")}
        >
          <FileText className="h-3 w-3" />
          <span className="hidden sm:inline">{t("chooseTemplate")}</span>
        </button>
        <AnchoredMenu
          open={showTemplates}
          anchorRef={templatesBtnRef}
          onClose={() => setShowTemplates(false)}
          align="right"
          width={248}
        >
          {availableTemplates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              role="menuitem"
              onClick={() => applyTemplate(tpl)}
              className="w-full rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-secondary)] cursor-pointer transition-colors"
            >
              <div className="text-xs font-semibold">{tpl.label[locale]}</div>
              <div
                className="text-[10px]"
                style={{ color: "var(--text-muted)" }}
              >
                {tpl.description[locale]}
              </div>
            </button>
          ))}
        </AnchoredMenu>

        <NoteAiMenu
          open={showAiMenu}
          loadingAction={aiLoading}
          hasDocument={Boolean(effectiveDocId)}
          hasContent={Boolean(content.trim())}
          onToggle={() => {
            setShowAiMenu((v) => !v);
            setShowTemplates(false);
            setShowMoreMenu(false);
          }}
          onClose={() => setShowAiMenu(false)}
          onRunAction={(action) => void handleRunAi(action)}
          className="relative"
        />

        <NoteDownloadMenu
          note={{
            ...initialNote,
            id: noteId ?? undefined,
            documentId: effectiveDocId,
            title,
            content,
            folderId,
            category,
            tags,
            aliases,
            isPinned,
            unitIndex,
            unitLabel,
          }}
        />

        <NoteToolbarMoreMenu
          t={t}
          moreBtnRef={moreBtnRef}
          showMoreMenu={showMoreMenu}
          onToggleMoreMenu={() => {
            setShowMoreMenu((v) => !v);
            setShowTemplates(false);
            setShowAiMenu(false);
          }}
          onCloseMoreMenu={() => setShowMoreMenu(false)}
          markDirty={markDirty}
          isPinned={isPinned}
          setIsPinned={setIsPinned}
          handleCopyMarkdown={handleCopyMarkdown}
          copied={copied}
          onCreateFlashcardFromNote={onCreateFlashcardFromNote}
          handleManualFlashcard={handleManualFlashcard}
          noteId={noteId}
          handleOpenInVault={handleOpenInVault}
          expanded={expanded}
          setExpanded={setExpanded}
          onDelete={onDelete}
          editVersionRef={editVersionRef}
          savedVersionRef={savedVersionRef}
          deletedRef={deletedRef}
          persistNote={persistNote}
          onBack={onBack}
          initialNote={initialNote}
          effectiveDocId={effectiveDocId}
          folderId={folderId}
          title={title}
          content={content}
          category={category}
          tags={tags}
          aliases={aliases}
          unitIndex={unitIndex}
          unitLabel={unitLabel}
        />

        <button
          type="button"
          onClick={() => void persistNote()}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium cursor-pointer hover:opacity-90"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
          title={`${t("save")} (Ctrl+S)`}
        >
          <Check className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{t("save")}</span>
        </button>
      </div>
    </div>
  );
}
