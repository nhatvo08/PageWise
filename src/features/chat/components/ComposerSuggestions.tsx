"use client";

import { AtSign, BookOpen, Paperclip, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { TextSelectionInfo } from "@/contracts";
import type { ChatAttachmentItem, ChatWorkspaceFileItem, PinnedContextItem } from "../types";
import { type UploadableWorkspaceEntry } from "../hooks/useWorkspaceFiles";
import { WorkspaceFilesDrawer } from "./WorkspaceFilesBar";

interface ComposerSuggestionsProps {
  onUploadWorkspaceEntries: ((entries: UploadableWorkspaceEntry[]) => void) | undefined;
  onRemoveWorkspaceFile: ((id: string) => void) | undefined;
  workspaceFiles: ChatWorkspaceFileItem[];
  workspaceUploading: boolean;
  workspaceNotice: string | null;
  locale: "vi" | "en";
  workspaceDrawerOpen: boolean;
  setWorkspaceDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  workspaceFileInputRef: React.RefObject<HTMLInputElement | null>;
  workspaceFolderInputRef: React.RefObject<HTMLInputElement | null>;
  onOpenWorkspaceFile: ((file: ChatWorkspaceFileItem) => void) | undefined;
  onClearWorkspaceNotice: (() => void) | undefined;
  pinnedContexts: PinnedContextItem[];
  onRemovePinnedContext: ((id: string) => void) | undefined;
  pageSnapshot: string | null;
  pageSnapshotUnit: number | null;
  currentUnit: number;
  onClearPageSnapshot: (() => void) | undefined;
  attachedSelection: TextSelectionInfo | null;
  t: ReturnType<typeof useApp>["t"];
  onClearSelection: () => void;
  attachments: ChatAttachmentItem[];
  onRemoveAttachment: ((id: string) => void) | undefined;
  attachedImage: string | null;
  onClearImage: () => void;
}

export function ComposerSuggestions({
  onUploadWorkspaceEntries, onRemoveWorkspaceFile, workspaceFiles, workspaceUploading,
  workspaceNotice, locale, workspaceDrawerOpen, setWorkspaceDrawerOpen, workspaceFileInputRef,
  workspaceFolderInputRef, onOpenWorkspaceFile, onClearWorkspaceNotice, pinnedContexts,
  onRemovePinnedContext, pageSnapshot, pageSnapshotUnit, currentUnit, onClearPageSnapshot,
  attachedSelection, t, onClearSelection, attachments, onRemoveAttachment, attachedImage,
  onClearImage,
}: ComposerSuggestionsProps) {
  return (
    <>
      {onUploadWorkspaceEntries && onRemoveWorkspaceFile && (
        <WorkspaceFilesDrawer
          files={workspaceFiles}
          uploading={workspaceUploading}
          notice={workspaceNotice}
          locale={locale}
          open={workspaceDrawerOpen}
          onToggleOpen={() => setWorkspaceDrawerOpen((v) => !v)}
          onTriggerUploadFiles={() => workspaceFileInputRef.current?.click()}
          onTriggerUploadFolder={() => workspaceFolderInputRef.current?.click()}
          onOpenFile={onOpenWorkspaceFile}
          onRemoveFile={onRemoveWorkspaceFile}
          onClearNotice={onClearWorkspaceNotice}
        />
      )}

      {pinnedContexts.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          {pinnedContexts.map((pin) => (
            <span
              key={pin.id}
              className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium max-w-[200px]"
              style={{
                backgroundColor: "var(--accent-soft)",
                borderColor: "var(--accent)",
                color: "var(--accent)",
              }}
            >
              <AtSign className="h-2.5 w-2.5 shrink-0" />
              <span className="truncate">{pin.label}</span>
              {onRemovePinnedContext && (
                <button
                  type="button"
                  onClick={() => onRemovePinnedContext(pin.id)}
                  className="cursor-pointer opacity-75 hover:opacity-100 shrink-0"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      {pageSnapshot && (
        <div
          className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--accent)",
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={pageSnapshot}
              alt="Page snapshot"
              className="h-11 w-9 rounded object-cover border shrink-0"
              style={{ borderColor: "var(--border-subtle)" }}
            />
            <span
              className="text-[11px] font-medium truncate"
              style={{ color: "var(--text-secondary)" }}
            >
              {locale === "vi"
                ? `Ảnh trang ${pageSnapshotUnit ?? currentUnit} (Visual Page Awareness)`
                : `Page ${pageSnapshotUnit ?? currentUnit} snapshot (Visual Page Awareness)`}
            </span>
          </div>
          {onClearPageSnapshot && (
            <button
              type="button"
              onClick={onClearPageSnapshot}
              className="p-0.5 cursor-pointer shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {attachedSelection && (
        <div
          className="flex items-start justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "var(--accent)",
          }}
        >
          <div className="min-w-0">
            <div
              className="text-[10px] font-semibold flex items-center gap-1"
              style={{ color: "var(--accent)" }}
            >
              <BookOpen className="h-3 w-3" />
              <span>
                {t("chatScopeSelection")} · {attachedSelection.unitLabel}
              </span>
            </div>
            <p className="line-clamp-2 text-[11px] mt-0.5">
              “{attachedSelection.text}”
            </p>
          </div>
          <button
            type="button"
            onClick={onClearSelection}
            className="p-0.5 cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {attachments.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] max-w-[220px]"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--accent)",
                color: "var(--text-primary)",
              }}
            >
              {att.kind === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={att.url}
                  alt={att.name}
                  className="h-5 w-5 rounded object-cover shrink-0"
                />
              ) : (
                <Paperclip
                  className="h-3 w-3 shrink-0"
                  style={{ color: "var(--accent)" }}
                />
              )}
              <span className="truncate">{att.name}</span>
              {onRemoveAttachment && (
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.id)}
                  className="cursor-pointer opacity-70 hover:opacity-100 shrink-0"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {attachedImage && (
        <div
          className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--accent)",
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={attachedImage}
              alt="Attached"
              className="h-11 w-14 rounded object-cover border shrink-0"
              style={{ borderColor: "var(--border-subtle)" }}
            />
            <span
              className="text-[11px] font-medium truncate"
              style={{ color: "var(--text-secondary)" }}
            >
              {locale === "vi"
                ? "Ảnh đính kèm (AI Vision)"
                : "Attached image (AI Vision)"}
            </span>
          </div>
          <button
            type="button"
            onClick={onClearImage}
            className="p-0.5 cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
