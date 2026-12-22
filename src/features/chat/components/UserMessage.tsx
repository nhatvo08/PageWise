"use client";

import React from "react";
import { Pencil, ChevronLeft, ChevronRight, Paperclip } from "lucide-react";
import type { ChatAttachmentItem, ChatMessageItem } from "../schemas";

interface UserMessageProps {
  msg: ChatMessageItem;
  onOpenAttachment: ((att: ChatAttachmentItem) => void) | undefined;
  locale: 'vi' | 'en';
  isEditingUser: boolean;
  editDraft: string;
  setEditDraft: React.Dispatch<React.SetStateAction<string>>;
  setIsEditingUser: React.Dispatch<React.SetStateAction<boolean>>;
  onEditMessage: ((messageId: string, nextContent: string) => void) | undefined;
  streaming: boolean;
  siblings: string[];
  onSwitchBranch: ((targetMessageId: string) => void) | undefined;
  currentSiblingPos: number;
}

export function UserMessage({
  msg, onOpenAttachment, locale, isEditingUser, editDraft, setEditDraft, setIsEditingUser,
  onEditMessage, streaming, siblings, onSwitchBranch, currentSiblingPos,
}: UserMessageProps) {
  return (
    <div className="flex flex-col items-end">
      <div
        className="max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed"
        style={{
          backgroundColor: "var(--accent)",
          color: "var(--accent-foreground)",
        }}
      >
        {msg.imageDataUrl && (
          <div className="mb-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={msg.imageDataUrl}
              alt="Attached"
              className="max-h-44 rounded-lg object-contain border border-white/20"
            />
          </div>
        )}

        {msg.contextSnippet && (
          <div
            className="mb-2 rounded-lg px-2.5 py-1.5 text-[11px] italic line-clamp-3"
            style={{ backgroundColor: "rgba(255,255,255,0.14)" }}
          >
            “{msg.contextSnippet}”
          </div>
        )}

        {msg.attachments && msg.attachments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {msg.attachments.map((att) =>
              att.kind === "image" ? (
                <button
                  key={att.id}
                  type="button"
                  onClick={() => onOpenAttachment?.(att)}
                  className={onOpenAttachment ? "cursor-pointer" : "cursor-default"}
                  title={
                    onOpenAttachment
                      ? locale === "vi"
                        ? "Bấm để mở ảnh trong Artifact Studio"
                        : "Click to open image in Artifact Studio"
                      : att.name
                  }
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={att.url}
                    alt={att.name}
                    className="max-h-36 rounded-lg object-contain border border-white/20"
                  />
                </button>
              ) : onOpenAttachment ? (
                <button
                  key={att.id}
                  type="button"
                  onClick={() => onOpenAttachment(att)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium underline cursor-pointer hover:opacity-90"
                  style={{ backgroundColor: "rgba(255,255,255,0.16)" }}
                  title={
                    locale === "vi"
                      ? `${att.name} — Bấm để mở trong Artifact Studio`
                      : `${att.name} — Click to open in Artifact Studio`
                  }
                >
                  <Paperclip className="h-3 w-3 shrink-0" />
                  <span className="truncate max-w-[180px]">{att.name}</span>
                </button>
              ) : (
                <a
                  key={att.id}
                  href={att.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium underline"
                  style={{ backgroundColor: "rgba(255,255,255,0.16)" }}
                >
                  <Paperclip className="h-3 w-3 shrink-0" />
                  <span className="truncate max-w-[180px]">{att.name}</span>
                </a>
              )
            )}
          </div>
        )}

        {isEditingUser ? (
          <div className="space-y-2 min-w-[220px]">
            <textarea
              rows={3}
              value={editDraft}
              onChange={(e) => setEditDraft(e.target.value)}
              className="w-full rounded-lg border px-2 py-1.5 text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                color: "var(--text-primary)",
                borderColor: "var(--border-strong)",
              }}
            />
            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setIsEditingUser(false);
                  setEditDraft(msg.content);
                }}
                className="rounded-md px-2 py-0.5 text-[11px] cursor-pointer opacity-80 hover:opacity-100"
              >
                {locale === "vi" ? "Hủy" : "Cancel"}
              </button>
              <button
                type="button"
                disabled={!editDraft.trim()}
                onClick={() => {
                  setIsEditingUser(false);
                  onEditMessage?.(msg.id, editDraft.trim());
                }}
                className="rounded-md px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  color: "var(--accent)",
                }}
              >
                {locale === "vi" ? "Gửi nhánh mới" : "Send branch"}
              </button>
            </div>
          </div>
        ) : (
          <div className="group/user space-y-1">
            <p className="whitespace-pre-wrap">{msg.content}</p>
            {!streaming && onEditMessage && !msg.id.startsWith("tmp-") && (
              <div className="flex items-center justify-end gap-2 pt-0.5 opacity-70 group-hover/user:opacity-100">
                {siblings.length > 1 && onSwitchBranch && currentSiblingPos >= 0 && (
                  <span className="inline-flex items-center gap-0.5 text-[10px]">
                    <button
                      type="button"
                      disabled={currentSiblingPos <= 0}
                      onClick={() => onSwitchBranch(siblings[currentSiblingPos - 1])}
                      className="p-0.5 cursor-pointer disabled:opacity-35"
                    >
                      <ChevronLeft className="h-3 w-3" />
                    </button>
                    <span>
                      {currentSiblingPos + 1}/{siblings.length}
                    </span>
                    <button
                      type="button"
                      disabled={currentSiblingPos >= siblings.length - 1}
                      onClick={() => onSwitchBranch(siblings[currentSiblingPos + 1])}
                      className="p-0.5 cursor-pointer disabled:opacity-35"
                    >
                      <ChevronRight className="h-3 w-3" />
                    </button>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditDraft(msg.content);
                    setIsEditingUser(true);
                  }}
                  className="inline-flex items-center gap-0.5 text-[10px] cursor-pointer hover:underline"
                  title={locale === "vi" ? "Chỉnh sửa & rẽ nhánh" : "Edit & branch"}
                >
                  <Pencil className="h-2.5 w-2.5" />
                  <span>{locale === "vi" ? "Sửa" : "Edit"}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
