"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AtSign,
  BookOpen,
  Eye,
  Loader2,
  Paperclip,
  Send,
  Square,
  StickyNote,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { HighlightItem, NoteItem, TextSelectionInfo } from "@/contracts";
import type { TocItem } from "@/lib/adapters/types";
import type { UnitOption } from "@/lib/learning/units";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import type {
  ChatAttachmentItem,
  ChatMessageItem,
  ChatRuntimeOptions,
  PinnedContextItem,
} from "../types";
import {
  ModelControlsPopover,
  type ProviderDefaultHints,
} from "./ModelControlsPopover";
import {
  ContextMentionMenu,
  filterMentionItems,
} from "./ContextMentionMenu";
import {
  SlashCommandMenu,
  filterSlashCommands,
} from "./SlashCommandMenu";
import { ContextMeterPopover } from "./ContextMeterPopover";

interface ChatComposerProps {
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
  input: string;
  streaming: boolean;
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
  onStop: () => void;
}

const ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_CLIENT_IMAGE_BYTES = 4 * 1024 * 1024;

export function ChatComposer({
  scope,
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
  input,
  streaming,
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
  onStop,
}: ChatComposerProps) {
  const { t, locale } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const localTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const textareaRef = composerInputRef ?? localTextareaRef;
  const [mentionDismissed, setMentionDismissed] = useState(false);
  const [slashDismissed, setSlashDismissed] = useState(false);
  const [menuActiveIndex, setMenuActiveIndex] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const mentionMatch = !mentionDismissed ? /(?:^|\s)@([^\s@]{0,40})$/.exec(input) : null;
  const slashMatch =
    !slashDismissed && !mentionMatch ? /^\/([^\s/]{0,24})$/.exec(input.trimStart()) : null;
  const pinnedIds = useMemo(
    () => new Set(pinnedContexts.map((p) => p.id)),
    [pinnedContexts]
  );
  const canVision = capabilities?.supportsVision ?? true;

  const mentionQuery = mentionMatch ? mentionMatch[1] || "" : null;
  const slashQuery = slashMatch ? slashMatch[1] || "" : null;

  const slashItems = useMemo(
    () => (slashQuery !== null ? filterSlashCommands(slashQuery) : []),
    [slashQuery]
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
        const dropped = e.dataTransfer?.files ? Array.from(e.dataTransfer.files) : [];
        if (dropped.length > 0 && !streaming && !uploadingAttachments) {
          if (onUploadFiles) onUploadFiles(dropped);
          else if (dropped[0]) readImageFile(dropped[0]);
        }
      }}
    >
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        {(
          [
            { key: "book", label: t("chatScopeBook") },
            {
              key: "unit",
              label: currentUnitLabel
                ? `${currentUnitLabel.slice(0, 32)}${currentUnitLabel.length > 32 ? "…" : ""}`
                : `${t("chatScopeUnit")} (${currentUnit})`,
            },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => onScopeChange(item.key)}
            className="rounded-md border px-2 py-0.5 font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor:
                !attachedSelection && scope === item.key
                  ? "var(--accent-soft)"
                  : "var(--bg-primary)",
              borderColor:
                !attachedSelection && scope === item.key
                  ? "var(--accent)"
                  : "var(--border-subtle)",
              color:
                !attachedSelection && scope === item.key
                  ? "var(--accent)"
                  : "var(--text-secondary)",
            }}
          >
            {item.label}
          </button>
        ))}

        {canCapturePage && canVision && onCapturePage && (
          <button
            type="button"
            disabled={streaming || capturingPage}
            onClick={onCapturePage}
            className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium cursor-pointer transition-colors disabled:opacity-45"
            style={{
              backgroundColor:
                pageSnapshot || runtimeOptions.autoPageVision
                  ? "var(--accent-soft)"
                  : "var(--bg-primary)",
              borderColor:
                pageSnapshot || runtimeOptions.autoPageVision
                  ? "var(--accent)"
                  : "var(--border-subtle)",
              color:
                pageSnapshot || runtimeOptions.autoPageVision
                  ? "var(--accent)"
                  : "var(--text-secondary)",
            }}
            title={
              locale === "vi"
                ? "Chụp trang PDF hiện tại gửi cho AI Vision (nhìn biểu đồ, bảng, công thức)"
                : "Capture current PDF page for AI Vision (inspect charts, tables, formulas)"
            }
          >
            {capturingPage ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Eye className="h-3 w-3" />
            )}
            <span>{locale === "vi" ? "Nhìn trang" : "See page"}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleIncludeNotes}
          className="ml-auto inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium cursor-pointer transition-colors"
          style={{
            backgroundColor: includeNotes
              ? "var(--accent-soft)"
              : "var(--bg-primary)",
            borderColor: includeNotes
              ? "var(--accent)"
              : "var(--border-subtle)",
            color: includeNotes ? "var(--accent)" : "var(--text-secondary)",
          }}
          title={t("includeNotesInChatHint")}
        >
          <StickyNote className="h-3 w-3" />
          <span>{t("includeNotesInChat")}</span>
        </button>
      </div>

      <div className="relative">
        {slashMatch && (
          <SlashCommandMenu
            query={slashMatch[1] || ""}
            locale={locale}
            activeIndex={menuActiveIndex}
            onSelect={(cmd) => {
              setSlashDismissed(true);
              onInputChange(`${cmd.command} `);
              textareaRef.current?.focus();
            }}
            onClose={() => setSlashDismissed(true)}
          />
        )}

        {mentionMatch && onAddPinnedContext && (
          <ContextMentionMenu
            query={mentionMatch[1] || ""}
            units={units}
            toc={toc}
            notes={notes}
            highlights={highlights}
            pinnedIds={pinnedIds}
            locale={locale}
            activeIndex={menuActiveIndex}
            onSelect={(item) => {
              onAddPinnedContext(item);
              const cleaned = input.replace(/(?:^|\s)@[^\s@]{0,40}$/, " ").trimStart();
              onInputChange(cleaned);
              textareaRef.current?.focus();
            }}
            onClose={() => setMentionDismissed(true)}
          />
        )}

        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <ModelControlsPopover
            capabilities={capabilities}
            providerDefaults={providerDefaults}
            runtimeOptions={runtimeOptions}
            customSystemPrompt={customSystemPrompt}
            locale={locale}
            onChangeRuntimeOptions={onChangeRuntimeOptions}
            onChangeCustomSystemPrompt={onChangeCustomSystemPrompt}
          />
          <ContextMeterPopover
            messages={messages}
            pinnedContexts={pinnedContexts}
            attachments={attachments}
            scope={scope}
            currentUnit={currentUnit}
            includeNotes={includeNotes}
            followPage={runtimeOptions.followPage !== false}
            contextWindow={contextWindow}
            locale={locale}
            onRemovePinnedContext={onRemovePinnedContext}
            onClearAllPinnedContexts={onClearAllPinnedContexts}
          />
        </div>
      </div>

      {pinnedContexts.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          {pinnedContexts.map((pin) => (
            <span
              key={pin.id}
              className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium max-w-[200px]"
              style={{
                backgroundColor: "var(--accent-soft)",
                borderColor: "var(--accent)",
                color: "var(--accent)",
              }}
            >
              <AtSign className="h-2.5 w-2.5 shrink-0" />
              <span className="truncate">{pin.label}</span>
              {onRemovePinnedContext && (
                <button
                  type="button"
                  onClick={() => onRemovePinnedContext(pin.id)}
                  className="cursor-pointer opacity-75 hover:opacity-100 shrink-0"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      {pageSnapshot && (
        <div
          className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--accent)",
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={pageSnapshot}
              alt="Page snapshot"
              className="h-11 w-9 rounded object-cover border shrink-0"
              style={{ borderColor: "var(--border-subtle)" }}
            />
            <span
              className="text-[11px] font-medium truncate"
              style={{ color: "var(--text-secondary)" }}
            >
              {locale === "vi"
                ? `Ảnh trang ${pageSnapshotUnit ?? currentUnit} (Visual Page Awareness)`
                : `Page ${pageSnapshotUnit ?? currentUnit} snapshot (Visual Page Awareness)`}
            </span>
          </div>
          {onClearPageSnapshot && (
            <button
              type="button"
              onClick={onClearPageSnapshot}
              className="p-0.5 cursor-pointer shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {attachedSelection && (
        <div
          className="flex items-start justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "var(--accent)",
          }}
        >
          <div className="min-w-0">
            <div
              className="text-[10px] font-semibold flex items-center gap-1"
              style={{ color: "var(--accent)" }}
            >
              <BookOpen className="h-3 w-3" />
              <span>
                {t("chatScopeSelection")} · {attachedSelection.unitLabel}
              </span>
            </div>
            <p className="line-clamp-2 text-[11px] mt-0.5">
              “{attachedSelection.text}”
            </p>
          </div>
          <button
            type="button"
            onClick={onClearSelection}
            className="p-0.5 cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {attachments.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] max-w-[220px]"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--accent)",
                color: "var(--text-primary)",
              }}
            >
              {att.kind === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={att.url}
                  alt={att.name}
                  className="h-5 w-5 rounded object-cover shrink-0"
                />
              ) : (
                <Paperclip
                  className="h-3 w-3 shrink-0"
                  style={{ color: "var(--accent)" }}
                />
              )}
              <span className="truncate">{att.name}</span>
              {onRemoveAttachment && (
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.id)}
                  className="cursor-pointer opacity-70 hover:opacity-100 shrink-0"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {attachedImage && (
        <div
          className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--accent)",
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={attachedImage}
              alt="Attached"
              className="h-11 w-14 rounded object-cover border shrink-0"
              style={{ borderColor: "var(--border-subtle)" }}
            />
            <span
              className="text-[11px] font-medium truncate"
              style={{ color: "var(--text-secondary)" }}
            >
              {locale === "vi"
                ? "Ảnh đính kèm (AI Vision)"
                : "Attached image (AI Vision)"}
            </span>
          </div>
          <button
            type="button"
            onClick={onClearImage}
            className="p-0.5 cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSend();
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
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={streaming || uploadingAttachments}
          className="flex h-10 w-10 items-center justify-center rounded-xl border shrink-0 cursor-pointer hover:opacity-85 disabled:opacity-45"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
          title={
            locale === "vi"
              ? "Đính kèm nhiều tệp (Ảnh, PDF, DOCX, TXT, CSV, Audio) hoặc Ctrl+V dán ảnh"
              : "Attach files (Images, PDF, DOCX, TXT, CSV, Audio) or Ctrl+V paste image"
          }
        >
          {uploadingAttachments ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Paperclip className="h-4 w-4" />
          )}
        </button>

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
              onSend();
            }
          }}
          placeholder={t("chatPlaceholder")}
          className="flex-1 resize-none overflow-y-auto rounded-xl border px-3 py-2 text-sm outline-none"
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
              uploadingAttachments ||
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
    </div>
  );
}
