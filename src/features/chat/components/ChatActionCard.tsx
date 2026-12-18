"use client";

import React, { useState } from "react";
import {
  Bookmark,
  Check,
  Highlighter,
  Layers,
  Loader2,
} from "lucide-react";
import { NoteProposalCard } from "./NoteProposalCard";
import { isNoteAction } from "../note-actions";
import type { BookmarkItem } from "@/contracts";
import type { ChatActionCardPart } from "../types";

interface ChatActionCardProps {
  part: ChatActionCardPart;
  documentId?: string;
  locale: "vi" | "en";
  messageId: string;
  streaming?: boolean;
  onCreateBookmark?: (payload: {
    unitIndex: number;
    unitLabel: string;
    title: string;
    note?: string;
  }) => Promise<BookmarkItem | null>;
  onFlashcardsSaved?: () => void;
  onHighlightSaved?: () => void;
  onNavigate?: (unitIndex: number, snippet?: string) => void;
}

export const ChatActionCard = React.memo(function ChatActionCard({
  part,
  documentId,
  locale,
  messageId,
  streaming,
  onCreateBookmark,
  onFlashcardsSaved,
  onHighlightSaved,
  onNavigate,
}: ChatActionCardProps) {
  const [status, setStatus] = useState<"pending" | "saving" | "saved" | "error">(
    part.status === "saved" ? "saved" : "pending"
  );
  const [errorText, setErrorText] = useState<string | null>(null);
  const [selectedCardIndices, setSelectedCardIndices] = useState<Set<number>>(
    () =>
      part.data.kind === "create_flashcards"
        ? new Set(part.data.cards.map((_, i) => i))
        : new Set()
  );

  const handleApprove = async () => {
    if (status === "saving" || status === "saved") return;
    setStatus("saving");
    setErrorText(null);
    try {
      const data = part.data;
      if (data.kind === "create_flashcards") {
        const chosen = data.cards.filter((_, i) => selectedCardIndices.has(i));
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
        const unitLabel =
          locale === "vi" ? `Trang/Mục ${data.unitIndex}` : `Unit ${data.unitIndex}`;
        if (onCreateBookmark) {
          const saved = await onCreateBookmark({
            unitIndex: data.unitIndex,
            unitLabel,
            title: data.title,
            note: data.note,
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
              documentId,
              unitIndex: data.unitIndex,
              unitLabel,
              title: data.title,
              note: data.note ?? "",
            }),
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
        }
      } else if (data.kind === "create_highlight") {
        const unitLabel =
          locale === "vi" ? `Trang/Mục ${data.unitIndex}` : `Unit ${data.unitIndex}`;
        const res = await fetch("/api/highlights", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentId,
            unitIndex: data.unitIndex,
            unitLabel,
            selectedText: data.exactQuote,
            color: data.color ?? "yellow",
            note: data.note ?? "",
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        onHighlightSaved?.();
        onNavigate?.(data.unitIndex, data.exactQuote.slice(0, 80));
      }
      // Persist the approval receipt for non-note cards so reloads do not offer
      // the same action again and duplicate flashcards/bookmarks/highlights.
      let receiptOk = false;
      try {
        const receipt = await fetch("/api/chat/action-cards", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messageId, cardId: part.id }),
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
      setStatus("saved");
    } catch (err) {
      setStatus("error");
      setErrorText(err instanceof Error ? err.message : "Action failed");
    }
  };

  const data = part.data;
  if (isNoteAction(data)) {
    return <NoteProposalCard {...{ data, part, locale, messageId, streaming }} />;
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
          className="flex items-center gap-1.5 font-semibold text-[11.5px]"
          style={{ color: "var(--accent)" }}
        >
          {data.kind === "create_flashcards" && <Layers className="h-3.5 w-3.5" />}
          {data.kind === "create_bookmark" && <Bookmark className="h-3.5 w-3.5" />}
          {data.kind === "create_highlight" && <Highlighter className="h-3.5 w-3.5" />}
          <span>
            {data.kind === "create_flashcards"
                ? locale === "vi"
                  ? `Đề xuất ${data.cards.length} Thẻ ghi nhớ`
                  : `Proposed ${data.cards.length} Flashcards`
                : data.kind === "create_bookmark"
                  ? locale === "vi"
                    ? `Đề xuất Bookmark: ${data.title}`
                    : `Proposed Bookmark: ${data.title}`
                  : locale === "vi"
                    ? `Đề xuất Highlight (Trang ${data.unitIndex})`
                    : `Proposed Highlight (Unit ${data.unitIndex})`}
          </span>
        </div>

        <button
          type="button"
          disabled={Boolean(streaming) || status === "saving" || status === "saved"}
          onClick={() => void handleApprove()}
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-70 shrink-0"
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

      {data.kind === "create_flashcards" && (
        <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
          {data.cards.map((c, idx) => (
            <label
              key={idx}
              className="flex items-start gap-2 rounded-lg border p-2 cursor-pointer"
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
              <div className="min-w-0 flex-1 space-y-0.5 text-[11px]">
                <div className="font-semibold" style={{ color: "var(--text-primary)" }}>
                  Q: {c.front}
                </div>
                <div style={{ color: "var(--text-secondary)" }}>A: {c.back}</div>
              </div>
            </label>
          ))}
        </div>
      )}

      {data.kind === "create_bookmark" && data.note && (
        <p className="text-[11.5px]" style={{ color: "var(--text-secondary)" }}>
          {data.note}
        </p>
      )}

      {data.kind === "create_highlight" && (
        <div className="space-y-1 text-[11.5px]">
          <blockquote
            className="border-l-2 pl-2 italic"
            style={{
              borderColor: "var(--accent)",
              color: "var(--text-primary)",
            }}
          >
            “{data.exactQuote}”
          </blockquote>
          {data.note && (
            <p style={{ color: "var(--text-secondary)" }}>{data.note}</p>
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
