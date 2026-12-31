"use client";

import { CornerDownRight, ListOrdered, Mic, MicOff, Send, Square } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { ChatAttachmentItem, ChatWorkspaceFileItem } from "../types";
import type { UploadableWorkspaceEntry } from "../hooks/useWorkspaceFiles";
import { HiddenUploadInputs, PlusAttachMenu } from "./ComposerInputMenus";

interface ComposerInputProps {
  sessionReady: boolean;
  workspaceUploading: boolean;
  onSend: () => void;
  onSteerOrQueue?: (mode: "auto" | "queue") => void;
  sttSupported?: boolean;
  listening?: boolean;
  onToggleListening?: () => void;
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
  hasAttachedSkills?: boolean;
  primarySkillCommand?: string;
  onPopLastSkillPill?: () => boolean;
  onPopoverKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => boolean;
  onDraftChange: (val: string) => void;
  handlePaste: (e: React.ClipboardEvent<HTMLTextAreaElement>) => void;
  t: ReturnType<typeof useApp>["t"];
  videoStudy: boolean | undefined;
  onStop: () => void;
  attachedImage: string | null;
  pageSnapshot: string | null;
  attachments: ChatAttachmentItem[];
}

function handleTextareaKeyDown(
  e: React.KeyboardEvent<HTMLTextAreaElement>,
  ctx: Pick<
    ComposerInputProps,
    | "onPopoverKeyDown"
    | "onPopLastSkillPill"
    | "hasAttachedSkills"
    | "input"
    | "sessionReady"
    | "workspaceUploading"
    | "streaming"
    | "onSend"
    | "onSteerOrQueue"
  >
) {
  if (ctx.onPopoverKeyDown?.(e)) return;

  if (e.key === "Backspace" && !ctx.input && ctx.hasAttachedSkills && ctx.onPopLastSkillPill) {
    e.preventDefault();
    ctx.onPopLastSkillPill();
    return;
  }

  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
    e.preventDefault();
    if (ctx.streaming && ctx.onSteerOrQueue) {
      if (ctx.input.trim() || ctx.hasAttachedSkills) ctx.onSteerOrQueue(e.altKey ? "queue" : "auto");
      return;
    }
    if (ctx.sessionReady && !ctx.workspaceUploading) ctx.onSend();
  }
}

export function ComposerInput(props: ComposerInputProps) {
  const {
    sessionReady, workspaceUploading, onSend, onSteerOrQueue, sttSupported, listening,
    onToggleListening, textareaRef, input, onDraftChange, handlePaste, t, videoStudy,
    streaming, onStop, uploadingAttachments, attachedImage, pageSnapshot, attachments, locale,
  } = props;

  const canSubmit =
    sessionReady &&
    !workspaceUploading &&
    !uploadingAttachments &&
    Boolean(
      input.trim() ||
        props.hasAttachedSkills ||
        attachedImage ||
        pageSnapshot ||
        attachments.length > 0
    );
  const canSteer =
    streaming && Boolean(onSteerOrQueue) && Boolean(input.trim() || props.hasAttachedSkills);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (streaming && onSteerOrQueue) {
          if (input.trim()) onSteerOrQueue("auto");
          return;
        }
        if (sessionReady && !workspaceUploading) onSend();
      }}
      className="flex items-end gap-2"
    >
      <HiddenUploadInputs
        fileInputRef={props.fileInputRef}
        onUploadFiles={props.onUploadFiles}
        readImageFile={props.readImageFile}
        workspaceFileInputRef={props.workspaceFileInputRef}
        workspaceFolderInputRef={props.workspaceFolderInputRef}
        onUploadWorkspaceEntries={props.onUploadWorkspaceEntries}
        setWorkspaceDrawerOpen={props.setWorkspaceDrawerOpen}
      />
      <PlusAttachMenu
        plusMenuRef={props.plusMenuRef}
        plusOpen={props.plusOpen}
        setPlusOpen={props.setPlusOpen}
        streaming={streaming}
        uploadingAttachments={uploadingAttachments}
        workspaceUploading={workspaceUploading}
        locale={props.locale}
        fileInputRef={props.fileInputRef}
        onUploadWorkspaceEntries={props.onUploadWorkspaceEntries}
        setWorkspaceDrawerOpen={props.setWorkspaceDrawerOpen}
        workspaceFiles={props.workspaceFiles}
        workspaceDrawerOpen={props.workspaceDrawerOpen}
        workspaceFileInputRef={props.workspaceFileInputRef}
        workspaceFolderInputRef={props.workspaceFolderInputRef}
      />

      <textarea
        ref={textareaRef}
        rows={1}
        maxLength={32000}
        value={input}
        onChange={(e) => onDraftChange(e.target.value)}
        onPaste={handlePaste}
        onKeyDown={(e) => handleTextareaKeyDown(e, props)}
        placeholder={
          props.primarySkillCommand
            ? locale === "vi"
              ? `Nhập yêu cầu cho ${props.primarySkillCommand}... (gõ / để thêm skill)`
              : `Describe your request for ${props.primarySkillCommand}... (type / to add skill)`
            : t(videoStudy ? "videoAiQuestion" : "chatPlaceholder")
        }
        className="flex-1 resize-none overflow-y-auto pw-chat-scroll-subtle rounded-xl border px-3 py-2 text-sm outline-none"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
          minHeight: "44px",
          maxHeight: "168px",
        }}
      />
      {sttSupported && onToggleListening && (
        <button
          type="button"
          onClick={onToggleListening}
          className="flex h-10 w-10 items-center justify-center rounded-xl border shrink-0 cursor-pointer hover:bg-[var(--bg-secondary)]"
          style={{
            backgroundColor: listening ? "var(--danger-soft)" : "var(--bg-primary)",
            borderColor: listening ? "var(--danger)" : "var(--border-subtle)",
            color: listening ? "var(--danger)" : "var(--text-secondary)",
          }}
          title={
            listening
              ? locale === "vi"
                ? "Dừng nhập giọng nói"
                : "Stop voice input"
              : locale === "vi"
                ? "Nhập bằng giọng nói"
                : "Voice input"
          }
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>
      )}
      {streaming ? (
        <div className="flex items-center gap-1 shrink-0">
          {canSteer && (
            <>
              <button
                type="button"
                onClick={() => onSteerOrQueue?.("auto")}
                className="flex h-10 w-10 items-center justify-center rounded-xl shrink-0 cursor-pointer"
                style={{ backgroundColor: "var(--accent)", color: "var(--accent-foreground)" }}
                title={
                  locale === "vi"
                    ? "Chỉnh hướng ngay ở bước tiếp theo (hoặc tự xếp hàng đợi)"
                    : "Steer next step (or auto-queue)"
                }
              >
                <CornerDownRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onSteerOrQueue?.("queue")}
                className="flex h-10 w-9 items-center justify-center rounded-xl border shrink-0 cursor-pointer hover:bg-[var(--bg-secondary)]"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
                title={locale === "vi" ? "Xếp vào hàng đợi" : "Add to queue"}
              >
                <ListOrdered className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onStop}
            className="flex h-10 w-10 items-center justify-center rounded-xl shrink-0 cursor-pointer"
            style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}
            title={t("stopGenerating")}
          >
            <Square className="h-4 w-4 fill-current" />
          </button>
        </div>
      ) : (
        <button
          type="submit"
          disabled={!canSubmit}
          className="flex h-10 w-10 items-center justify-center rounded-xl shrink-0 cursor-pointer disabled:opacity-45"
          style={{ backgroundColor: "var(--accent)", color: "var(--accent-foreground)" }}
          title={t("chatSend")}
        >
          <Send className="h-4 w-4" />
        </button>
      )}
    </form>
  );
}
