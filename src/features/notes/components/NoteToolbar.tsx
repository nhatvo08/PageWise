"use client";

import {
  ArrowLeft, Maximize2, Minimize2, Pin, Check, Copy, Layers, Trash2, FileText, ExternalLink,
  AlertCircle, MoreHorizontal,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { type NoteTemplate } from "@/lib/learning/note-templates";
import type { NoteCategory, NoteItem } from "@/contracts";
import { AnchoredMenu } from "./AnchoredMenu";
import { NoteAiMenu } from "./NoteAiMenu";
import { NoteDownloadMenu } from "./NoteDownloadMenu";
import type { NoteAiAction } from "../schemas";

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

        {saveState === "error" ? (
          <button
            type="button"
            onClick={() => void persistNote()}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer shrink-0"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
            title={
              locale === "vi"
                ? "Lưu thất bại — bấm thử lại"
                : "Save failed — click to retry"
            }
          >
            <AlertCircle className="h-3 w-3" />
            <span>{locale === "vi" ? "Thử lại" : "Retry"}</span>
          </button>
        ) : (
          <span
            className="text-[10px] font-medium px-1 truncate"
            style={{ color: "var(--text-muted)" }}
          >
            {saveState === "saving"
              ? t("autoSaving")
              : saveState === "saved"
                ? t("autoSaved")
                : ""}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {/* Templates Menu (AnchoredMenu) */}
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

        {/* AI Assist Menu */}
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

        <NoteDownloadMenu note={{
          ...initialNote, id: noteId ?? undefined, documentId: effectiveDocId,
          title, content, folderId, category, tags, aliases, isPinned, unitIndex, unitLabel,
        }} />

        {/* More Actions Menu (AnchoredMenu) */}
        <button
          ref={moreBtnRef}
          type="button"
          onClick={() => {
            setShowMoreMenu((v) => !v);
            setShowTemplates(false);
            setShowAiMenu(false);
          }}
          className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
          title={t("moreActions")}
          aria-label={t("moreActions")}
        >
          <MoreHorizontal className="h-3.5 w-3.5" />
        </button>
        <AnchoredMenu
          open={showMoreMenu}
          anchorRef={moreBtnRef}
          onClose={() => setShowMoreMenu(false)}
          align="right"
          width={216}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setShowMoreMenu(false);
              markDirty();
              setIsPinned((p) => !p);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-secondary)] cursor-pointer"
          >
            <Pin
              className="h-3.5 w-3.5"
              style={{ color: isPinned ? "var(--accent)" : undefined }}
            />
            <span>{isPinned ? t("unpinNote") : t("pinNote")}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setShowMoreMenu(false);
              handleCopyMarkdown();
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-secondary)] cursor-pointer"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-green-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copied ? t("copied") : t("copyMarkdown")}</span>
          </button>
          {onCreateFlashcardFromNote && (
            <button
              type="button"
              role="menuitem"
              onClick={() => void handleManualFlashcard()}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-secondary)] cursor-pointer"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>{t("actionFlashcard")}</span>
            </button>
          )}
          {noteId && (
            <button
              type="button"
              role="menuitem"
              onClick={() => void handleOpenInVault()}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-secondary)] cursor-pointer"
              style={{ color: "var(--accent)" }}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{t("vaultOpenInVault")}</span>
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setShowMoreMenu(false);
              setExpanded((e) => !e);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-secondary)] cursor-pointer"
          >
            {expanded ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
            <span>{expanded ? t("collapseEditor") : t("expandEditor")}</span>
          </button>
          {noteId && onDelete && (
            <>
              <div
                className="my-1 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setShowMoreMenu(false);
                  if (editVersionRef.current > savedVersionRef.current) void persistNote(true);
                  deletedRef.current = true;
                  onDelete({
                    id: noteId,
                    documentId: effectiveDocId,
                    folderId,
                    title,
                    content,
                    category,
                    tags,
                    aliases,
                    properties: initialNote?.properties ?? {},
                    dailyDate: initialNote?.dailyDate ?? null,
                    unitIndex,
                    unitLabel,
                    isPinned,
                    sourceType: initialNote?.sourceType ?? "manual",
                    createdAt: initialNote?.createdAt ?? Date.now(),
                    updatedAt: Date.now(),
                  });
                  onBack(true);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-secondary)] cursor-pointer"
                style={{ color: "var(--danger)" }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{t("delete")}</span>
              </button>
            </>
          )}
        </AnchoredMenu>

        {/* Save Button */}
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
