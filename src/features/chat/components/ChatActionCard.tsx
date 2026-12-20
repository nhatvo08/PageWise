"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  Highlighter,
  Layers,
  Loader2,
  Pencil,
  X,
} from "lucide-react";
import { NoteProposalCard } from "./NoteProposalCard";
import {
  isWorkspaceProposalData,
  WorkspaceActionCard,
} from "./WorkspaceActionCard";
import { isNoteAction } from "../note-actions";
import type { BookmarkItem } from "@/contracts";
import type { ChatActionCardPart } from "../types";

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
}: ChatActionCardProps) {
  const [status, setStatus] = useState<"pending" | "saving" | "saved" | "dismissed" | "error">(
    part.status === "saved"
      ? "saved"
      : part.status === "dismissed"
        ? "dismissed"
        : "pending"
  );
  const [editing, setEditing] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const autoApprovedRef = useRef(false);

  const [selectedCardIndices, setSelectedCardIndices] = useState<Set<number>>(
    () =>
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
    if (part.status === "saved") setStatus("saved");
    else if (part.status === "dismissed") setStatus("dismissed");
  }, [part.status]);

  const handleApprove = useCallback(async () => {
    if (status === "saving" || status === "saved" || status === "dismissed") return;
    setStatus("saving");
    setErrorText(null);
    try {
      const data = part.data;
      if (data.kind === "create_flashcards") {
        const chosen = draftCards.filter((_, i) => selectedCardIndices.has(i));
        if (chosen.length === 0) {
          setStatus("pending");
          return;
        }
        const targetDocumentId = data.documentId ?? documentId;
        if (!targetDocumentId) {
          throw new Error(
            locale === "vi"
              ? "Thẻ ghi nhớ cần một tài liệu đích. Hãy gắn tài liệu bằng @ rồi thử lại."
              : "Flashcards need a target document. Attach one with @ and try again."
          );
        }
        const res = await fetch("/api/flashcards", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "batch-create",
            documentId: targetDocumentId,
            deduplicate: true,
            cards: chosen.map((card) => ({
              front: card.front,
              back: card.back,
              unitIndex: card.unitIndex,
              cardType: card.cardType ?? "qa",
            })),
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        onFlashcardsSaved?.();
      } else if (data.kind === "create_bookmark") {
        const targetDocId = data.documentId ?? documentId;
        if (!onCreateBookmark && !targetDocId) {
          throw new Error(
            locale === "vi"
              ? "Bookmark cần một tài liệu đích."
              : "Bookmark requires a target document."
          );
        }
        const unitLabel =
          locale === "vi" ? `Trang/Mục ${data.unitIndex}` : `Unit ${data.unitIndex}`;
        const finalTitle = draftBookmarkTitle.trim() || data.title;
        if (onCreateBookmark) {
          const saved = await onCreateBookmark({
            unitIndex: data.unitIndex,
            unitLabel,
            title: finalTitle,
            note: draftNote,
          });
          if (!saved) {
            throw new Error(
              locale === "vi"
                ? "Không thể lưu bookmark."
                : "Could not save the bookmark."
            );
          }
        } else {
          const res = await fetch("/api/bookmarks", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              documentId: targetDocId,
              unitIndex: data.unitIndex,
              unitLabel,
              title: finalTitle,
              note: draftNote,
            }),
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
        }
      } else if (data.kind === "create_highlight") {
        const targetDocId = data.documentId ?? documentId;
        if (!targetDocId) {
          throw new Error(
            locale === "vi"
              ? "Highlight cần một tài liệu đích."
              : "Highlight requires a target document."
          );
        }
        const unitLabel =
          locale === "vi" ? `Trang/Mục ${data.unitIndex}` : `Unit ${data.unitIndex}`;
        const res = await fetch("/api/highlights", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentId: targetDocId,
            unitIndex: data.unitIndex,
            unitLabel,
            selectedText: data.exactQuote,
            color: data.color ?? "yellow",
            note: draftNote,
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        onHighlightSaved?.();
        onNavigate?.(data.unitIndex, data.exactQuote.slice(0, 80));
      }

      let receiptOk = false;
      try {
        const receipt = await fetch("/api/chat/action-cards", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messageId, cardId: part.id, action: "save" }),
        });
        receiptOk = receipt.ok;
      } catch {
        receiptOk = false;
      }
      if (!receiptOk) {
        throw new Error(
          locale === "vi"
            ? "Đã lưu dữ liệu nhưng chưa xác nhận được trạng thái thẻ. Hãy tải lại cuộc trò chuyện trước khi thử lại."
            : "The data was saved, but the card receipt could not be confirmed. Reload the conversation before retrying."
        );
      }
      setEditing(false);
      setStatus("saved");
    } catch (err) {
      setStatus("error");
      setErrorText(err instanceof Error ? err.message : "Action failed");
    }
  }, [
    documentId,
    draftBookmarkTitle,
    draftCards,
    draftNote,
    locale,
    messageId,
    onCreateBookmark,
    onFlashcardsSaved,
    onHighlightSaved,
    onNavigate,
    part.data,
    part.id,
    selectedCardIndices,
    status,
  ]);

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
    if (
      autoApproveSafeWrites &&
      !streaming &&
      status === "pending" &&
      !editing &&
      !autoApprovedRef.current &&
      !isNoteAction(part.data) &&
      !isWorkspaceProposalData(part.data)
    ) {
      const targetDocId =
        part.data.kind === "create_flashcards" ||
        part.data.kind === "create_bookmark" ||
        part.data.kind === "create_highlight"
          ? part.data.documentId ?? documentId
          : documentId;
      if (targetDocId || (part.data.kind === "create_bookmark" && onCreateBookmark)) {
        autoApprovedRef.current = true;
        void handleApprove();
      }
    }
  }, [
    autoApproveSafeWrites,
    documentId,
    editing,
    handleApprove,
    onCreateBookmark,
    part.data,
    status,
    streaming,
  ]);

  const data = part.data;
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
      />
    );
  }

  const label =
    data.kind === "create_flashcards"
      ? locale === "vi"
        ? `Đề xuất ${draftCards.length} Thẻ ghi nhớ`
        : `Proposed ${draftCards.length} Flashcards`
      : data.kind === "create_bookmark"
        ? locale === "vi"
          ? `Đề xuất Bookmark: ${draftBookmarkTitle || data.title}`
          : `Proposed Bookmark: ${draftBookmarkTitle || data.title}`
        : locale === "vi"
          ? `Đề xuất Highlight (Trang ${data.unitIndex})`
          : `Proposed Highlight (Unit ${data.unitIndex})`;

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
        {data.kind === "create_flashcards" && <Layers className="h-3 w-3 opacity-70" />}
        {data.kind === "create_bookmark" && <Bookmark className="h-3 w-3 opacity-70" />}
        {data.kind === "create_highlight" && <Highlighter className="h-3 w-3 opacity-70" />}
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
      <div className="flex items-center justify-between gap-2">
        <div
          className="flex items-center gap-1.5 font-semibold text-[11.5px] min-w-0"
          style={{ color: "var(--accent)" }}
        >
          {data.kind === "create_flashcards" && <Layers className="h-3.5 w-3.5 shrink-0" />}
          {data.kind === "create_bookmark" && <Bookmark className="h-3.5 w-3.5 shrink-0" />}
          {data.kind === "create_highlight" && <Highlighter className="h-3.5 w-3.5 shrink-0" />}
          <span className="truncate">{label}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {status !== "saved" && !streaming && (
            <>
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                disabled={status === "saving"}
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-50"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
                title={locale === "vi" ? "Chỉnh sửa trước khi lưu" : "Edit before saving"}
              >
                <Pencil className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => void handleDismiss()}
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
            onClick={() => void handleApprove()}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-70"
            style={{
              backgroundColor:
                status === "saved" ? "var(--accent-soft)" : "var(--accent)",
              color:
                status === "saved"
                  ? "var(--accent)"
                  : "var(--accent-foreground)",
            }}
          >
            {status === "saving" ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : status === "saved" ? (
              <Check className="h-3 w-3" />
            ) : null}
            <span>
              {status === "saved"
                ? locale === "vi"
                  ? "Đã lưu"
                  : "Saved"
                : locale === "vi"
                  ? "Lưu vào Studio"
                  : "Save to Studio"}
            </span>
          </button>
        </div>
      </div>

      {data.kind === "create_flashcards" && (
        <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
          {draftCards.map((c, idx) => (
            <div
              key={idx}
              className="flex items-start gap-2 rounded-lg border p-2"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <input
                type="checkbox"
                checked={selectedCardIndices.has(idx)}
                disabled={status === "saved"}
                onChange={(e) => {
                  setSelectedCardIndices((prev) => {
                    const next = new Set(prev);
                    if (e.target.checked) next.add(idx);
                    else next.delete(idx);
                    return next;
                  });
                }}
                className="mt-0.5 accent-[var(--accent)]"
              />
              <div className="min-w-0 flex-1 space-y-1 text-[11px]">
                {editing ? (
                  <>
                    <input
                      type="text"
                      value={c.front}
                      onChange={(e) =>
                        setDraftCards((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, front: e.target.value } : item
                          )
                        )
                      }
                      className="w-full rounded border px-1.5 py-0.5 font-semibold outline-none"
                      style={{
                        backgroundColor: "var(--bg-primary)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    />
                    <textarea
                      rows={2}
                      value={c.back}
                      onChange={(e) =>
                        setDraftCards((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, back: e.target.value } : item
                          )
                        )
                      }
                      className="w-full rounded border px-1.5 py-0.5 outline-none"
                      style={{
                        backgroundColor: "var(--bg-primary)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    />
                  </>
                ) : (
                  <>
                    <div className="font-semibold" style={{ color: "var(--text-primary)" }}>
                      Q: {c.front}
                    </div>
                    <div style={{ color: "var(--text-secondary)" }}>A: {c.back}</div>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {data.kind === "create_bookmark" &&
        (editing ? (
          <div className="space-y-1.5">
            <input
              type="text"
              value={draftBookmarkTitle}
              onChange={(e) => setDraftBookmarkTitle(e.target.value)}
              className="w-full rounded-lg border px-2 py-1 text-xs font-medium outline-none"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
              }}
            />
            <textarea
              rows={2}
              value={draftNote}
              onChange={(e) => setDraftNote(e.target.value)}
              placeholder={locale === "vi" ? "Ghi chú bookmark..." : "Bookmark note..."}
              className="w-full rounded-lg border px-2 py-1 text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </div>
        ) : (
          draftNote && (
            <p className="text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
              {draftNote}
            </p>
          )
        ))}

      {data.kind === "create_highlight" && (
        <div className="space-y-1.5 text-[11.5px]">
          <blockquote
            className="border-l-2 pl-2 italic"
            style={{
              borderColor: "var(--accent)",
              color: "var(--text-primary)",
            }}
          >
            “{data.exactQuote}”
          </blockquote>
          {editing ? (
            <textarea
              rows={2}
              value={draftNote}
              onChange={(e) => setDraftNote(e.target.value)}
              placeholder={locale === "vi" ? "Ghi chú highlight..." : "Highlight note..."}
              className="w-full rounded-lg border px-2 py-1 text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
              }}
            />
          ) : (
            draftNote && (
              <p style={{ color: "var(--text-secondary)" }}>{draftNote}</p>
            )
          )}
        </div>
      )}

      {errorText && (
        <p className="text-[11px]" style={{ color: "var(--danger)" }}>
          {errorText}
        </p>
      )}
    </div>
  );
});
