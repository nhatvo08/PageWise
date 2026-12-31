"use client";

import React from "react";
import { FolderOpen, Loader2, Paperclip, Plus } from "lucide-react";
import { WorkspaceUploadButtons } from "@/components/shared/WorkspaceUploadButtons";
import type { ChatWorkspaceFileItem } from "../types";
import {
  fileListToWorkspaceEntries,
  type UploadableWorkspaceEntry,
} from "../hooks/useWorkspaceFiles";

export interface HiddenUploadInputsProps {
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onUploadFiles: ((files: File[]) => void) | undefined;
  readImageFile: (file: File) => void;
  workspaceFileInputRef: React.RefObject<HTMLInputElement | null>;
  workspaceFolderInputRef: React.RefObject<HTMLInputElement | null>;
  onUploadWorkspaceEntries: ((entries: UploadableWorkspaceEntry[]) => void) | undefined;
  setWorkspaceDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export function HiddenUploadInputs({
  fileInputRef,
  onUploadFiles,
  readImageFile,
  workspaceFileInputRef,
  workspaceFolderInputRef,
  onUploadWorkspaceEntries,
  setWorkspaceDrawerOpen,
}: HiddenUploadInputsProps) {
  const handleWorkspaceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length && onUploadWorkspaceEntries) {
      onUploadWorkspaceEntries(fileListToWorkspaceEntries(e.target.files));
      setWorkspaceDrawerOpen(true);
    }
    e.target.value = "";
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,.txt,.md,.csv,.json,.docx,audio/mpeg,audio/wav,audio/webm,audio/ogg"
        className="hidden"
        onChange={(e) => {
          const list = e.target.files ? Array.from(e.target.files) : [];
          if (list.length > 0) {
            if (onUploadFiles) onUploadFiles(list);
            else if (list[0]) readImageFile(list[0]);
          }
          e.target.value = "";
        }}
      />
      <input
        ref={workspaceFileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleWorkspaceChange}
      />
      <input
        ref={workspaceFolderInputRef}
        type="file"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={handleWorkspaceChange}
      />
    </>
  );
}

export interface PlusAttachMenuProps {
  plusMenuRef: React.RefObject<HTMLDivElement | null>;
  plusOpen: boolean;
  setPlusOpen: React.Dispatch<React.SetStateAction<boolean>>;
  streaming: boolean;
  uploadingAttachments: boolean;
  workspaceUploading: boolean;
  locale: "vi" | "en";
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onUploadWorkspaceEntries: ((entries: UploadableWorkspaceEntry[]) => void) | undefined;
  setWorkspaceDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  workspaceFiles: ChatWorkspaceFileItem[];
  workspaceDrawerOpen: boolean;
  workspaceFileInputRef: React.RefObject<HTMLInputElement | null>;
  workspaceFolderInputRef: React.RefObject<HTMLInputElement | null>;
}

export function PlusAttachMenu({
  plusMenuRef,
  plusOpen,
  setPlusOpen,
  streaming,
  uploadingAttachments,
  workspaceUploading,
  locale,
  fileInputRef,
  onUploadWorkspaceEntries,
  setWorkspaceDrawerOpen,
  workspaceFiles,
  workspaceDrawerOpen,
  workspaceFileInputRef,
  workspaceFolderInputRef,
}: PlusAttachMenuProps) {
  return (
    <div ref={plusMenuRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setPlusOpen((v) => !v)}
        disabled={streaming || uploadingAttachments || workspaceUploading}
        className="flex h-10 w-10 items-center justify-center rounded-xl border shrink-0 cursor-pointer hover:opacity-85 disabled:opacity-45"
        style={{
          backgroundColor: plusOpen ? "var(--bg-secondary)" : "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-secondary)",
        }}
        title={
          locale === "vi"
            ? "Đính kèm tệp, Workspace Tệp/Thư mục, ZIP"
            : "Attach files, Workspace Files/Folders, ZIP"
        }
      >
        {uploadingAttachments || workspaceUploading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Plus className="h-4 w-4" />
        )}
      </button>

      {plusOpen && (
        <div
          className="absolute bottom-full left-0 mb-2 z-40 w-60 rounded-2xl border p-1.5 shadow-xl space-y-0.5"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => {
              setPlusOpen(false);
              fileInputRef.current?.click();
            }}
            className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
            style={{ color: "var(--text-primary)" }}
          >
            <Paperclip className="h-4 w-4 opacity-75" />
            <span>
              {locale === "vi" ? "Tải tệp / ảnh / PDF" : "Upload files / images / PDF"}
            </span>
          </button>

          {onUploadWorkspaceEntries && (
            <>
              <div className="my-1 border-t" style={{ borderColor: "var(--border-subtle)" }} />
              <button
                type="button"
                onClick={() => {
                  setPlusOpen(false);
                  setWorkspaceDrawerOpen((v) => !v);
                }}
                className="w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
                style={{ color: "var(--text-primary)" }}
              >
                <span className="inline-flex items-center gap-2.5">
                  <FolderOpen
                    className="h-4 w-4"
                    style={{
                      color:
                        workspaceFiles.length > 0 || workspaceDrawerOpen
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                    }}
                  />
                  <span>{locale === "vi" ? "Workspace Tệp/Thư mục" : "Workspace Files"}</span>
                </span>
                {workspaceFiles.length > 0 && (
                  <span
                    className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                    style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
                  >
                    {workspaceFiles.length}
                  </span>
                )}
              </button>

              <WorkspaceUploadButtons
                disabled={workspaceUploading}
                onPick={(kind) => {
                  setPlusOpen(false);
                  const input = kind === "file" ? workspaceFileInputRef : workspaceFolderInputRef;
                  input.current?.click();
                }}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}
