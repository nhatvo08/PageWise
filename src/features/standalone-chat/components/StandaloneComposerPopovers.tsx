"use client";

import {
  AtSign,
  BookOpen,
  FolderKanban,
  Paperclip,
  StickyNote,
  X,
} from "lucide-react";
import type { ChatAttachmentItem } from "@/features/chat";
import type { Locale } from "@/lib/i18n/translations";
import type { WorkspaceRefItem } from "../types";

export interface SlashCommandEntry {
  id: string;
  command: string;
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
}

export function StandaloneSlashPopover({
  matches,
  locale,
  onSelectCommand,
}: {
  matches: SlashCommandEntry[];
  locale: Locale;
  onSelectCommand: (command: string) => void;
}) {
  if (matches.length === 0) return null;
  return (
    <div
      className="absolute bottom-full left-0 right-0 mb-2 z-40 max-h-60 overflow-y-auto pw-chat-scroll-subtle rounded-2xl border p-1.5 shadow-xl space-y-0.5"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {matches.map((cmd) => (
        <button
          key={cmd.id}
          type="button"
          onClick={() => onSelectCommand(`${cmd.command} `)}
          className="w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors hover:bg-[var(--bg-secondary)] cursor-pointer"
        >
          <div className="min-w-0">
            <span
              className="font-mono font-semibold mr-2"
              style={{ color: "var(--accent)" }}
            >
              {cmd.command}
            </span>
            <span className="font-medium">
              {locale === "vi" ? cmd.labelVi : cmd.labelEn}
            </span>
            <div
              className="text-[11px] truncate mt-0.5"
              style={{ color: "var(--text-muted)" }}
            >
              {locale === "vi" ? cmd.descVi : cmd.descEn}
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}

export function StandaloneMentionPopover({
  open,
  results,
  locale,
  onClose,
  onSelectMention,
}: {
  open: boolean;
  results: WorkspaceRefItem[];
  locale: Locale;
  onClose: () => void;
  onSelectMention: (ref: WorkspaceRefItem) => void;
}) {
  if (!open) return null;
  return (
    <div
      className="absolute bottom-full left-0 right-0 mb-2 z-40 max-h-64 overflow-y-auto pw-chat-scroll-subtle rounded-2xl border p-1.5 shadow-xl space-y-1"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div
        className="flex items-center justify-between px-2.5 py-1 text-[11px] font-semibold"
        style={{ color: "var(--text-muted)" }}
      >
        <span>
          {locale === "vi"
            ? "Đính kèm từ PageWise (@ Tài liệu / Ghi chú / Khóa học)"
            : "Attach from PageWise (@ Documents / Notes / Courses)"}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded-lg p-0.5 hover:bg-[var(--bg-secondary)]"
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
        results.map((ref) => (
          <button
            key={`${ref.kind}:${ref.id}`}
            type="button"
            onClick={() => onSelectMention(ref)}
            className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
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
        ))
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
          {/* eslint-disable-next-line @next/next/no-img-element */}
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
