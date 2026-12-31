"use client";

import { QuickFill } from "@/features/chat-extensions";
import React, { useEffect, useRef, useState } from "react";
import {
  ChatQueueBar,
  extractDroppedWorkspaceEntries,
  useChatQueueAndSteer,
  usePopoverKeyboardNav,
  useSkillPillInput,
  type ChatAttachmentItem,
  type ChatWorkspaceFileItem,
  type ProviderDefaultHints,
  type UploadableWorkspaceEntry,
} from "@/features/chat";
import { getChatWidthClass, type ChatContentWidth, type ChatSendKeyMode } from "@/features/settings";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import { searchWorkspaceRefsApi } from "../api";
import { STANDALONE_SLASH_COMMANDS, type StandaloneSlashCommand } from "../presets";
import type { StandaloneRuntimeOptions, WorkspaceRefItem } from "../types";
import { ComposerMenus } from "./ComposerMenus";
import { ComposerControls } from "./ComposerControls";
import { ComposerFooter } from "./ComposerFooter";

interface StandaloneComposerProps {
  sessionId?: string | null;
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
  onSendQueued?: (text: string) => void;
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
  sessionId = null,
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
  onSendQueued,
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
  const [slashDismissed, setSlashDismissed] = useState(false);
  const [slashPickerOpen, setSlashPickerOpen] = useState(false);

  const skillInput = useSkillPillInput({
    input,
    commands: slashCommands,
    onInputChange,
    slashDismissed: slashDismissed || mentionOpen,
    forceOpen: slashPickerOpen && !mentionOpen,
  });

  const handleSelectSlashCommand = (command: string) => {
    setSlashDismissed(true);
    setSlashPickerOpen(false);
    skillInput.attachCommand(command);
    textareaRef.current?.focus();
  };

  const handleSelectMention = (ref: WorkspaceRefItem) => {
    onAddWorkspaceRef(ref);
    const cleaned = skillInput.draftText.replace(/(?:^|\s)@[^\s@]*$/, " ").trimStart();
    skillInput.setDraftText(cleaned);
    setMentionOpen(false);
    setMentionQuery("");
    textareaRef.current?.focus();
  };

  const hasSlashMenu = !mentionOpen && skillInput.slashMatches.length > 0;
  const slashNav = usePopoverKeyboardNav({
    isOpen: hasSlashMenu,
    itemCount: skillInput.slashMatches.length,
    resetKey: `${skillInput.slashQuery ?? ""}:${slashPickerOpen ? "1" : "0"}`,
    onSelectIndex: (idx) => {
      const chosen = skillInput.slashMatches[idx];
      if (chosen) handleSelectSlashCommand(chosen.command);
    },
    onClose: () => {
      setSlashDismissed(true);
      setSlashPickerOpen(false);
    },
  });

  const mentionNav = usePopoverKeyboardNav({
    isOpen: mentionOpen,
    itemCount: mentionResults.length,
    resetKey: mentionQuery,
    onSelectIndex: (idx) => {
      const chosen = mentionResults[idx];
      if (chosen) handleSelectMention(chosen);
    },
    onClose: () => setMentionOpen(false),
  });

  const handlePopoverKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>): boolean => {
    if (hasSlashMenu && slashNav.handleKeyDown(e)) return true;
    if (mentionOpen && mentionNav.handleKeyDown(e)) return true;
    return false;
  };

  // Auto-resize textarea smoothly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextHeight = Math.min(200, Math.max(centered ? 56 : 44, el.scrollHeight));
    el.style.height = `${nextHeight}px`;
  }, [skillInput.draftText, centered]);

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
        e.stopPropagation();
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

  const handleDraftChange = (val: string) => {
    setSlashDismissed(false);
    if (slashPickerOpen && !val.includes("/")) setSlashPickerOpen(false);
    skillInput.setDraftText(val);
    const atMatch = /(?:^|\s)@([^\s@]*)$/.exec(val);
    if (atMatch) {
      setMentionOpen(true);
      setMentionQuery(atMatch[1]);
      setSlashPickerOpen(false);
    } else if (mentionOpen) {
      setMentionOpen(false);
    }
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

  const queueCtrl = useChatQueueAndSteer({
    sessionId,
    streaming,
    onSendQueued: (text) => {
      if (onSendQueued) onSendQueued(text);
    },
    onStop,
  });

  const handleSteerOrQueue = async (mode: "auto" | "queue") => {
    const text = input.trim();
    if (!text) return;
    onInputChange("");
    await queueCtrl.submitWhileStreaming(text, mode);
  };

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
      <ChatQueueBar
        queue={queueCtrl.queue}
        lastSteeredNotice={queueCtrl.lastSteeredNotice}
        locale={locale}
        onEdit={queueCtrl.editQueued}
        onRemove={queueCtrl.removeQueued}
        onSendNow={queueCtrl.sendQueuedNow}
        onClearAll={queueCtrl.clearQueue}
      />
      <QuickFill input={input} commands={slashCommands} change={onInputChange} />
      <div
        className="relative rounded-3xl border px-3.5 pt-3 pb-2.5 shadow-sm transition-all focus-within:shadow-md"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: dragging ? "var(--accent)" : "var(--border-subtle)",
        }}
      >
        <ComposerMenus {...{
          slashMatches: skillInput.slashMatches,
          slashActiveIndex: slashNav.activeIndex,
          slashInteractionSource: slashNav.interactionSource,
          onSlashPointerMove: slashNav.onItemPointerMove,
          onSelectSlashCommand: handleSelectSlashCommand,
          onCloseSlashMenu: () => {
            setSlashDismissed(true);
            setSlashPickerOpen(false);
          },
          mentionActiveIndex: mentionNav.activeIndex,
          mentionInteractionSource: mentionNav.interactionSource,
          onMentionPointerMove: mentionNav.onItemPointerMove,
          onPopoverKeyDown: handlePopoverKeyDown,
          attachedSkillPills: skillInput.attachedMeta,
          onRemoveSkillPill: skillInput.removeCommand,
          onPopLastSkillPill: skillInput.popLastCommand,
          locale, mentionOpen, mentionResults, setMentionOpen,
          handleSelectMention, onUploadWorkspaceEntries, onRemoveWorkspaceFile,
          workspaceFiles, workspaceUploading, workspaceNotice, workspaceProjectId,
          workspaceDrawerOpen, setWorkspaceDrawerOpen, workspaceFileInputRef,
          workspaceFolderInputRef, onOpenWorkspaceFile, onPinWorkspaceFileToProject,
          onClearWorkspaceNotice, workspaceRefs, attachments, attachedImage,
          onRemoveWorkspaceRef, onClearImage, onOpenAttachment, onRemoveAttachment,
          textareaRef, draftText: skillInput.draftText, handleDraftChange, handlePaste,
          sendKey, streaming, canSend, onSend,
          onSteerOrQueue: onSendQueued ? (mode: "auto" | "queue") => void handleSteerOrQueue(mode) : undefined,
          listening, interimText, fileInputRef, onUploadFiles,
        }} />

        {/* Minimalist Bottom Controls Bar */}
        <div className="@container relative mt-1.5 flex items-center justify-between gap-2">
          <ComposerControls {...{
            plusMenuRef, setPlusOpen, setToolsOpen, uploadingAttachments, workspaceUploading,
            plusOpen, locale, fileInputRef, onUploadWorkspaceEntries, setWorkspaceDrawerOpen,
            workspaceFiles, workspaceDrawerOpen, workspaceFileInputRef,
            workspaceFolderInputRef, setMentionOpen, onChangeRuntimeOptions,
            workspaceToolsActive, toolsMenuRef, setToolsOpenAdvanced, toolsOpen, capabilities,
            providerDefaults, runtimeOptions, customSystemPrompt, toolsOpenAdvanced,
            onChangeCustomSystemPrompt, onSaveAsDefault, thinkingActive, activeChipClass,
            hasCustomParams,
            slashPickerOpen,
            onToggleSlashPicker: () => {
              setPlusOpen(false);
              setToolsOpen(false);
              setMentionOpen(false);
              setSlashDismissed(false);
              setSlashPickerOpen((v) => !v);
              textareaRef.current?.focus();
            },
          }} />

          {/* Right: Mode/Permissions + Mic + Send/Stop */}
          <ComposerFooter {...{
            sttSupported, onToggleListening, listening, locale, streaming, onStop, onSend,
            canSend,
            canSteer: streaming && Boolean(onSendQueued) && Boolean(input.trim()),
            onSteerOrQueue: onSendQueued ? (mode: "auto" | "queue") => void handleSteerOrQueue(mode) : undefined,
            runtimeOptions,
            sessionId,
            projectId: workspaceProjectId,
            onChangeRuntimeOptions,
          }} />
        </div>
      </div>
    </div>
  );
});
