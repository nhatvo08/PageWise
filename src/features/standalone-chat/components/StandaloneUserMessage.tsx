"use client";

import { Paperclip, RotateCcw } from "lucide-react";
import { PromptActions, type ChatAttachmentItem } from "@/features/chat";
import { type ChatAppearanceSettings } from "@/features/settings";
import type { StandaloneMessageItem } from "../types";

interface StandaloneUserMessageProps {
  appearance: ChatAppearanceSettings;
  userUsesAccentFill: boolean;
  msg: StandaloneMessageItem;
  onOpenAttachment: ((att: ChatAttachmentItem) => void) | undefined;
  locale: 'vi' | 'en';
  isEditing: boolean;
  editDraft: string;
  setEditDraft: (value: string) => void;
  setEditingId: (id: string | null) => void;
  onEditMessage: (messageId: string, nextText: string) => void;
  streaming: boolean;
  onSwitchBranch: (targetMessageId: string) => void;
  canRewind?: boolean;
  onRequestRewind?: (userMessageId: string) => void;
}

export function StandaloneUserMessage({
  appearance, userUsesAccentFill, msg, onOpenAttachment, locale, isEditing, editDraft,
  setEditDraft, setEditingId, onEditMessage, streaming, onSwitchBranch, canRewind,
  onRequestRewind,
}: StandaloneUserMessageProps) {
  return (
    <div
      data-chat-prompt={msg.id}
      className={`flex flex-col gap-1 ${
        appearance.messageStyle === "flat" ? "items-start" : "items-end"
      }`}
    >
      <div
        className={
          appearance.messageStyle === "flat"
            ? "relative w-full rounded-2xl border-l-2 px-4 py-3"
            : appearance.messageStyle === "card"
              ? "relative max-w-[88%] rounded-2xl border px-4 py-3 shadow-xs"
              : "relative max-w-[85%] rounded-3xl border px-4 py-3"
        }
        style={{
          fontSize: `${appearance.fontSize}px`,
          lineHeight: appearance.lineHeight,
          backgroundColor: userUsesAccentFill
            ? "var(--accent-soft)"
            : appearance.messageStyle === "flat"
              ? "var(--bg-secondary)"
              : "var(--bg-elevated)",
          borderColor:
            appearance.messageStyle === "flat" || userUsesAccentFill
              ? "var(--accent)"
              : "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
      >
        {msg.imageDataUrl && (
          <img
            src={msg.imageDataUrl}
            alt="Attached"
            className="mb-2.5 max-h-60 rounded-2xl object-contain"
          />
        )}
        {msg.attachments && msg.attachments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {msg.attachments.map((att) => (
              <button
                key={att.id}
                type="button"
                onClick={() => onOpenAttachment?.(att)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                  onOpenAttachment
                    ? "cursor-pointer hover:border-[var(--accent)] hover:text-[var(--accent)]"
                    : "cursor-default"
                }`}
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
                title={
                  onOpenAttachment
                    ? locale === "vi"
                      ? `${att.name} — Bấm để mở trong Artifact Studio`
                      : `${att.name} — Click to open in Artifact Studio`
                    : att.name
                }
              >
                <Paperclip className="h-3 w-3 shrink-0" />
                <span className="max-w-[180px] truncate font-medium">
                  {att.name}
                </span>
              </button>
            ))}
          </div>
        )}

        {isEditing ? (
          <div className="w-[min(360px,52vw)] max-w-full space-y-2">
            <textarea
              autoFocus
              rows={3}
              value={editDraft}
              onChange={(e) => setEditDraft(e.target.value)}
              className="w-full rounded-xl border p-2.5 text-sm outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                color: "var(--text-primary)",
                borderColor: "var(--border-strong)",
              }}
            />
            <div className="flex flex-wrap justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="rounded-full px-3 py-1 text-xs cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
                style={{ color: "var(--text-secondary)" }}
              >
                {locale === "vi" ? "Hủy" : "Cancel"}
              </button>
              <button
                type="button"
                onClick={() => {
                  onEditMessage(msg.id, editDraft.trim());
                  setEditingId(null);
                }}
                disabled={streaming || !editDraft.trim()}
                className="rounded-full px-3.5 py-1 text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-50"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                {locale === "vi" ? "Gửi nhánh mới" : "Send branch"}
              </button>
            </div>
          </div>
        ) : (
          <div className="whitespace-pre-wrap break-words leading-relaxed">
            {msg.content}
          </div>
        )}
      </div>

      {!isEditing && (
        <div className="flex items-center gap-1.5">
          <PromptActions msg={msg} locale={locale} streaming={streaming} onSwitchBranch={onSwitchBranch}
            onEdit={() => {
              setEditingId(msg.id);
              setEditDraft(msg.content);
            }} />
          {canRewind && onRequestRewind && !streaming && (
            <button
              type="button"
              onClick={() => onRequestRewind(msg.id)}
              title={locale === "vi" ? "Quay ngược trạng thái về trước lượt này" : "Rewind session state before this turn"}
              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium cursor-pointer transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              <RotateCcw className="h-3 w-3" />
              <span>{locale === "vi" ? "Rewind" : "Rewind"}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
