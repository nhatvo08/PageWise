"use client";

import React from "react";
import {
  fileListToWorkspaceEntries, WorkspaceFilesDrawer, type ChatAttachmentItem,
  type ChatWorkspaceFileItem, type UploadableWorkspaceEntry,
} from "@/features/chat";
import { type ChatSendKeyMode } from "@/features/settings";
import { type StandaloneSlashCommand } from "../presets";
import type { WorkspaceRefItem } from "../types";
import {
  StandaloneAttachmentChips, StandaloneMentionPopover, StandaloneSlashPopover,
} from "./StandaloneComposerPopovers";

interface ComposerMenusProps {
  slashMatches: StandaloneSlashCommand[];
  locale: 'vi' | 'en';
  onInputChange: (val: string) => void;
  mentionOpen: boolean;
  mentionResults: WorkspaceRefItem[];
  setMentionOpen: React.Dispatch<React.SetStateAction<boolean>>;
  handleSelectMention: (ref: WorkspaceRefItem) => void;
  onUploadWorkspaceEntries: ((entries: UploadableWorkspaceEntry[]) => void) | undefined;
  onRemoveWorkspaceFile: ((id: string) => void) | undefined;
  workspaceFiles: ChatWorkspaceFileItem[];
  workspaceUploading: boolean;
  workspaceNotice: string | null;
  workspaceProjectId: string | null;
  workspaceDrawerOpen: boolean;
  setWorkspaceDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  workspaceFileInputRef: React.RefObject<HTMLInputElement | null>;
  workspaceFolderInputRef: React.RefObject<HTMLInputElement | null>;
  onOpenWorkspaceFile: ((file: ChatWorkspaceFileItem) => void) | undefined;
  onPinWorkspaceFileToProject: ((fileId: string, projectId: string) => void) | undefined;
  onClearWorkspaceNotice: (() => void) | undefined;
  workspaceRefs: WorkspaceRefItem[];
  attachments: ChatAttachmentItem[];
  attachedImage: string | null;
  onRemoveWorkspaceRef: (key: string) => void;
  onClearImage: () => void;
  onOpenAttachment: ((att: ChatAttachmentItem) => void) | undefined;
  onRemoveAttachment: (id: string) => void;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  input: string;
  handleInputChange: (val: string) => void;
  handlePaste: (e: React.ClipboardEvent<HTMLTextAreaElement>) => void;
  sendKey: ChatSendKeyMode;
  streaming: boolean;
  canSend: boolean;
  onSend: () => void;
  onSteerOrQueue?: (mode: "auto" | "queue") => void;
  listening: boolean;
  interimText: string;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onUploadFiles: (files: File[]) => void;
}

export function ComposerMenus({
  slashMatches, locale, onInputChange, mentionOpen, mentionResults, setMentionOpen,
  handleSelectMention, onUploadWorkspaceEntries, onRemoveWorkspaceFile, workspaceFiles,
  workspaceUploading, workspaceNotice, workspaceProjectId, workspaceDrawerOpen,
  setWorkspaceDrawerOpen, workspaceFileInputRef, workspaceFolderInputRef, onOpenWorkspaceFile,
  onPinWorkspaceFileToProject, onClearWorkspaceNotice, workspaceRefs, attachments,
  attachedImage, onRemoveWorkspaceRef, onClearImage, onOpenAttachment, onRemoveAttachment,
  textareaRef, input, handleInputChange, handlePaste, sendKey, streaming, canSend, onSend,
  onSteerOrQueue, listening, interimText, fileInputRef, onUploadFiles,
}: ComposerMenusProps) {
  return (
    <>
      <StandaloneSlashPopover
        matches={slashMatches}
        locale={locale}
        onSelectCommand={onInputChange}
      />

      <StandaloneMentionPopover
        open={mentionOpen}
        results={mentionResults}
        locale={locale}
        onClose={() => setMentionOpen(false)}
        onSelectMention={handleSelectMention}
      />

      {/* Workspace Files Drawer (shown when opened, uploading, or has files) */}
      {onUploadWorkspaceEntries && onRemoveWorkspaceFile && (
        <WorkspaceFilesDrawer
          files={workspaceFiles}
          uploading={workspaceUploading}
          notice={workspaceNotice}
          projectId={workspaceProjectId}
          locale={locale}
          open={workspaceDrawerOpen}
          onToggleOpen={() => setWorkspaceDrawerOpen((v) => !v)}
          onTriggerUploadFiles={() => workspaceFileInputRef.current?.click()}
          onTriggerUploadFolder={() => workspaceFolderInputRef.current?.click()}
          onOpenFile={onOpenWorkspaceFile}
          onRemoveFile={onRemoveWorkspaceFile}
          onPinToProject={onPinWorkspaceFileToProject}
          onClearNotice={onClearWorkspaceNotice}
        />
      )}

      <StandaloneAttachmentChips
        workspaceRefs={workspaceRefs}
        attachments={attachments}
        attachedImage={attachedImage}
        locale={locale}
        onRemoveWorkspaceRef={onRemoveWorkspaceRef}
        onClearImage={onClearImage}
        onOpenAttachment={onOpenAttachment}
        onRemoveAttachment={onRemoveAttachment}
      />

      {/* Auto-resizing Textarea */}
      <textarea
        ref={textareaRef}
        rows={1}
        value={input}
        onChange={(e) => handleInputChange(e.target.value)}
        onPaste={handlePaste}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (sendKey === "ctrl_enter") {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              if (streaming && onSteerOrQueue) {
                if (input.trim()) onSteerOrQueue(e.altKey ? "queue" : "auto");
              } else if (!streaming && canSend) {
                onSend();
              }
            }
          } else if (
            e.key === "Enter" &&
            !e.shiftKey
          ) {
            e.preventDefault();
            if (streaming && onSteerOrQueue) {
              if (input.trim()) onSteerOrQueue(e.altKey ? "queue" : "auto");
            } else if (!streaming && canSend) {
              onSend();
            }
          }
        }}
        placeholder={
          listening && interimText
            ? interimText
            : locale === "vi"
              ? sendKey === "ctrl_enter"
                ? "Hỏi bất cứ điều gì... (Ctrl+Enter để gửi, / lệnh nhanh, @ gắn Tài liệu)"
                : "Hỏi bất cứ điều gì... (gõ / lệnh nhanh, @ gắn Tài liệu)"
              : sendKey === "ctrl_enter"
                ? "Ask anything... (Ctrl+Enter to send, / commands, @ attach Docs)"
                : "Ask anything... (type / for commands, @ to attach Docs)"
        }
        className="w-full resize-none bg-transparent px-1.5 py-1 text-[14.5px] leading-relaxed outline-none! overflow-y-auto pw-chat-scroll-subtle"
        style={{ color: "var(--text-primary)" }}
      />

      {/* Hidden file inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length > 0) onUploadFiles(files);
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
    </>
  );
}
