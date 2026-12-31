"use client";

import React from "react";
import {
  ActiveSkillPillsBar,
  fileListToWorkspaceEntries,
  WorkspaceFilesDrawer,
  type AttachedSkillPillItem,
  type ChatAttachmentItem,
  type ChatWorkspaceFileItem,
  type PopoverInteractionSource,
  type UploadableWorkspaceEntry,
} from "@/features/chat";
import { type ChatSendKeyMode } from "@/features/settings";
import { type StandaloneSlashCommand } from "../presets";
import type { WorkspaceRefItem } from "../types";
import {
  StandaloneAttachmentChips, StandaloneMentionPopover, StandaloneSlashPopover,
} from "./StandaloneComposerPopovers";

interface ComposerMenusProps {
  slashMatches: readonly StandaloneSlashCommand[];
  slashActiveIndex: number;
  slashInteractionSource: PopoverInteractionSource;
  onSlashPointerMove: (index: number) => void;
  onSelectSlashCommand: (command: string) => void;
  onCloseSlashMenu: () => void;
  mentionActiveIndex: number;
  mentionInteractionSource: PopoverInteractionSource;
  onMentionPointerMove: (index: number) => void;
  onPopoverKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => boolean;
  attachedSkillPills: readonly AttachedSkillPillItem[];
  onRemoveSkillPill: (command: string) => void;
  onPopLastSkillPill: () => boolean;
  locale: 'vi' | 'en';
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
  draftText: string;
  handleDraftChange: (val: string) => void;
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
  slashMatches, slashActiveIndex, slashInteractionSource, onSlashPointerMove,
  onSelectSlashCommand, onCloseSlashMenu, mentionActiveIndex, mentionInteractionSource,
  onMentionPointerMove, onPopoverKeyDown, attachedSkillPills, onRemoveSkillPill,
  onPopLastSkillPill, locale, mentionOpen, mentionResults, setMentionOpen,
  handleSelectMention, onUploadWorkspaceEntries, onRemoveWorkspaceFile, workspaceFiles,
  workspaceUploading, workspaceNotice, workspaceProjectId, workspaceDrawerOpen,
  setWorkspaceDrawerOpen, workspaceFileInputRef, workspaceFolderInputRef,
  onOpenWorkspaceFile, onPinWorkspaceFileToProject, onClearWorkspaceNotice,
  workspaceRefs, attachments, attachedImage, onRemoveWorkspaceRef, onClearImage,
  onOpenAttachment, onRemoveAttachment, textareaRef, draftText, handleDraftChange,
  handlePaste, sendKey, streaming, canSend, onSend, onSteerOrQueue, listening,
  interimText, fileInputRef, onUploadFiles,
}: ComposerMenusProps) {
  const primarySkill = attachedSkillPills[0]?.command;

  return (
    <>
      <StandaloneSlashPopover
        matches={slashMatches}
        locale={locale}
        activeIndex={slashActiveIndex}
        interactionSource={slashInteractionSource}
        onSelectCommand={onSelectSlashCommand}
        onItemPointerMove={onSlashPointerMove}
        onClose={onCloseSlashMenu}
      />

      <StandaloneMentionPopover
        open={mentionOpen}
        results={mentionResults}
        locale={locale}
        activeIndex={mentionActiveIndex}
        interactionSource={mentionInteractionSource}
        onClose={() => setMentionOpen(false)}
        onSelectMention={handleSelectMention}
        onItemPointerMove={onMentionPointerMove}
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

      <ActiveSkillPillsBar
        pills={attachedSkillPills}
        locale={locale}
        onRemove={onRemoveSkillPill}
      />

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
        value={draftText}
        onChange={(e) => handleDraftChange(e.target.value)}
        onPaste={handlePaste}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (onPopoverKeyDown(e)) return;
          if (e.key === "Backspace" && !draftText && attachedSkillPills.length > 0) {
            e.preventDefault();
            onPopLastSkillPill();
            return;
          }
          if (sendKey === "ctrl_enter") {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              if (streaming && onSteerOrQueue) {
                if (draftText.trim() || attachedSkillPills.length > 0) {
                  onSteerOrQueue(e.altKey ? "queue" : "auto");
                }
              } else if (!streaming && canSend) {
                onSend();
              }
            }
          } else if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            if (streaming && onSteerOrQueue) {
              if (draftText.trim() || attachedSkillPills.length > 0) {
                onSteerOrQueue(e.altKey ? "queue" : "auto");
              }
            } else if (!streaming && canSend) {
              onSend();
            }
          }
        }}
        placeholder={
          listening && interimText
            ? interimText
            : primarySkill
              ? locale === "vi"
                ? `Nhập yêu cầu cho ${primarySkill}... (gõ / để gắn thêm skill)`
                : `Describe your request for ${primarySkill}... (type / to add another skill)`
              : locale === "vi"
                ? sendKey === "ctrl_enter"
                  ? "Hỏi bất cứ điều gì... (Ctrl+Enter để gửi, / skills & lệnh, @ gắn Tài liệu)"
                  : "Hỏi bất cứ điều gì... (gõ / skills & lệnh, @ gắn Tài liệu)"
                : sendKey === "ctrl_enter"
                  ? "Ask anything... (Ctrl+Enter to send, / skills & commands, @ attach Docs)"
                  : "Ask anything... (type / for skills & commands, @ to attach Docs)"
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
