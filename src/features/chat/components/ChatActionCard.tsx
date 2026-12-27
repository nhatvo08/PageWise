"use client";

import React, { useEffect, useRef, useState } from "react";
import { Bookmark, Check, Highlighter, Layers, Loader2, Pencil, X } from "lucide-react";
import { NoteProposalCard } from "./NoteProposalCard";
import { ExtensionProposalCard, isExtensionAction } from "@/features/chat-extensions";
import { isWorkspaceProposalData, WorkspaceActionCard } from "./WorkspaceActionCard";
import { isNoteAction } from "../note-actions";
import type { BookmarkItem } from "@/contracts";
import type { ChatActionCardPart } from "../types";
import { useChatApproval } from "./useChatApproval";
import { ActionDrafts } from "./ActionDrafts";

interface ChatActionCardProps {
  part: ChatActionCardPart;
  documentId?: string;
  locale: "vi" | "en";
  messageId: string;
  streaming?: boolean;
  autoApproveSafeWrites?: boolean;
  onCreateBookmark?: (payload: {
    unitIndex: number;
    unitLabel: string;
    title: string;
    note?: string;
  }) => Promise<BookmarkItem | null>;
  onFlashcardsSaved?: () => void;
  onHighlightSaved?: () => void;
  onNavigate?: (unitIndex: number, snippet?: string) => void;
  onOpenNote?: (noteId: string) => void;
  onCourseStudioSaved?: (itemId?: string) => void;
}

type LocalActionKind = "create_flashcards" | "create_bookmark" | "create_highlight";
type LocalActionData = Extract<ChatActionCardPart["data"], { kind: LocalActionKind }>;
type CardStatus = "pending" | "saving" | "saved" | "dismissed" | "error";

function resolveInitialStatus(partStatus: ChatActionCardPart["status"]): CardStatus {
  if (partStatus === "saved") return "saved";
  if (partStatus === "dismissed") return "dismissed";
  return "pending";
}

function canAutoApproveLocalCard(
  data: ChatActionCardPart["data"],
  documentId: string | undefined,
  hasCreateBookmark: boolean
): boolean {
  if (isNoteAction(data) || isExtensionAction(data) || isWorkspaceProposalData(data)) {
    return false;
  }
  const targetDocId = data.documentId ?? documentId;
  return Boolean(targetDocId || (data.kind === "create_bookmark" && hasCreateBookmark));
}

function getActionLabel(
  data: LocalActionData,
  draftCardCount: number,
  draftBookmarkTitle: string,
  locale: "vi" | "en"
): string {
  if (data.kind === "create_flashcards") {
    return locale === "vi"
      ? `Đề xuất ${draftCardCount} Thẻ ghi nhớ`
      : `Proposed ${draftCardCount} Flashcards`;
  }
  if (data.kind === "create_bookmark") {
    const title = draftBookmarkTitle || data.title;
    return locale === "vi" ? `Đề xuất Bookmark: ${title}` : `Proposed Bookmark: ${title}`;
  }
  return locale === "vi"
    ? `Đề xuất Highlight (Trang ${data.unitIndex})`
    : `Proposed Highlight (Unit ${data.unitIndex})`;
}

function ActionKindIcon({ kind, className }: { kind: LocalActionKind; className: string }) {
  if (kind === "create_flashcards") return <Layers className={className} />;
  if (kind === "create_bookmark") return <Bookmark className={className} />;
  return <Highlighter className={className} />;
}

function BookmarkActionBody({
  editing, draftBookmarkTitle, setDraftBookmarkTitle, draftNote, setDraftNote, locale,
}: {
  editing: boolean;
  draftBookmarkTitle: string;
  setDraftBookmarkTitle: (value: string) => void;
  draftNote: string;
  setDraftNote: (value: string) => void;
  locale: "vi" | "en";
}) {
  if (!editing) {
    if (!draftNote) return null;
    return (
      <p className="text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
        {draftNote}
      </p>
    );
  }
  return (
    <div className="space-y-1.5">
      <input
        type="text"
        value={draftBookmarkTitle}
        onChange={(e) => setDraftBookmarkTitle(e.target.value)}
        className="w-full rounded-lg border px-2 py-1 text-xs font-medium outline-none"
        style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
      />
      <textarea
        rows={2}
        value={draftNote}
        onChange={(e) => setDraftNote(e.target.value)}
        placeholder={locale === "vi" ? "Ghi chú bookmark..." : "Bookmark note..."}
        className="w-full rounded-lg border px-2 py-1 text-xs outline-none"
        style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
      />
    </div>
  );
}

function HighlightActionBody({
  exactQuote, editing, draftNote, setDraftNote, locale,
}: {
  exactQuote: string;
  editing: boolean;
  draftNote: string;
  setDraftNote: (value: string) => void;
  locale: "vi" | "en";
}) {
  return (
    <div className="space-y-1.5 text-[11.5px]">
      <blockquote
        className="border-l-2 pl-2 italic"
        style={{ borderColor: "var(--accent)", color: "var(--text-primary)" }}
      >
        “{exactQuote}”
      </blockquote>
      {editing ? (
        <textarea
          rows={2}
          value={draftNote}
          onChange={(e) => setDraftNote(e.target.value)}
          placeholder={locale === "vi" ? "Ghi chú highlight..." : "Highlight note..."}
          className="w-full rounded-lg border px-2 py-1 text-xs outline-none"
          style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
        />
      ) : (
        draftNote && <p style={{ color: "var(--text-secondary)" }}>{draftNote}</p>
      )}
    </div>
  );
}

function ActionCardHeader({
  kind, label, status, streaming, locale, onToggleEdit, onDismiss, onApprove,
}: {
  kind: LocalActionKind;
  label: string;
  status: CardStatus;
  streaming?: boolean;
  locale: "vi" | "en";
  onToggleEdit: () => void;
  onDismiss: () => void;
  onApprove: () => void;
}) {
  const saveLabel =
    status === "saved"
      ? locale === "vi" ? "Đã lưu" : "Saved"
      : locale === "vi" ? "Lưu vào Studio" : "Save to Studio";

  return (
    <div className="flex items-center justify-between gap-2">
      <div
        className="flex items-center gap-1.5 font-semibold text-[11.5px] min-w-0"
        style={{ color: "var(--accent)" }}
      >
        <ActionKindIcon kind={kind} className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{label}</span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {status !== "saved" && !streaming && (
          <>
            <button
              type="button"
              onClick={onToggleEdit}
              disabled={status === "saving"}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-50"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
              title={locale === "vi" ? "Chỉnh sửa trước khi lưu" : "Edit before saving"}
            >
              <Pencil className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={onDismiss}
              disabled={status === "saving"}
              className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[11px] cursor-pointer opacity-70 hover:opacity-100 disabled:opacity-40"
              style={{ color: "var(--text-muted)" }}
              title={locale === "vi" ? "Bỏ qua đề xuất" : "Dismiss proposal"}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </>
        )}
        <button
          type="button"
          disabled={Boolean(streaming) || status === "saving" || status === "saved"}
          onClick={onApprove}
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-70"
          style={{
            backgroundColor: status === "saved" ? "var(--accent-soft)" : "var(--accent)",
            color: status === "saved" ? "var(--accent)" : "var(--accent-foreground)",
          }}
        >
          {status === "saving" ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : status === "saved" ? (
            <Check className="h-3 w-3" />
          ) : null}
          <span>{saveLabel}</span>
        </button>
      </div>
    </div>
  );
}

export const ChatActionCard = React.memo(function ChatActionCard({
  part,
  documentId,
  locale,
  messageId,
  streaming,
  autoApproveSafeWrites,
  onCreateBookmark,
  onFlashcardsSaved,
  onHighlightSaved,
  onNavigate,
  onOpenNote,
  onCourseStudioSaved,
}: ChatActionCardProps) {
  const [status, setStatus] = useState<CardStatus>(() => resolveInitialStatus(part.status));
  const [editing, setEditing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const autoApprovedRef = useRef(false);

  const [selectedCardIndices, setSelectedCardIndices] = useState<Set<number>>(() =>
    part.data.kind === "create_flashcards"
      ? new Set(part.data.cards.map((_, i) => i))
      : new Set()
  );
  const [draftCards, setDraftCards] = useState(() =>
    part.data.kind === "create_flashcards"
      ? part.data.cards.map((c) => ({ ...c }))
      : []
  );
  const [draftBookmarkTitle, setDraftBookmarkTitle] = useState(
    part.data.kind === "create_bookmark" ? part.data.title : ""
  );
  const [draftNote, setDraftNote] = useState(
    part.data.kind === "create_bookmark" || part.data.kind === "create_highlight"
      ? part.data.note ?? ""
      : ""
  );

  useEffect(() => {
    if (part.status === "saved" || part.status === "dismissed") {
      setStatus(part.status);
    }
  }, [part.status]);

  const { handleApprove } = useChatApproval({
    status, setStatus, setErrorText, part, draftCards, selectedCardIndices, documentId,
    locale, onFlashcardsSaved, onCreateBookmark, draftBookmarkTitle, draftNote,
    onHighlightSaved, onNavigate, messageId, setEditing,
  });

  const handleDismiss = async () => {
    if (status === "saving" || status === "saved" || status === "dismissed" || streaming) return;
    setStatus("saving");
    setErrorText(null);
    try {
      const res = await fetch("/api/chat/action-cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId, cardId: part.id, action: "dismiss" }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setEditing(false);
      setStatus("dismissed");
    } catch {
      setStatus("pending");
      setErrorText(
        locale === "vi" ? "Không thể bỏ qua đề xuất này." : "Failed to dismiss proposal."
      );
    }
  };

  useEffect(() => {
    if (!autoApproveSafeWrites || streaming || status !== "pending" || editing || autoApprovedRef.current) {
      return;
    }
    if (canAutoApproveLocalCard(part.data, documentId, Boolean(onCreateBookmark))) {
      autoApprovedRef.current = true;
      void handleApprove();
    }
  }, [autoApproveSafeWrites, documentId, editing, handleApprove, onCreateBookmark, part.data, status, streaming]);

  const data = part.data;
  if (isExtensionAction(data)) {
    return (
      <ExtensionProposalCard
        data={data}
        messageId={messageId}
        cardId={part.id}
        locale={locale}
        streaming={streaming}
        status={part.status}
      />
    );
  }
  if (isNoteAction(data)) {
    return (
      <NoteProposalCard
        data={data}
        part={part}
        locale={locale}
        messageId={messageId}
        streaming={streaming}
        autoApproveSafeWrites={autoApproveSafeWrites}
        onOpenNote={onOpenNote}
      />
    );
  }
  if (isWorkspaceProposalData(data)) {
    return (
      <WorkspaceActionCard
        data={data}
        part={part}
        locale={locale}
        messageId={messageId}
        streaming={streaming}
        autoApproveSafeWrites={autoApproveSafeWrites}
        onFlashcardsSaved={onFlashcardsSaved}
        onHighlightSaved={onHighlightSaved}
        onCourseStudioSaved={onCourseStudioSaved}
      />
    );
  }

  const label = getActionLabel(data, draftCards.length, draftBookmarkTitle, locale);

  if (status === "dismissed") {
    return (
      <div
        className="my-2 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px]"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-secondary)",
          color: "var(--text-muted)",
        }}
      >
        <ActionKindIcon kind={data.kind} className="h-3 w-3 opacity-70" />
        <span className="truncate">{label}</span>
        <span>·</span>
        <span>{locale === "vi" ? "Đã bỏ qua" : "Dismissed"}</span>
      </div>
    );
  }

  return (
    <div
      className="my-2.5 rounded-xl border p-2.5 text-xs space-y-2"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: status === "saved" ? "var(--accent)" : "var(--border-strong)",
      }}
    >
      <ActionCardHeader
        kind={data.kind}
        label={label}
        status={status}
        streaming={streaming}
        locale={locale}
        onToggleEdit={() => setEditing((v) => !v)}
        onDismiss={() => void handleDismiss()}
        onApprove={() => void handleApprove()}
      />

      <ActionDrafts
        {...{
          data, draftCards, selectedCardIndices, status, setSelectedCardIndices, editing,
          setDraftCards,
        }}
      />

      {data.kind === "create_bookmark" && (
        <BookmarkActionBody
          editing={editing}
          draftBookmarkTitle={draftBookmarkTitle}
          setDraftBookmarkTitle={setDraftBookmarkTitle}
          draftNote={draftNote}
          setDraftNote={setDraftNote}
          locale={locale}
        />
      )}

      {data.kind === "create_highlight" && (
        <HighlightActionBody
          exactQuote={data.exactQuote}
          editing={editing}
          draftNote={draftNote}
          setDraftNote={setDraftNote}
          locale={locale}
        />
      )}

      {errorText && (
        <p className="text-[11px]" style={{ color: "var(--danger)" }}>
          {errorText}
        </p>
      )}
    </div>
  );
});
