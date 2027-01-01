"use client";

import { QuickFill } from "@/features/chat-extensions";
import { useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type { HighlightItem, NoteItem, TextSelectionInfo } from "@/contracts";
import type { TocItem } from "@/lib/adapters/types";
import type { UnitOption } from "@/lib/learning/units";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import type {
  ChatAttachmentItem, ChatMessageItem, ChatRuntimeOptions, ChatWorkspaceFileItem,
  PinnedContextItem,
} from "../types";
import { extractDroppedWorkspaceEntries, type UploadableWorkspaceEntry } from "../hooks/useWorkspaceFiles";
import { type ProviderDefaultHints } from "./ModelControlsPopover";
import { SLASH_COMMANDS, type SlashCommandDef } from "../slash-commands";
import { ActiveSkillPillsBar } from "./SkillPillBar";
import { ComposerPickers } from "./ComposerPickers";
import { ComposerSuggestions } from "./ComposerSuggestions";
import { ComposerInput } from "./ComposerInput";
import { useChatComposerPopovers } from "./useChatComposerPopovers";

interface ChatComposerProps {
  videoStudy?: boolean;
  slashCommands?: readonly SlashCommandDef[];
  scope: "selection" | "unit" | "book";
  currentUnit: number;
  currentUnitLabel?: string;
  units?: UnitOption[];
  toc?: TocItem[];
  notes?: NoteItem[];
  highlights?: HighlightItem[];
  pinnedContexts?: PinnedContextItem[];
  onAddPinnedContext?: (item: PinnedContextItem) => void;
  onRemovePinnedContext?: (id: string) => void;
  onClearAllPinnedContexts?: () => void;
  messages?: ChatMessageItem[];
  contextWindow?: number | null;
  sessionId?: string;
  composerInputRef?: React.RefObject<HTMLTextAreaElement | null>;
  canCapturePage?: boolean;
  pageSnapshot?: string | null;
  pageSnapshotUnit?: number | null;
  capturingPage?: boolean;
  onCapturePage?: () => void;
  onClearPageSnapshot?: () => void;
  includeNotes: boolean;
  attachedSelection: TextSelectionInfo | null;
  attachedImage: string | null;
  attachments?: ChatAttachmentItem[];
  uploadingAttachments?: boolean;
  onUploadFiles?: (files: File[]) => void;
  onRemoveAttachment?: (id: string) => void;
  workspaceFiles?: ChatWorkspaceFileItem[];
  workspaceUploading?: boolean;
  workspaceNotice?: string | null;
  onUploadWorkspaceEntries?: (entries: UploadableWorkspaceEntry[]) => void;
  onOpenWorkspaceFile?: (file: ChatWorkspaceFileItem) => void;
  onRemoveWorkspaceFile?: (id: string) => void;
  onClearWorkspaceNotice?: () => void;
  input: string;
  streaming: boolean;
  sessionReady?: boolean;
  capabilities?: ModelCapabilities;
  providerDefaults?: ProviderDefaultHints;
  runtimeOptions: ChatRuntimeOptions;
  customSystemPrompt: string;
  onChangeRuntimeOptions: (patch: Partial<ChatRuntimeOptions>) => void;
  onChangeCustomSystemPrompt: (value: string) => void;
  onScopeChange: (scope: "unit" | "book") => void;
  onToggleIncludeNotes: () => void;
  onClearSelection: () => void;
  onAttachImage: (dataUrl: string) => void;
  onClearImage: () => void;
  onInputChange: (val: string) => void;
  onSend: () => void;
  onSteerOrQueue?: (mode: "auto" | "queue") => void;
  sttSupported?: boolean;
  listening?: boolean;
  onToggleListening?: () => void;
  onStop: () => void;
}

export function ChatComposer({
  slashCommands,
  scope,
  videoStudy,
  currentUnit,
  currentUnitLabel,
  units = [],
  toc = [],
  notes = [],
  highlights = [],
  pinnedContexts = [],
  onAddPinnedContext,
  onRemovePinnedContext,
  onClearAllPinnedContexts,
  messages = [],
  contextWindow,
  sessionId,
  composerInputRef,
  canCapturePage = false,
  pageSnapshot = null,
  pageSnapshotUnit = null,
  capturingPage = false,
  onCapturePage,
  onClearPageSnapshot,
  includeNotes,
  attachedSelection,
  attachedImage,
  attachments = [],
  uploadingAttachments = false,
  onUploadFiles,
  onRemoveAttachment,
  workspaceFiles = [],
  workspaceUploading = false,
  workspaceNotice = null,
  onUploadWorkspaceEntries,
  onOpenWorkspaceFile,
  onRemoveWorkspaceFile,
  onClearWorkspaceNotice,
  input,
  streaming,
  sessionReady = true,
  capabilities,
  providerDefaults,
  runtimeOptions,
  customSystemPrompt,
  onChangeRuntimeOptions,
  onChangeCustomSystemPrompt,
  onScopeChange,
  onToggleIncludeNotes,
  onClearSelection,
  onAttachImage,
  onClearImage,
  onInputChange,
  onSend,
  onSteerOrQueue,
  sttSupported,
  listening,
  onToggleListening,
  onStop,
}: ChatComposerProps) {
  const { t, locale } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const workspaceFileInputRef = useRef<HTMLInputElement | null>(null);
  const workspaceFolderInputRef = useRef<HTMLInputElement | null>(null);
  const plusMenuRef = useRef<HTMLDivElement | null>(null);
  const localTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const textareaRef = composerInputRef ?? localTextareaRef;
  const [isDragging, setIsDragging] = useState(false);
  const [workspaceDrawerOpen, setWorkspaceDrawerOpen] = useState(false);

  const effectiveSlashCommands = slashCommands ?? SLASH_COMMANDS;
  const canVision = capabilities?.supportsVision ?? true;

  const {
    plusOpen,
    setPlusOpen,
    setMentionDismissed,
    setSlashDismissed,
    slashPickerOpen,
    setSlashPickerOpen,
    skillInput,
    mentionMatch,
    hasSlashMenu,
    pinnedIds,
    slashItems,
    slashNav,
    mentionNav,
    handleSelectSlashCommand,
    handleSelectMention,
    handlePopoverKeyDown,
    readImageFile,
    handlePaste,
  } = useChatComposerPopovers({
    input,
    locale,
    effectiveSlashCommands,
    units,
    toc,
    notes,
    highlights,
    pinnedContexts,
    plusMenuRef,
    textareaRef,
    onInputChange,
    onAddPinnedContext,
    onAttachImage,
  });

  return (
    <div
      className="border-t p-3 space-y-2 shrink-0 transition-colors"
      style={{
        backgroundColor: isDragging ? "var(--accent-soft)" : "var(--bg-elevated)",
        borderColor: isDragging ? "var(--accent)" : "var(--border-subtle)",
      }}
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes("Files")) {
          e.preventDefault();
          setIsDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsDragging(false);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (streaming || uploadingAttachments || workspaceUploading) return;
        if (onUploadWorkspaceEntries) {
          void extractDroppedWorkspaceEntries(e.dataTransfer).then((entries) => {
            if (entries.length > 0) {
              onUploadWorkspaceEntries(entries);
              setWorkspaceDrawerOpen(true);
            }
          });
          return;
        }
        const dropped = e.dataTransfer?.files ? Array.from(e.dataTransfer.files) : [];
        if (dropped.length > 0) {
          if (onUploadFiles) onUploadFiles(dropped);
          else if (dropped[0]) readImageFile(dropped[0]);
        }
      }}
    >
      <QuickFill input={input} commands={effectiveSlashCommands} change={onInputChange} />
      <ComposerPickers {...{
        t, videoStudy, currentUnitLabel, currentUnit, onScopeChange, attachedSelection, scope,
        canCapturePage, canVision, onCapturePage, streaming, capturingPage, pageSnapshot,
        runtimeOptions, locale, onToggleIncludeNotes, includeNotes,
        hasSlashQuery: hasSlashMenu,
        slashPickerOpen,
        onToggleSlashPicker: () => {
          setMentionDismissed(true);
          setSlashDismissed(false);
          setSlashPickerOpen((prev) => !prev);
          textareaRef.current?.focus();
        },
        slashItems,
        slashActiveIndex: slashNav.activeIndex,
        slashInteractionSource: slashNav.interactionSource,
        onSlashPointerMove: slashNav.onItemPointerMove,
        mentionActiveIndex: mentionNav.activeIndex,
        mentionInteractionSource: mentionNav.interactionSource,
        onMentionPointerMove: mentionNav.onItemPointerMove,
        onCloseSlashMenu: () => {
          setSlashDismissed(true);
          setSlashPickerOpen(false);
        },
        onSelectSlashCommand: handleSelectSlashCommand,
        textareaRef, mentionMatch,
        onAddPinnedContext, units, toc, notes, highlights, pinnedIds,
        onSelectMention: handleSelectMention,
        setMentionDismissed, capabilities, providerDefaults, customSystemPrompt,
        onChangeRuntimeOptions, onChangeCustomSystemPrompt, messages, pinnedContexts,
        attachments, contextWindow, sessionId, onRemovePinnedContext,
        onClearAllPinnedContexts,
      }} />
      <ComposerSuggestions {...{
        onUploadWorkspaceEntries, onRemoveWorkspaceFile, workspaceFiles, workspaceUploading,
        workspaceNotice, locale, workspaceDrawerOpen, setWorkspaceDrawerOpen,
        workspaceFileInputRef, workspaceFolderInputRef, onOpenWorkspaceFile,
        onClearWorkspaceNotice, pinnedContexts, onRemovePinnedContext, pageSnapshot,
        pageSnapshotUnit, currentUnit, onClearPageSnapshot, attachedSelection, t,
        onClearSelection, attachments, onRemoveAttachment, attachedImage, onClearImage,
      }} />

      <ActiveSkillPillsBar
        pills={skillInput.attachedMeta}
        locale={locale}
        onRemove={skillInput.removeCommand}
        compact
      />

      <ComposerInput {...{
        sessionReady, workspaceUploading, onSend, onSteerOrQueue, sttSupported, listening, onToggleListening, fileInputRef, onUploadFiles, readImageFile,
        workspaceFileInputRef, onUploadWorkspaceEntries, setWorkspaceDrawerOpen,
        workspaceFolderInputRef, plusMenuRef, setPlusOpen, streaming, uploadingAttachments,
        plusOpen, locale, workspaceFiles, workspaceDrawerOpen, textareaRef,
        input: skillInput.draftText,
        hasAttachedSkills: skillInput.attachedCommands.length > 0,
        primarySkillCommand: skillInput.attachedCommands[0],
        onPopLastSkillPill: skillInput.popLastCommand,
        onPopoverKeyDown: handlePopoverKeyDown,
        onDraftChange: (val: string) => {
          setMentionDismissed(false);
          setSlashDismissed(false);
          if (slashPickerOpen && !val.includes("/")) setSlashPickerOpen(false);
          skillInput.setDraftText(val);
        },
        handlePaste,
        t, videoStudy, onStop, attachedImage, pageSnapshot, attachments,
      }} />
    </div>
  );
}
