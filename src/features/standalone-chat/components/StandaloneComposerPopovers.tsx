"use client";

import React, { useEffect, useRef } from "react";
import {
  AtSign,
  BookOpen,
  FolderKanban,
  Paperclip,
  StickyNote,
  X,
} from "lucide-react";
import {
  CategorizedSlashMenu,
  type ChatAttachmentItem,
  type PopoverInteractionSource,
} from "@/features/chat";
import type { Locale } from "@/lib/i18n/translations";
import type { WorkspaceRefItem } from "../types";

export interface SlashCommandEntry {
  id: string;
  command: string;
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
  category?: string;
  isSkill?: boolean;
  skillSlug?: string;
  isCustomized?: boolean;
}

export function StandaloneSlashPopover({
  matches,
  locale,
  activeIndex = 0,
  interactionSource = "keyboard",
  onSelectCommand,
  onItemPointerMove,
  onClose,
}: {
  matches: readonly SlashCommandEntry[];
  locale: Locale;
  activeIndex?: number;
  interactionSource?: PopoverInteractionSource;
  onSelectCommand: (command: string) => void;
  onItemPointerMove?: (index: number) => void;
  onClose?: () => void;
}) {
  return (
    <CategorizedSlashMenu
      items={matches}
      locale={locale}
      activeIndex={activeIndex}
      interactionSource={interactionSource}
      listboxId="pw-standalone-slash-menu"
      maxHeightClass="max-h-72"
      onSelect={(cmd) => onSelectCommand(cmd.command)}
      onItemPointerMove={onItemPointerMove}
      onClose={onClose}
    />
  );
}

export function StandaloneMentionPopover({
  open,
  results,
  locale,
  activeIndex = 0,
  interactionSource = "keyboard",
  onClose,
  onSelectMention,
  onItemPointerMove,
}: {
  open: boolean;
  results: WorkspaceRefItem[];
  locale: Locale;
  activeIndex?: number;
  interactionSource?: PopoverInteractionSource;
  onClose: () => void;
  onSelectMention: (ref: WorkspaceRefItem) => void;
  onItemPointerMove?: (index: number) => void;
}) {
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const clampedIndex =
    results.length > 0 ? Math.max(0, Math.min(activeIndex, results.length - 1)) : 0;

  useEffect(() => {
    if (!open || interactionSource !== "keyboard" || results.length === 0) return;
    const el = optionRefs.current[clampedIndex];
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ block: "nearest" });
    }
  }, [clampedIndex, interactionSource, open, results.length]);

  if (!open) return null;

  const listboxId = "pw-standalone-mention-menu";

  return (
    <div
      className="absolute bottom-full left-0 right-0 mb-2 z-40 rounded-2xl border shadow-xl overflow-hidden"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
    >
      <div
        className="flex items-center justify-between border-b px-3 py-1.5 text-[11px] font-semibold"
        style={{
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
      >
        <span>
          {locale === "vi"
            ? "Đính kèm từ PageWise (@ Tài liệu / Ghi chú / Khóa học · ↑↓ chọn)"
            : "Attach from PageWise (@ Documents / Notes / Courses · ↑↓ navigate)"}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded-lg p-0.5 hover:bg-[var(--bg-secondary)]"
          aria-label="Close"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      {results.length === 0 ? (
        <div
          className="px-2 py-3 text-center text-xs"
          style={{ color: "var(--text-muted)" }}
        >
          {locale === "vi" ? "Không tìm thấy kết quả" : "No matches"}
        </div>
      ) : (
        <div
          id={listboxId}
          role="listbox"
          aria-label={locale === "vi" ? "Đính kèm từ PageWise" : "Attach from PageWise"}
          aria-activedescendant={`${listboxId}-opt-${clampedIndex}`}
          className="max-h-60 overflow-y-auto pw-chat-scroll-subtle p-1.5 space-y-0.5"
        >
          {results.map((ref, idx) => {
            const isActive = idx === clampedIndex;
            return (
              <button
                key={`${ref.kind}:${ref.id}`}
                ref={(el) => {
                  optionRefs.current[idx] = el;
                }}
                id={`${listboxId}-opt-${idx}`}
                role="option"
                aria-selected={isActive}
                type="button"
                onMouseMove={() => onItemPointerMove?.(idx)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSelectMention(ref);
                }}
                className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs cursor-pointer transition-colors"
                style={{
                  color: "var(--text-primary)",
                  backgroundColor: isActive ? "var(--accent-soft)" : "transparent",
                }}
              >
                {ref.kind === "document" ? (
                  <BookOpen
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                ) : ref.kind === "note" ? (
                  <StickyNote
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: "#10b981" }}
                  />
                ) : (
                  <FolderKanban
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: "#f59e0b" }}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{ref.title}</div>
                  {ref.subtitle && (
                    <div
                      className="truncate text-[10.5px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {ref.subtitle}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function StandaloneAttachmentChips({
  workspaceRefs,
  attachments,
  attachedImage,
  locale,
  onRemoveWorkspaceRef,
  onClearImage,
  onOpenAttachment,
  onRemoveAttachment,
}: {
  workspaceRefs: WorkspaceRefItem[];
  attachments: ChatAttachmentItem[];
  attachedImage: string | null;
  locale: Locale;
  onRemoveWorkspaceRef: (key: string) => void;
  onClearImage: () => void;
  onOpenAttachment?: (att: ChatAttachmentItem) => void;
  onRemoveAttachment: (id: string) => void;
}) {
  if (workspaceRefs.length === 0 && attachments.length === 0 && !attachedImage) {
    return null;
  }

  return (
    <div className="mb-2 flex flex-wrap items-center gap-1.5 px-1">
      {workspaceRefs.map((ref) => {
        const key = `${ref.kind}:${ref.id}`;
        return (
          <span
            key={key}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            <AtSign className="h-3 w-3" />
            <span className="max-w-[160px] truncate">{ref.title}</span>
            <button
              type="button"
              onClick={() => onRemoveWorkspaceRef(key)}
              className="cursor-pointer hover:opacity-75"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        );
      })}

      {attachedImage && (
        <div
          className="relative inline-flex items-center rounded-xl border overflow-hidden"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <img
            src={attachedImage}
            alt="Preview"
            className="h-11 w-11 object-cover"
          />
          <button
            type="button"
            onClick={onClearImage}
            className="absolute right-0.5 top-0.5 rounded-full bg-black/65 p-0.5 text-white cursor-pointer"
          >
            <X className="h-2.5 w-2.5" />
          </button>
        </div>
      )}

      {attachments.map((att) => (
        <span
          key={att.id}
          className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px]"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => onOpenAttachment?.(att)}
            className={`inline-flex items-center gap-1.5 min-w-0 ${
              onOpenAttachment
                ? "cursor-pointer hover:underline"
                : "cursor-default"
            }`}
            title={
              onOpenAttachment
                ? locale === "vi"
                  ? `${att.name} — Bấm để xem trong Artifact`
                  : `${att.name} — Click to open in Artifact`
                : att.name
            }
          >
            <Paperclip className="h-3 w-3 opacity-70 shrink-0" />
            <span className="max-w-[150px] truncate">{att.name}</span>
          </button>
          <button
            type="button"
            onClick={() => onRemoveAttachment(att.id)}
            className="cursor-pointer opacity-70 hover:opacity-100"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
    </div>
  );
}
