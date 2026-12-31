"use client";

import React, { useState } from "react";
import {
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  MapPin,
  Pencil,
  RotateCcw,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { UserSkillMessageBody } from "@/features/chat";
import type { CourseChatMessage, CrossDocCitation } from "../schemas";

interface BranchNavigatorProps {
  messageId: string;
  siblingIds?: string[];
  streaming: boolean;
  onSwitchBranch?: (targetMessageId: string) => void;
}

export function BranchNavigator({
  messageId,
  siblingIds,
  streaming,
  onSwitchBranch,
}: BranchNavigatorProps) {
  const siblingIdx = siblingIds ? siblingIds.indexOf(messageId) : -1;
  if (!siblingIds || siblingIds.length <= 1 || siblingIdx < 0 || !onSwitchBranch) {
    return null;
  }

  return (
    <div
      className="inline-flex items-center gap-0.5 rounded-md border px-1 py-0.5 text-[10.5px]"
      style={{
        borderColor: "var(--border-subtle)",
        backgroundColor: "var(--bg-elevated)",
        color: "var(--text-secondary)",
      }}
    >
      <button
        type="button"
        disabled={streaming || siblingIdx <= 0}
        onClick={() => onSwitchBranch(siblingIds[siblingIdx - 1])}
        className="p-0.5 cursor-pointer disabled:opacity-30"
      >
        <ChevronLeft className="h-3 w-3" />
      </button>
      <span className="font-mono px-0.5">
        {siblingIdx + 1}/{siblingIds.length}
      </span>
      <button
        type="button"
        disabled={streaming || siblingIdx >= siblingIds.length - 1}
        onClick={() => onSwitchBranch(siblingIds[siblingIdx + 1])}
        className="p-0.5 cursor-pointer disabled:opacity-30"
      >
        <ChevronRight className="h-3 w-3" />
      </button>
    </div>
  );
}

interface UserCourseMessageProps {
  msg: CourseChatMessage;
  streaming: boolean;
  branchNav: React.ReactNode;
  onEditMessage?: (messageId: string, newContent: string) => void;
}

export function UserCourseMessage({
  msg,
  streaming,
  branchNav,
  onEditMessage,
}: UserCourseMessageProps) {
  const { locale, t } = useApp();
  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(msg.content);

  return (
    <div className="group flex flex-col items-end gap-1">
      <div
        className="max-w-[92%] rounded-2xl px-4 py-2.5 text-sm space-y-2"
        style={{
          backgroundColor: "var(--accent)",
          color: "var(--accent-foreground)",
        }}
      >
        {msg.imageDataUrl && (
          <img
            src={msg.imageDataUrl}
            alt="Attached"
            className="max-h-44 rounded-xl object-contain bg-black/10"
          />
        )}
        {msg.attachments && msg.attachments.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {msg.attachments.map((att) => (
              <span
                key={att.id}
                className="rounded-md bg-black/15 px-2 py-0.5 text-[11px]"
              >
                {att.name}
              </span>
            ))}
          </div>
        )}
        {editing ? (
          <div className="space-y-2 min-w-[220px]">
            <textarea
              rows={3}
              value={editDraft}
              onChange={(e) => setEditDraft(e.target.value)}
              className="w-full rounded-xl p-2 text-xs text-[var(--text-primary)] bg-[var(--bg-primary)] outline-none resize-none"
            />
            <div className="flex justify-end gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setEditDraft(msg.content);
                }}
                className="rounded-lg px-2 py-1 bg-black/15 cursor-pointer"
              >
                {t("cancel")}
              </button>
              <button
                type="button"
                onClick={() => {
                  const trimmed = editDraft.trim();
                  if (trimmed && onEditMessage) {
                    setEditing(false);
                    onEditMessage(msg.id, trimmed);
                  }
                }}
                className="rounded-lg px-2.5 py-1 font-semibold bg-white/90 text-slate-900 cursor-pointer"
              >
                {t("nbSend2")}
              </button>
            </div>
          </div>
        ) : (
          <UserSkillMessageBody
            content={msg.content}
            variant="on-accent"
            className="whitespace-pre-wrap text-[13.5px] leading-relaxed"
          />
        )}
      </div>
      <div className="flex items-center gap-1.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
        {branchNav}
        {!editing && !streaming && onEditMessage && (
          <button
            type="button"
            onClick={() => {
              setEditDraft(msg.content);
              setEditing(true);
            }}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] cursor-pointer hover:opacity-100 opacity-75"
            style={{ color: "var(--text-muted)" }}
            title={locale === "vi" ? "Chỉnh sửa & tạo nhánh mới" : "Edit & branch"}
          >
            <Pencil className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  );
}

interface AssistantMessageFooterProps {
  msg: CourseChatMessage;
  msgIdx: number;
  isLast: boolean;
  pinned: boolean;
  copied: boolean;
  branchNav: React.ReactNode;
  onInspectCitation: (citation: CrossDocCitation) => void;
  onPinMessage: (msg: CourseChatMessage, msgIdx: number) => void;
  onSaveFlashcard: (msg: CourseChatMessage, msgIdx: number) => void;
  onCopy: (msg: CourseChatMessage) => void;
  onSelectFollowup: (q: string) => void;
  onRegenerate?: () => void;
}

export function AssistantMessageFooter({
  msg,
  msgIdx,
  isLast,
  pinned,
  copied,
  branchNav,
  onInspectCitation,
  onPinMessage,
  onSaveFlashcard,
  onCopy,
  onSelectFollowup,
  onRegenerate,
}: AssistantMessageFooterProps) {
  const { locale, t } = useApp();

  return (
    <div
      className="mt-3 pt-2.5 border-t space-y-2.5"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      {msg.citations && msg.citations.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {msg.citations.map((c, idx) => (
            <button
              key={`${c.documentId}-${c.unitIndex}-${idx}`}
              type="button"
              onClick={() => onInspectCitation(c)}
              title={c.snippet}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium cursor-pointer hover:opacity-80"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <span className="font-bold">[{c.index ?? idx + 1}]</span>
              <MapPin className="h-3 w-3 shrink-0" />
              <span className="truncate max-w-[180px]">
                {c.documentTitle} · {c.unitLabel}
              </span>
            </button>
          ))}
        </div>
      )}

      {msg.followups && msg.followups.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {msg.followups.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => onSelectFollowup(q)}
              className="rounded-xl border px-2.5 py-1.5 text-left text-[11.5px] cursor-pointer transition-colors hover:opacity-90"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-secondary)",
                color: "var(--text-primary)",
              }}
            >
              {q}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSaveFlashcard(msg, msgIdx)}
            className="rounded-lg border px-2 py-1 font-medium cursor-pointer hover:opacity-85"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            {t("nbSaveCard")}
          </button>
          <button
            type="button"
            disabled={pinned}
            onClick={() => onPinMessage(msg, msgIdx)}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium cursor-pointer hover:opacity-85 disabled:opacity-60"
            style={{
              backgroundColor: pinned ? "var(--accent-soft)" : "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: pinned ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            {pinned ? <Check className="h-3 w-3" /> : <BookmarkPlus className="h-3 w-3" />}
            <span>{pinned ? t("nbPinnedToStudio") : t("nbPinToStudio")}</span>
          </button>
          <button
            type="button"
            onClick={() => onCopy(msg)}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium cursor-pointer hover:opacity-85"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            <span>{copied ? (locale === "vi" ? "Đã chép" : "Copied") : "Copy"}</span>
          </button>
          {isLast && onRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              title={locale === "vi" ? "Tạo lại câu trả lời" : "Regenerate reply"}
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          )}
          {branchNav}
        </div>

        {msg.meta?.model && (
          <span className="font-mono text-[10px] opacity-60 truncate max-w-[140px]">
            {msg.meta.model}
            {msg.meta.durationMs ? ` · ${(msg.meta.durationMs / 1000).toFixed(1)}s` : ""}
          </span>
        )}
      </div>
    </div>
  );
}
