"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  AtSign,
  Brain,
  FolderOpen,
  FolderPlus,
  Globe,
  Link2,
  Loader2,
  Mic,
  MicOff,
  Paperclip,
  Plus,
  SlidersHorizontal,
  Square,
  Terminal,
  Upload,
  Wrench,
  X,
} from "lucide-react";
import {
  extractDroppedWorkspaceEntries,
  fileListToWorkspaceEntries,
  WorkspaceFilesDrawer,
  type ChatAttachmentItem,
  type ChatWorkspaceFileItem,
  type ProviderDefaultHints,
  type UploadableWorkspaceEntry,
} from "@/features/chat";
import {
  getChatWidthClass,
  type ChatContentWidth,
  type ChatSendKeyMode,
} from "@/features/settings";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import { searchWorkspaceRefsApi } from "../api";
import {
  STANDALONE_SLASH_COMMANDS,
  type StandaloneSlashCommand,
} from "../presets";
import type { StandaloneRuntimeOptions, WorkspaceRefItem } from "../types";
import { ComposerToolsPopover } from "./ComposerToolsPopover";
import {
  StandaloneAttachmentChips,
  StandaloneMentionPopover,
  StandaloneSlashPopover,
} from "./StandaloneComposerPopovers";

interface StandaloneComposerProps {
  input: string;
  streaming: boolean;
  loadingMessages?: boolean;
  locale: "vi" | "en";
  capabilities?: ModelCapabilities;
  providerDefaults?: ProviderDefaultHints;
  runtimeOptions: StandaloneRuntimeOptions;
  customSystemPrompt: string;
  workspaceRefs: WorkspaceRefItem[];
  attachments: ChatAttachmentItem[];
  attachedImage: string | null;
  uploadingAttachments: boolean;
  workspaceFiles?: ChatWorkspaceFileItem[];
  workspaceUploading?: boolean;
  workspaceNotice?: string | null;
  workspaceProjectId?: string | null;
  sttSupported: boolean;
  listening: boolean;
  interimText: string;
  centered?: boolean;
  slashCommands?: readonly StandaloneSlashCommand[];
  sendKey?: ChatSendKeyMode;
  contentWidth?: ChatContentWidth;
  onInputChange: (val: string) => void;
  onSend: () => void;
  onStop: () => void;
  onUploadFiles: (files: File[]) => void;
  onUploadWorkspaceEntries?: (entries: UploadableWorkspaceEntry[]) => void;
  onOpenWorkspaceFile?: (file: ChatWorkspaceFileItem) => void;
  onRemoveWorkspaceFile?: (id: string) => void;
  onPinWorkspaceFileToProject?: (fileId: string, projectId: string) => void;
  onClearWorkspaceNotice?: () => void;
  onOpenAttachment?: (att: ChatAttachmentItem) => void;
  onRemoveAttachment: (id: string) => void;
  onAttachImage: (dataUrl: string) => void;
  onClearImage: () => void;
  onAddWorkspaceRef: (ref: WorkspaceRefItem) => void;
  onRemoveWorkspaceRef: (key: string) => void;
  onChangeRuntimeOptions: (patch: Partial<StandaloneRuntimeOptions>) => void;
  onChangeCustomSystemPrompt: (val: string) => void;
  onSaveAsDefault?: () => void;
  onToggleListening: () => void;
}

export const StandaloneComposer = React.memo(function StandaloneComposer({
  input,
  streaming,
  loadingMessages = false,
  locale,
  capabilities,
  providerDefaults,
  runtimeOptions,
  customSystemPrompt,
  workspaceRefs,
  attachments,
  attachedImage,
  uploadingAttachments,
  workspaceFiles = [],
  workspaceUploading = false,
  workspaceNotice = null,
  workspaceProjectId = null,
  sttSupported,
  listening,
  interimText,
  centered = false,
  slashCommands = STANDALONE_SLASH_COMMANDS,
  sendKey = "enter",
  contentWidth = "standard",
  onInputChange,
  onSend,
  onStop,
  onUploadFiles,
  onUploadWorkspaceEntries,
  onOpenWorkspaceFile,
  onRemoveWorkspaceFile,
  onPinWorkspaceFileToProject,
  onClearWorkspaceNotice,
  onOpenAttachment,
  onRemoveAttachment,
  onAttachImage,
  onClearImage,
  onAddWorkspaceRef,
  onRemoveWorkspaceRef,
  onChangeRuntimeOptions,
  onChangeCustomSystemPrompt,
  onSaveAsDefault,
  onToggleListening,
}: StandaloneComposerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const workspaceFileInputRef = useRef<HTMLInputElement | null>(null);
  const workspaceFolderInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const plusMenuRef = useRef<HTMLDivElement | null>(null);
  const toolsMenuRef = useRef<HTMLDivElement | null>(null);

  const [dragging, setDragging] = useState(false);
  const [plusOpen, setPlusOpen] = useState(false);
  const [workspaceDrawerOpen, setWorkspaceDrawerOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [toolsOpenAdvanced, setToolsOpenAdvanced] = useState(false);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [mentionResults, setMentionResults] = useState<WorkspaceRefItem[]>([]);

  // Auto-resize textarea smoothly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextHeight = Math.min(200, Math.max(centered ? 56 : 44, el.scrollHeight));
    el.style.height = `${nextHeight}px`;
  }, [input, centered]);

  // Close popovers on outside click / Escape
  useEffect(() => {
    if (!plusOpen && !toolsOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (plusOpen && plusMenuRef.current && !plusMenuRef.current.contains(target)) {
        setPlusOpen(false);
      }
      if (toolsOpen && toolsMenuRef.current && !toolsMenuRef.current.contains(target)) {
        setToolsOpen(false);
        setToolsOpenAdvanced(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPlusOpen(false);
        setToolsOpen(false);
        setToolsOpenAdvanced(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [plusOpen, toolsOpen]);

  const slashMatches = useMemo(() => {
    const trimmed = input.trimStart();
    if (!trimmed.startsWith("/") || trimmed.includes(" ")) return [];
    const q = trimmed.toLowerCase();
    return slashCommands.filter((c) => c.command.startsWith(q));
  }, [input, slashCommands]);

  useEffect(() => {
    if (!mentionOpen) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void searchWorkspaceRefsApi(mentionQuery).then((res) => {
        if (!cancelled) setMentionResults(res);
      });
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mentionOpen, mentionQuery]);

  const handleInputChange = (val: string) => {
    onInputChange(val);
    const atMatch = /(?:^|\s)@([^\s@]*)$/.exec(val);
    if (atMatch) {
      setMentionOpen(true);
      setMentionQuery(atMatch[1]);
    } else if (mentionOpen) {
      setMentionOpen(false);
    }
  };

  const handleSelectMention = (ref: WorkspaceRefItem) => {
    onAddWorkspaceRef(ref);
    const cleaned = input.replace(/(?:^|\s)@[^\s@]*$/, " ").trimStart();
    onInputChange(cleaned);
    setMentionOpen(false);
    setMentionQuery("");
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData.items);
    const imageItem = items.find((it) => it.type.startsWith("image/"));
    if (imageItem) {
      const file = imageItem.getAsFile();
      if (file && file.size <= 4 * 1024 * 1024) {
        e.preventDefault();
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === "string") onAttachImage(reader.result);
        };
        reader.readAsDataURL(file);
      }
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (onUploadWorkspaceEntries) {
      void extractDroppedWorkspaceEntries(e.dataTransfer).then((entries) => {
        if (entries.length > 0) onUploadWorkspaceEntries(entries);
      });
      return;
    }
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) onUploadFiles(files);
  };

  const canReasoning = capabilities?.supportsReasoning ?? false;
  const thinkingActive =
    canReasoning && runtimeOptions.reasoningEffort !== "none";
  const workspaceToolsActive = Boolean(runtimeOptions.workspaceTools);
  const hasCustomParams =
    (runtimeOptions.temperature !== null &&
      runtimeOptions.temperature !== undefined) ||
    (runtimeOptions.maxTokens !== null &&
      runtimeOptions.maxTokens !== undefined) ||
    Boolean(customSystemPrompt.trim());

  const canSend =
    !uploadingAttachments && !workspaceUploading && !loadingMessages &&
    (Boolean(input.trim()) ||
      Boolean(attachedImage) ||
      attachments.length > 0 ||
      workspaceRefs.length > 0);

  const activeChipClass =
    "inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium transition-colors";

  return (
    <div
      className={`mx-auto w-full ${getChatWidthClass(contentWidth)} shrink-0 ${
        centered ? "px-0" : "px-3 sm:px-4 pb-3 pt-1"
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      <div
        className="relative rounded-3xl border px-3.5 pt-3 pb-2.5 shadow-sm transition-all focus-within:shadow-md"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: dragging ? "var(--accent)" : "var(--border-subtle)",
        }}
      >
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
                if (!streaming && canSend) onSend();
              }
            } else if (
              e.key === "Enter" &&
              !e.shiftKey
            ) {
              e.preventDefault();
              if (!streaming && canSend) onSend();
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
          className="w-full resize-none bg-transparent px-1.5 py-1 text-[14.5px] leading-relaxed outline-none! overflow-y-auto"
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

        {/* Minimalist Bottom Controls Bar */}
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {/* "+" Add / Context Popover */}
            <div ref={plusMenuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setPlusOpen((v) => !v);
                  setToolsOpen(false);
                }}
                disabled={uploadingAttachments || workspaceUploading}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
                style={{
                  backgroundColor: plusOpen ? "var(--bg-secondary)" : undefined,
                  color: "var(--text-secondary)",
                }}
                title={
                  locale === "vi"
                    ? "Đính kèm tệp, Workspace Tệp/Thư mục, @PageWise, Thư viện"
                    : "Attach files, Workspace Files/Folders, @PageWise, Tools"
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
                  className="absolute bottom-full left-0 mb-2 z-40 w-64 rounded-2xl border p-1.5 shadow-xl space-y-0.5"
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
                        <span>
                          {locale === "vi" ? "+ Tệp / ZIP" : "+ File / ZIP"}
                        </span>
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
                        <span>
                          {locale === "vi" ? "+ Thư mục" : "+ Folder"}
                        </span>
                      </button>

                      <div
                        className="my-1 border-t"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setPlusOpen(false);
                      setMentionOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <AtSign className="h-4 w-4 opacity-75" />
                    <span>
                      {locale === "vi"
                        ? "Gắn Tài liệu / Ghi chú (@)"
                        : "Attach Docs / Notes (@)"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onChangeRuntimeOptions({
                        workspaceTools: !workspaceToolsActive,
                      })
                    }
                    className="w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Wrench
                        className="h-4 w-4"
                        style={{
                          color: workspaceToolsActive
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      />
                      <span>
                        {locale === "vi"
                          ? "Công cụ Thư viện"
                          : "Workspace Tools"}
                      </span>
                    </span>
                    <span
                      className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                      style={{
                        backgroundColor: workspaceToolsActive
                          ? "var(--accent-soft)"
                          : "var(--bg-secondary)",
                        color: workspaceToolsActive
                          ? "var(--accent)"
                          : "var(--text-muted)",
                      }}
                    >
                      {workspaceToolsActive ? "ON" : "OFF"}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* "Công cụ" Popover Trigger */}
            <div ref={toolsMenuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setToolsOpen((v) => !v);
                  setToolsOpenAdvanced(false);
                  setPlusOpen(false);
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
                style={{
                  backgroundColor: toolsOpen ? "var(--bg-secondary)" : undefined,
                  color: "var(--text-secondary)",
                }}
                title={
                  locale === "vi"
                    ? "Bật/tắt Web, Code, URL, Suy luận & Tham số"
                    : "Toggle Web, Code, URL, Thinking & Parameters"
                }
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>{locale === "vi" ? "Công cụ" : "Tools"}</span>
              </button>

              {toolsOpen && (
                <ComposerToolsPopover
                  capabilities={capabilities}
                  providerDefaults={providerDefaults}
                  runtimeOptions={runtimeOptions}
                  customSystemPrompt={customSystemPrompt}
                  locale={locale}
                  initialShowAdvanced={toolsOpenAdvanced}
                  onChangeRuntimeOptions={onChangeRuntimeOptions}
                  onChangeCustomSystemPrompt={onChangeCustomSystemPrompt}
                  onSaveAsDefault={onSaveAsDefault}
                  onClose={() => {
                    setToolsOpen(false);
                    setToolsOpenAdvanced(false);
                  }}
                />
              )}
            </div>

            {/* Active Feature Chips (1-click dismiss) */}
            {thinkingActive && (
              <span
                className={activeChipClass}
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                <Brain className="h-3 w-3" />
                <span>
                  {locale === "vi" ? "Suy luận" : "Think"}
                  {runtimeOptions.reasoningEffort &&
                  runtimeOptions.reasoningEffort !== "auto"
                    ? ` · ${runtimeOptions.reasoningEffort}`
                    : ""}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeRuntimeOptions({ reasoningEffort: "none" })
                  }
                  className="ml-0.5 rounded-full p-0.5 cursor-pointer hover:opacity-70"
                  title={locale === "vi" ? "Tắt suy luận" : "Disable thinking"}
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            )}

            {runtimeOptions.webSearch && (
              <span
                className={activeChipClass}
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                <Globe className="h-3 w-3" />
                <span>Web</span>
                <button
                  type="button"
                  onClick={() => onChangeRuntimeOptions({ webSearch: false })}
                  className="ml-0.5 rounded-full p-0.5 cursor-pointer hover:opacity-70"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            )}

            {runtimeOptions.urlContext && (
              <span
                className={activeChipClass}
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                <Link2 className="h-3 w-3" />
                <span>URL</span>
                <button
                  type="button"
                  onClick={() => onChangeRuntimeOptions({ urlContext: false })}
                  className="ml-0.5 rounded-full p-0.5 cursor-pointer hover:opacity-70"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            )}

            {runtimeOptions.codeExecution && (
              <span
                className={activeChipClass}
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                <Terminal className="h-3 w-3" />
                <span>Code</span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeRuntimeOptions({ codeExecution: false })
                  }
                  className="ml-0.5 rounded-full p-0.5 cursor-pointer hover:opacity-70"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            )}

            {workspaceToolsActive && (
              <span
                className={activeChipClass}
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                <Wrench className="h-3 w-3" />
                <span>{locale === "vi" ? "Thư viện" : "Workspace"}</span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeRuntimeOptions({ workspaceTools: false })
                  }
                  className="ml-0.5 rounded-full p-0.5 cursor-pointer hover:opacity-70"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            )}

            {!workspaceToolsActive && (
              <button
                type="button"
                onClick={() => onChangeRuntimeOptions({ workspaceTools: true })}
                title={
                  locale === "vi"
                    ? "AI chưa truy cập được thư viện/ghi chú. Bấm để bật."
                    : "AI cannot access your library/notes. Click to enable."
                }
                className={`${activeChipClass} cursor-pointer hover:opacity-80`}
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  color: "var(--text-muted)",
                }}
              >
                <Wrench className="h-3 w-3" />
                <span>
                  {locale === "vi" ? "Thư viện: TẮT" : "Workspace: OFF"}
                </span>
              </button>
            )}

            {hasCustomParams && (
              <button
                type="button"
                onClick={() => {
                  setToolsOpenAdvanced(true);
                  setToolsOpen(true);
                }}
                className={`${activeChipClass} cursor-pointer hover:opacity-80`}
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  color: "var(--text-secondary)",
                }}
              >
                <span>{locale === "vi" ? "Tham số tùy chỉnh" : "Custom params"}</span>
              </button>
            )}
          </div>

          {/* Right: Mic + Send/Stop */}
          <div className="flex items-center gap-1.5 shrink-0">
            {sttSupported && (
              <button
                type="button"
                onClick={onToggleListening}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
                style={{
                  backgroundColor: listening
                    ? "var(--danger-soft)"
                    : undefined,
                  color: listening ? "var(--danger)" : "var(--text-secondary)",
                }}
                title={
                  listening
                    ? locale === "vi"
                      ? "Dừng ghi âm"
                      : "Stop voice input"
                    : locale === "vi"
                      ? "Nhập bằng giọng nói"
                      : "Voice input"
                }
              >
                {listening ? (
                  <MicOff className="h-4 w-4" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </button>
            )}

            {streaming ? (
              <button
                type="button"
                onClick={onStop}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full cursor-pointer transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: "var(--text-primary)",
                  color: "var(--bg-primary)",
                }}
                title={locale === "vi" ? "Dừng tạo phản hồi" : "Stop generating"}
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onSend}
                disabled={!canSend}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full cursor-pointer transition-all disabled:opacity-30 disabled:cursor-not-allowed hover:opacity-90"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
                title={locale === "vi" ? "Gửi (Enter)" : "Send (Enter)"}
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});
