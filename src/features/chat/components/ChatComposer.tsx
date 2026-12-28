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
import { filterSlashCommands } from "./SlashCommandMenu";
import type { SlashCommandDef } from "../slash-commands";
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
  const [menuActiveIndex, setMenuActiveIndex] = useState(0);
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

  const mentionMatch = !mentionDismissed ? /(?:^|\s)@([^\s@]{0,40})$/.exec(input) : null;
  const slashMatch =
    !slashDismissed && !mentionMatch ? /^\/([^\s/]{0,48})$/.exec(input.trimStart()) : null;
  const pinnedIds = useMemo(
    () => new Set(pinnedContexts.map((p) => p.id)),
    [pinnedContexts]
  );
  const canVision = capabilities?.supportsVision ?? true;

  const mentionQuery = mentionMatch ? mentionMatch[1] || "" : null;
  const slashQuery = slashMatch ? slashMatch[1] || "" : null;

  const slashItems = useMemo(
    () => (slashQuery !== null ? filterSlashCommands(slashQuery, slashCommands) : []),
    [slashQuery, slashCommands]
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

  useEffect(() => {
    setMenuActiveIndex(0);
  }, [mentionQuery, slashQuery]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextH = Math.min(168, Math.max(44, el.scrollHeight));
    el.style.height = `${nextH}px`;
  }, [input, textareaRef]);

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
      <QuickFill input={input} commands={slashCommands} change={onInputChange} />
      <ComposerPickers {...{
        t, videoStudy, currentUnitLabel, currentUnit, onScopeChange, attachedSelection, scope,
        canCapturePage, canVision, onCapturePage, streaming, capturingPage, pageSnapshot,
        runtimeOptions, locale, onToggleIncludeNotes, includeNotes, slashMatch, slashItems,
        menuActiveIndex, setSlashDismissed, onInputChange, textareaRef, mentionMatch,
        onAddPinnedContext, units, toc, notes, highlights, pinnedIds, input,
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

      <ComposerInput {...{
        sessionReady, workspaceUploading, onSend, onSteerOrQueue, sttSupported, listening, onToggleListening, fileInputRef, onUploadFiles, readImageFile,
        workspaceFileInputRef, onUploadWorkspaceEntries, setWorkspaceDrawerOpen,
        workspaceFolderInputRef, plusMenuRef, setPlusOpen, streaming, uploadingAttachments,
        plusOpen, locale, workspaceFiles, workspaceDrawerOpen, textareaRef, input,
        setMentionDismissed, setSlashDismissed, onInputChange, handlePaste, slashMatch,
        slashItems, mentionMatch, mentionItems, setMenuActiveIndex, menuActiveIndex,
        onAddPinnedContext, t, videoStudy, onStop, attachedImage, pageSnapshot, attachments,
      }} />
    </div>
  );
}
