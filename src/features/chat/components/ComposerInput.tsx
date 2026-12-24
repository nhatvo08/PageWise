"use client";

import { FolderOpen, FolderPlus, Loader2, Paperclip, Plus, Send, Square, Upload } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { ChatAttachmentItem, ChatWorkspaceFileItem, PinnedContextItem } from "../types";
import { fileListToWorkspaceEntries, type UploadableWorkspaceEntry } from "../hooks/useWorkspaceFiles";
import type { SlashCommandDef } from "../slash-commands";

interface ComposerInputProps {
  sessionReady: boolean;
  workspaceUploading: boolean;
  onSend: () => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onUploadFiles: ((files: File[]) => void) | undefined;
  readImageFile: (file: File) => void;
  workspaceFileInputRef: React.RefObject<HTMLInputElement | null>;
  onUploadWorkspaceEntries: ((entries: UploadableWorkspaceEntry[]) => void) | undefined;
  setWorkspaceDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  workspaceFolderInputRef: React.RefObject<HTMLInputElement | null>;
  plusMenuRef: React.RefObject<HTMLDivElement | null>;
  setPlusOpen: React.Dispatch<React.SetStateAction<boolean>>;
  streaming: boolean;
  uploadingAttachments: boolean;
  plusOpen: boolean;
  locale: "vi" | "en";
  workspaceFiles: ChatWorkspaceFileItem[];
  workspaceDrawerOpen: boolean;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  input: string;
  setMentionDismissed: React.Dispatch<React.SetStateAction<boolean>>;
  setSlashDismissed: React.Dispatch<React.SetStateAction<boolean>>;
  onInputChange: (val: string) => void;
  handlePaste: (e: React.ClipboardEvent<HTMLTextAreaElement>) => void;
  slashMatch: RegExpExecArray | null;
  slashItems: SlashCommandDef[];
  mentionMatch: RegExpExecArray | null;
  mentionItems: PinnedContextItem[];
  setMenuActiveIndex: React.Dispatch<React.SetStateAction<number>>;
  menuActiveIndex: number;
  onAddPinnedContext: ((item: PinnedContextItem) => void) | undefined;
  t: ReturnType<typeof useApp>["t"];
  videoStudy: boolean | undefined;
  onStop: () => void;
  attachedImage: string | null;
  pageSnapshot: string | null;
  attachments: ChatAttachmentItem[];
}

export function ComposerInput({
  sessionReady, workspaceUploading, onSend, fileInputRef, onUploadFiles, readImageFile,
  workspaceFileInputRef, onUploadWorkspaceEntries, setWorkspaceDrawerOpen,
  workspaceFolderInputRef, plusMenuRef, setPlusOpen, streaming, uploadingAttachments,
  plusOpen, locale, workspaceFiles, workspaceDrawerOpen, textareaRef, input,
  setMentionDismissed, setSlashDismissed, onInputChange, handlePaste, slashMatch, slashItems,
  mentionMatch, mentionItems, setMenuActiveIndex, menuActiveIndex, onAddPinnedContext, t,
  videoStudy, onStop, attachedImage, pageSnapshot, attachments,
}: ComposerInputProps) {
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (sessionReady && !workspaceUploading) onSend();
        }}
        className="flex items-end gap-2"
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,.txt,.md,.csv,.json,.docx,audio/mpeg,audio/wav,audio/webm,audio/ogg"
          className="hidden"
          onChange={(e) => {
            const list = e.target.files ? Array.from(e.target.files) : [];
            if (list.length > 0) {
              if (onUploadFiles) {
                onUploadFiles(list);
              } else if (list[0]) {
                readImageFile(list[0]);
              }
            }
            e.target.value = "";
          }}
        />
        <input
          ref={workspaceFileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length && onUploadWorkspaceEntries) {
              onUploadWorkspaceEntries(fileListToWorkspaceEntries(e.target.files));
              setWorkspaceDrawerOpen(true);
            }
            e.target.value = "";
          }}
        />
        <input
          ref={workspaceFolderInputRef}
          type="file"
          multiple
          webkitdirectory=""
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length && onUploadWorkspaceEntries) {
              onUploadWorkspaceEntries(fileListToWorkspaceEntries(e.target.files));
              setWorkspaceDrawerOpen(true);
            }
            e.target.value = "";
          }}
        />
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
                  {locale === "vi"
                    ? "Tải tệp / ảnh / PDF"
                    : "Upload files / images / PDF"}
                </span>
              </button>

              {onUploadWorkspaceEntries && (
                <>
                  <div
                    className="my-1 border-t"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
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
                      <span>
                        {locale === "vi"
                          ? "Workspace Tệp/Thư mục"
                          : "Workspace Files"}
                      </span>
                    </span>
                    {workspaceFiles.length > 0 && (
                      <span
                        className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: "var(--accent-soft)",
                          color: "var(--accent)",
                        }}
                      >
                        {workspaceFiles.length}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={workspaceUploading}
                    onClick={() => {
                      setPlusOpen(false);
                      workspaceFileInputRef.current?.click();
                    }}
                    className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)] disabled:opacity-50"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Upload className="h-4 w-4 opacity-75" />
                    <span>{locale === "vi" ? "+ Tệp / ZIP" : "+ File / ZIP"}</span>
                  </button>

                  <button
                    type="button"
                    disabled={workspaceUploading}
                    onClick={() => {
                      setPlusOpen(false);
                      workspaceFolderInputRef.current?.click();
                    }}
                    className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)] disabled:opacity-50"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <FolderPlus className="h-4 w-4 opacity-75" />
                    <span>{locale === "vi" ? "+ Thư mục" : "+ Folder"}</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        <textarea
          ref={textareaRef}
          rows={1}
          maxLength={32000}
          value={input}
          onChange={(e) => {
            setMentionDismissed(false);
            setSlashDismissed(false);
            onInputChange(e.target.value);
          }}
          onPaste={handlePaste}
          onKeyDown={(e) => {
            const hasSlashMenu = slashMatch && slashItems.length > 0;
            const hasMentionMenu = mentionMatch && mentionItems.length > 0;
            if (hasSlashMenu || hasMentionMenu) {
              const count = hasSlashMenu ? slashItems.length : mentionItems.length;
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setMenuActiveIndex((i) => (i + 1) % count);
                return;
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setMenuActiveIndex((i) => (i - 1 + count) % count);
                return;
              }
              if (e.key === "Escape") {
                e.preventDefault();
                setMentionDismissed(true);
                setSlashDismissed(true);
                return;
              }
              if (
                (e.key === "Tab" || (e.key === "Enter" && !e.shiftKey)) &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                if (hasSlashMenu) {
                  const chosen = slashItems[menuActiveIndex % slashItems.length];
                  if (chosen) {
                    setSlashDismissed(true);
                    onInputChange(`${chosen.command} `);
                  }
                } else if (hasMentionMenu && onAddPinnedContext) {
                  const chosen = mentionItems[menuActiveIndex % mentionItems.length];
                  if (chosen) {
                    onAddPinnedContext(chosen);
                    const cleaned = input
                      .replace(/(?:^|\s)@[^\s@]{0,40}$/, " ")
                      .trimStart();
                    onInputChange(cleaned);
                  }
                }
                return;
              }
            } else if (e.key === "Escape" && (mentionMatch || slashMatch)) {
              e.preventDefault();
              setMentionDismissed(true);
              setSlashDismissed(true);
              return;
            }
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              if (sessionReady && !workspaceUploading) onSend();
            }
          }}
          placeholder={t(videoStudy ? "videoAiQuestion" : "chatPlaceholder")}
          className="flex-1 resize-none overflow-y-auto pw-chat-scroll-subtle rounded-xl border px-3 py-2 text-sm outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            minHeight: "44px",
            maxHeight: "168px",
          }}
        />
        {streaming ? (
          <button
            type="button"
            onClick={onStop}
            className="flex h-10 w-10 items-center justify-center rounded-xl shrink-0 cursor-pointer"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
            title={t("stopGenerating")}
          >
            <Square className="h-4 w-4 fill-current" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={
              !sessionReady || workspaceUploading || uploadingAttachments ||
              (!input.trim() &&
                !attachedImage &&
                !pageSnapshot &&
                attachments.length === 0)
            }
            className="flex h-10 w-10 items-center justify-center rounded-xl shrink-0 cursor-pointer disabled:opacity-45"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
            title={t("chatSend")}
          >
            <Send className="h-4 w-4" />
          </button>
        )}
      </form>
    </>
  );
}
