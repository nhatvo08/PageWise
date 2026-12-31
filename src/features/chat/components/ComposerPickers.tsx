"use client";

import { Eye, Loader2, Sparkles, StickyNote } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { HighlightItem, NoteItem, TextSelectionInfo } from "@/contracts";
import type { TocItem } from "@/lib/adapters/types";
import type { UnitOption } from "@/lib/learning/units";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import type {
  ChatAttachmentItem, ChatMessageItem, ChatRuntimeOptions, PinnedContextItem,
} from "../types";
import type { PopoverInteractionSource } from "../hooks/usePopoverKeyboardNav";
import { ModelControlsPopover, type ProviderDefaultHints } from "./ModelControlsPopover";
import { ContextMentionMenu } from "./ContextMentionMenu";
import { SlashCommandMenu } from "./SlashCommandMenu";
import { ContextMeterPopover } from "./ContextMeterPopover";
import type { SlashCommandDef } from "../slash-commands";

interface ComposerPickersProps {
  t: ReturnType<typeof useApp>["t"];
  videoStudy: boolean | undefined;
  currentUnitLabel: string | undefined;
  currentUnit: number;
  onScopeChange: (scope: 'unit' | 'book') => void;
  attachedSelection: TextSelectionInfo | null;
  scope: 'unit' | 'book' | 'selection';
  canCapturePage: boolean;
  canVision: boolean;
  onCapturePage: (() => void) | undefined;
  streaming: boolean;
  capturingPage: boolean;
  pageSnapshot: string | null;
  runtimeOptions: ChatRuntimeOptions;
  locale: "vi" | "en";
  onToggleIncludeNotes: () => void;
  includeNotes: boolean;
  hasSlashQuery: boolean;
  slashPickerOpen: boolean;
  onToggleSlashPicker: () => void;
  slashItems: readonly SlashCommandDef[];
  slashActiveIndex: number;
  slashInteractionSource: PopoverInteractionSource;
  onSlashPointerMove: (index: number) => void;
  mentionActiveIndex: number;
  mentionInteractionSource: PopoverInteractionSource;
  onMentionPointerMove: (index: number) => void;
  onCloseSlashMenu: () => void;
  onSelectSlashCommand: (cmd: SlashCommandDef) => void;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  mentionMatch: RegExpExecArray | null;
  onAddPinnedContext: ((item: PinnedContextItem) => void) | undefined;
  units: UnitOption[];
  toc: TocItem[];
  notes: NoteItem[];
  highlights: HighlightItem[];
  pinnedIds: Set<string>;
  onSelectMention: (item: PinnedContextItem) => void;
  setMentionDismissed: React.Dispatch<React.SetStateAction<boolean>>;
  capabilities: ModelCapabilities | undefined;
  providerDefaults: ProviderDefaultHints | undefined;
  customSystemPrompt: string;
  onChangeRuntimeOptions: (patch: Partial<ChatRuntimeOptions>) => void;
  onChangeCustomSystemPrompt: (value: string) => void;
  messages: ChatMessageItem[];
  pinnedContexts: PinnedContextItem[];
  attachments: ChatAttachmentItem[];
  contextWindow: number | null | undefined;
  sessionId: string | undefined;
  onRemovePinnedContext: ((id: string) => void) | undefined;
  onClearAllPinnedContexts: (() => void) | undefined;
}

export function ComposerPickers({
  t, videoStudy, currentUnitLabel, currentUnit, onScopeChange, attachedSelection, scope,
  canCapturePage, canVision, onCapturePage, streaming, capturingPage, pageSnapshot,
  runtimeOptions, locale, onToggleIncludeNotes, includeNotes, hasSlashQuery,
  slashPickerOpen, onToggleSlashPicker, slashItems, slashActiveIndex, slashInteractionSource,
  onSlashPointerMove, mentionActiveIndex, mentionInteractionSource, onMentionPointerMove,
  onCloseSlashMenu, onSelectSlashCommand, mentionMatch,
  onAddPinnedContext, units, toc, notes, highlights, pinnedIds, onSelectMention,
  setMentionDismissed, capabilities, providerDefaults, customSystemPrompt,
  onChangeRuntimeOptions, onChangeCustomSystemPrompt, messages, pinnedContexts, attachments,
  contextWindow, sessionId, onRemovePinnedContext, onClearAllPinnedContexts,
}: ComposerPickersProps) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        {(
          [
            { key: "book", label: t(videoStudy ? "videoAiAll" : "chatScopeBook") },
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
          onClick={onToggleSlashPicker}
          className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium cursor-pointer transition-colors"
          style={{
            backgroundColor: slashPickerOpen ? "var(--accent-soft)" : "var(--bg-primary)",
            borderColor: slashPickerOpen ? "var(--accent)" : "var(--border-subtle)",
            color: slashPickerOpen ? "var(--accent)" : "var(--text-secondary)",
          }}
          title={
            locale === "vi"
              ? "Mở menu chọn nhanh Skills & Lệnh (/)"
              : "Open quick Skills & Commands picker (/)"
          }
        >
          <Sparkles className="h-3 w-3" />
          <span className="font-mono">/</span>
          <span>Skills</span>
        </button>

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
        {hasSlashQuery && (
          <SlashCommandMenu
            matches={slashItems}
            locale={locale}
            activeIndex={slashActiveIndex}
            interactionSource={slashInteractionSource}
            onSelect={onSelectSlashCommand}
            onItemPointerMove={onSlashPointerMove}
            onClose={onCloseSlashMenu}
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
            activeIndex={mentionActiveIndex}
            interactionSource={mentionInteractionSource}
            onSelect={onSelectMention}
            onItemPointerMove={onMentionPointerMove}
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
            sessionId={sessionId}
            locale={locale}
            onRemovePinnedContext={onRemovePinnedContext}
            onClearAllPinnedContexts={onClearAllPinnedContexts}
          />
        </div>
      </div>
    </>
  );
}
