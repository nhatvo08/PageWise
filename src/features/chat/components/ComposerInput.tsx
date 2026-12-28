"use client";

import { WorkspaceUploadButtons } from "@/components/shared/WorkspaceUploadButtons";

import { CornerDownRight, FolderOpen, ListOrdered, Loader2, Mic, MicOff, Paperclip, Plus, Send, Square } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { ChatAttachmentItem, ChatWorkspaceFileItem, PinnedContextItem } from "../types";
import { fileListToWorkspaceEntries, type UploadableWorkspaceEntry } from "../hooks/useWorkspaceFiles";
import type { SlashCommandDef } from "../slash-commands";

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

function HiddenUploadInputs({
  fileInputRef, onUploadFiles, readImageFile, workspaceFileInputRef,
  workspaceFolderInputRef, onUploadWorkspaceEntries, setWorkspaceDrawerOpen,
}: Pick<
  ComposerInputProps,
  | "fileInputRef"
  | "onUploadFiles"
  | "readImageFile"
  | "workspaceFileInputRef"
  | "workspaceFolderInputRef"
  | "onUploadWorkspaceEntries"
  | "setWorkspaceDrawerOpen"
>) {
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

function PlusAttachMenu({
  plusMenuRef, plusOpen, setPlusOpen, streaming, uploadingAttachments, workspaceUploading,
  locale, fileInputRef, onUploadWorkspaceEntries, setWorkspaceDrawerOpen,
  workspaceFiles, workspaceDrawerOpen, workspaceFileInputRef, workspaceFolderInputRef,
}: Pick<
  ComposerInputProps,
  | "plusMenuRef"
  | "plusOpen"
  | "setPlusOpen"
  | "streaming"
  | "uploadingAttachments"
  | "workspaceUploading"
  | "locale"
  | "fileInputRef"
  | "onUploadWorkspaceEntries"
  | "setWorkspaceDrawerOpen"
  | "workspaceFiles"
  | "workspaceDrawerOpen"
  | "workspaceFileInputRef"
  | "workspaceFolderInputRef"
>) {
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

function handleTextareaKeyDown(
  e: React.KeyboardEvent<HTMLTextAreaElement>,
  ctx: Pick<
    ComposerInputProps,
    | "slashMatch"
    | "slashItems"
    | "mentionMatch"
    | "mentionItems"
    | "setMenuActiveIndex"
    | "menuActiveIndex"
    | "setMentionDismissed"
    | "setSlashDismissed"
    | "onInputChange"
    | "onAddPinnedContext"
    | "input"
    | "sessionReady"
    | "workspaceUploading"
    | "streaming"
    | "onSend"
    | "onSteerOrQueue"
  >
) {
  const hasSlashMenu = Boolean(ctx.slashMatch && ctx.slashItems.length > 0);
  const hasMentionMenu = Boolean(ctx.mentionMatch && ctx.mentionItems.length > 0);

  if (hasSlashMenu || hasMentionMenu) {
    const count = hasSlashMenu ? ctx.slashItems.length : ctx.mentionItems.length;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      ctx.setMenuActiveIndex((i) => (i + 1) % count);
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      ctx.setMenuActiveIndex((i) => (i - 1 + count) % count);
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      ctx.setMentionDismissed(true);
      ctx.setSlashDismissed(true);
      return;
    }
    if ((e.key === "Tab" || (e.key === "Enter" && !e.shiftKey)) && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (hasSlashMenu) {
        const chosen = ctx.slashItems[ctx.menuActiveIndex % ctx.slashItems.length];
        if (chosen) {
          ctx.setSlashDismissed(true);
          ctx.onInputChange(`${chosen.command} `);
        }
      } else if (hasMentionMenu && ctx.onAddPinnedContext) {
        const chosen = ctx.mentionItems[ctx.menuActiveIndex % ctx.mentionItems.length];
        if (chosen) {
          ctx.onAddPinnedContext(chosen);
          const cleaned = ctx.input.replace(/(?:^|\s)@[^\s@]{0,40}$/, " ").trimStart();
          ctx.onInputChange(cleaned);
        }
      }
      return;
    }
  } else if (e.key === "Escape" && (ctx.mentionMatch || ctx.slashMatch)) {
    e.preventDefault();
    ctx.setMentionDismissed(true);
    ctx.setSlashDismissed(true);
    return;
  }

  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
    e.preventDefault();
    if (ctx.streaming && ctx.onSteerOrQueue) {
      if (ctx.input.trim()) ctx.onSteerOrQueue(e.altKey ? "queue" : "auto");
      return;
    }
    if (ctx.sessionReady && !ctx.workspaceUploading) ctx.onSend();
  }
}

export function ComposerInput(props: ComposerInputProps) {
  const {
    sessionReady, workspaceUploading, onSend, onSteerOrQueue, sttSupported, listening,
    onToggleListening, textareaRef, input, setMentionDismissed,
    setSlashDismissed, onInputChange, handlePaste, t, videoStudy, streaming, onStop,
    uploadingAttachments, attachedImage, pageSnapshot, attachments, locale,
  } = props;

  const canSubmit =
    sessionReady &&
    !workspaceUploading &&
    !uploadingAttachments &&
    Boolean(input.trim() || attachedImage || pageSnapshot || attachments.length > 0);
  const canSteer = streaming && Boolean(onSteerOrQueue) && Boolean(input.trim());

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
        onChange={(e) => {
          setMentionDismissed(false);
          setSlashDismissed(false);
          onInputChange(e.target.value);
        }}
        onPaste={handlePaste}
        onKeyDown={(e) => handleTextareaKeyDown(e, props)}
        placeholder={t(videoStudy ? "videoAiQuestion" : "chatPlaceholder")}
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
