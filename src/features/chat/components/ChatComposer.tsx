"use client";

import { QuickFill } from "@/features/chat-extensions";
import { useEffect, useMemo, useRef, useState } from "react";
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
import { filterMentionItems } from "./ContextMentionMenu";
import { SLASH_COMMANDS, type SlashCommandDef } from "../slash-commands";
import { usePopoverKeyboardNav } from "../hooks/usePopoverKeyboardNav";
import { useSkillPillInput } from "../hooks/useSkillPillInput";
import { ActiveSkillPillsBar } from "./SkillPillBar";
import { ComposerPickers } from "./ComposerPickers";
import { ComposerSuggestions } from "./ComposerSuggestions";
import { ComposerInput } from "./ComposerInput";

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

const ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_CLIENT_IMAGE_BYTES = 4 * 1024 * 1024;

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
  const [mentionDismissed, setMentionDismissed] = useState(false);
  const [slashDismissed, setSlashDismissed] = useState(false);
  const [slashPickerOpen, setSlashPickerOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [plusOpen, setPlusOpen] = useState(false);
  const [workspaceDrawerOpen, setWorkspaceDrawerOpen] = useState(false);

  useEffect(() => {
    if (!plusOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (plusMenuRef.current && !plusMenuRef.current.contains(e.target as Node)) {
        setPlusOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPlusOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [plusOpen]);

  const effectiveSlashCommands = slashCommands ?? SLASH_COMMANDS;
  const skillInput = useSkillPillInput({
    input,
    commands: effectiveSlashCommands,
    onInputChange,
    slashDismissed,
    forceOpen: slashPickerOpen,
  });

  const mentionMatch = !mentionDismissed
    ? /(?:^|\s)@([^\s@]{0,40})$/.exec(skillInput.draftText)
    : null;
  const hasSlashMenu = !mentionMatch && skillInput.isSlashActive && skillInput.slashMatches.length > 0;
  const pinnedIds = useMemo(
    () => new Set(pinnedContexts.map((p) => p.id)),
    [pinnedContexts]
  );
  const canVision = capabilities?.supportsVision ?? true;

  const mentionQuery = mentionMatch ? mentionMatch[1] || "" : null;
  const slashItems = useMemo(
    () => (hasSlashMenu ? skillInput.slashMatches : []),
    [hasSlashMenu, skillInput.slashMatches]
  );
  const mentionItems = useMemo(
    () =>
      mentionQuery !== null && onAddPinnedContext
        ? filterMentionItems({
            query: mentionQuery,
            units,
            toc,
            notes,
            highlights,
            pinnedIds,
            locale,
          })
        : [],
    [highlights, locale, mentionQuery, notes, onAddPinnedContext, pinnedIds, toc, units]
  );

  const handleSelectSlashCommand = (cmd: SlashCommandDef) => {
    setSlashDismissed(true);
    setSlashPickerOpen(false);
    skillInput.attachCommand(cmd.command);
    textareaRef.current?.focus();
  };

  const handleSelectMention = (item: PinnedContextItem) => {
    if (!onAddPinnedContext) return;
    onAddPinnedContext(item);
    const cleaned = skillInput.draftText.replace(/(?:^|\s)@[^\s@]{0,40}$/, " ").trimStart();
    skillInput.setDraftText(cleaned);
    textareaRef.current?.focus();
  };

  const slashNav = usePopoverKeyboardNav({
    isOpen: hasSlashMenu,
    itemCount: slashItems.length,
    resetKey: `${skillInput.slashQuery ?? ""}:${slashPickerOpen ? "1" : "0"}`,
    onSelectIndex: (idx) => {
      const chosen = slashItems[idx];
      if (chosen) handleSelectSlashCommand(chosen);
    },
    onClose: () => {
      setSlashDismissed(true);
      setSlashPickerOpen(false);
    },
  });

  const mentionNav = usePopoverKeyboardNav({
    isOpen: Boolean(mentionMatch && onAddPinnedContext && mentionItems.length > 0),
    itemCount: mentionItems.length,
    resetKey: mentionQuery ?? "",
    onSelectIndex: (idx) => {
      const chosen = mentionItems[idx];
      if (chosen) handleSelectMention(chosen);
    },
    onClose: () => setMentionDismissed(true),
  });

  const handlePopoverKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>): boolean => {
    if (hasSlashMenu && slashNav.handleKeyDown(e)) return true;
    if (mentionMatch && onAddPinnedContext && mentionNav.handleKeyDown(e)) return true;
    if (e.key === "Escape" && (mentionMatch || skillInput.isSlashActive || slashPickerOpen)) {
      e.preventDefault();
      setMentionDismissed(true);
      setSlashDismissed(true);
      setSlashPickerOpen(false);
      return true;
    }
    return false;
  };

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextH = Math.min(168, Math.max(44, el.scrollHeight));
    el.style.height = `${nextH}px`;
  }, [skillInput.draftText, textareaRef]);

  const readImageFile = (file: File) => {
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) return;
    if (file.size > MAX_CLIENT_IMAGE_BYTES) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onAttachImage(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.kind === "file" && ALLOWED_IMAGE_TYPES.has(item.type)) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          readImageFile(file);
          break;
        }
      }
    }
  };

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
