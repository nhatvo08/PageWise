"use client";

import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Layers,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Pin,
  Trash2,
} from "lucide-react";
import type { useApp } from "@/components/providers/AppProvider";
import type { NoteCategory, NoteItem } from "@/contracts";
import { AnchoredMenu } from "./AnchoredMenu";

type Translator = ReturnType<typeof useApp>["t"];

export function NoteToolbarSaveStatus({
  saveState,
  locale,
  t,
  onRetry,
}: {
  saveState: "saved" | "saving" | "error" | "idle";
  locale: "vi" | "en";
  t: Translator;
  onRetry: () => void;
}) {
  if (saveState === "error") {
    return (
      <button
        type="button"
        onClick={onRetry}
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
    );
  }
  return (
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
  );
}

interface NoteToolbarMoreMenuProps {
  t: Translator;
  moreBtnRef: React.RefObject<HTMLButtonElement | null>;
  showMoreMenu: boolean;
  onToggleMoreMenu: () => void;
  onCloseMoreMenu: () => void;
  markDirty: () => void;
  isPinned: boolean;
  setIsPinned: React.Dispatch<React.SetStateAction<boolean>>;
  handleCopyMarkdown: () => void;
  copied: boolean;
  onCreateFlashcardFromNote: ((note: NoteItem) => void) | undefined;
  handleManualFlashcard: () => Promise<void>;
  noteId: string | null;
  handleOpenInVault: () => Promise<void>;
  expanded: boolean;
  setExpanded: React.Dispatch<React.SetStateAction<boolean>>;
  onDelete: ((note: NoteItem) => void) | undefined;
  editVersionRef: React.RefObject<number>;
  savedVersionRef: React.RefObject<number>;
  deletedRef: React.RefObject<boolean>;
  persistNote: (leaving?: boolean) => Promise<NoteItem | null>;
  onBack: (skipRefresh?: boolean) => void;
  initialNote: NoteItem | null;
  effectiveDocId: string | null;
  folderId: string | null;
  title: string;
  content: string;
  category: NoteCategory;
  tags: string[];
  aliases: string[];
  unitIndex: number | null;
  unitLabel: string;
}

export function NoteToolbarMoreMenu({
  t,
  moreBtnRef,
  showMoreMenu,
  onToggleMoreMenu,
  onCloseMoreMenu,
  markDirty,
  isPinned,
  setIsPinned,
  handleCopyMarkdown,
  copied,
  onCreateFlashcardFromNote,
  handleManualFlashcard,
  noteId,
  handleOpenInVault,
  expanded,
  setExpanded,
  onDelete,
  editVersionRef,
  savedVersionRef,
  deletedRef,
  persistNote,
  onBack,
  initialNote,
  effectiveDocId,
  folderId,
  title,
  content,
  category,
  tags,
  aliases,
  unitIndex,
  unitLabel,
}: NoteToolbarMoreMenuProps) {
  const handleDeleteClick = () => {
    if (!noteId || !onDelete) return;
    onCloseMoreMenu();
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
  };

  return (
    <>
      <button
        ref={moreBtnRef}
        type="button"
        onClick={onToggleMoreMenu}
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
        onClose={onCloseMoreMenu}
        align="right"
        width={216}
      >
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onCloseMoreMenu();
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
            onCloseMoreMenu();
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
            onCloseMoreMenu();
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
              onClick={handleDeleteClick}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-secondary)] cursor-pointer"
              style={{ color: "var(--danger)" }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{t("delete")}</span>
            </button>
          </>
        )}
      </AnchoredMenu>
    </>
  );
}
