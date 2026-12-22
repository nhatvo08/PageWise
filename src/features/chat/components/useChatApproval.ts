"use client";

import React, { useCallback } from "react";
import type { BookmarkItem } from "@/contracts";
import type { ChatActionCardPart } from "../types";

interface UseChatApprovalArgs {
  status: 'saved' | 'pending' | 'saving' | 'dismissed' | 'error';
  setStatus: React.Dispatch<React.SetStateAction<'saved' | 'pending' | 'saving' | 'dismissed' | 'error'>>;
  setErrorText: React.Dispatch<React.SetStateAction<string | null>>;
  part: ChatActionCardPart;
  draftCards: { front: string; back: string; unitIndex: number; cardType?: 'qa' | 'cloze'; }[];
  selectedCardIndices: Set<number>;
  documentId: string | undefined;
  locale: 'vi' | 'en';
  onFlashcardsSaved: (() => void) | undefined;
  onCreateBookmark: ((payload: { unitIndex: number; unitLabel: string; title: string; note?: string; }) => Promise<BookmarkItem | null>) | undefined;
  draftBookmarkTitle: string;
  draftNote: string;
  onHighlightSaved: (() => void) | undefined;
  onNavigate: ((unitIndex: number, snippet?: string) => void) | undefined;
  messageId: string;
  setEditing: React.Dispatch<React.SetStateAction<boolean>>;
}

export function useChatApproval({
  status, setStatus, setErrorText, part, draftCards, selectedCardIndices, documentId, locale,
  onFlashcardsSaved, onCreateBookmark, draftBookmarkTitle, draftNote, onHighlightSaved,
  onNavigate, messageId, setEditing,
}: UseChatApprovalArgs) {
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
    documentId, draftBookmarkTitle, draftCards, draftNote, locale, messageId, onCreateBookmark,
    onFlashcardsSaved, onHighlightSaved, onNavigate, part.data, part.id, selectedCardIndices,
    setEditing, setErrorText, setStatus, status,
  ]);

  return { handleApprove };
}
