"use client";

import { useCallback, useState } from "react";
import type { Locale } from "@/lib/i18n/translations";
import { runNoteAiApi } from "../api";
import type {
  NoteAiAction,
  NoteAiResultState,
  SelectionNoteAiAction,
} from "../schemas";

export interface UseNoteAiActionsOptions {
  documentId: string | null;
  fallbackDocumentId?: string | null;
  noteId?: string | null;
  title: string;
  content: string;
  unitIndex: number | null;
  unitLabel: string;
  fallbackUnitIndex?: number | null;
  fallbackUnitLabel?: string;
  gapTitleFallback?: string;
  locale: Locale;
  onFlashcardsGenerated?: (count: number) => void;
  onFeynmanCompleted?: () => void;
}

export function useNoteAiActions({
  documentId,
  fallbackDocumentId,
  noteId,
  title,
  content,
  unitIndex,
  unitLabel,
  fallbackUnitIndex = null,
  fallbackUnitLabel = "",
  gapTitleFallback = "Vault",
  locale,
  onFlashcardsGenerated,
  onFeynmanCompleted,
}: UseNoteAiActionsOptions) {
  const [showAiMenu, setShowAiMenu] = useState(false);
  const [aiLoading, setAiLoading] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<NoteAiResultState | null>(null);
  const [aiFlashcardMsg, setAiFlashcardMsg] = useState<string | null>(null);
  const [creatingGapCards, setCreatingGapCards] = useState(false);
  const [undoReplaceBackup, setUndoReplaceBackup] = useState<string | null>(
    null
  );

  const resetAiState = useCallback(() => {
    setAiResult(null);
    setAiError(null);
    setAiFlashcardMsg(null);
    setUndoReplaceBackup(null);
  }, []);

  const handleSelectionAiAction = useCallback(
    async (action: SelectionNoteAiAction, selectedText: string, selectionStart: number) => {
      if (!selectedText.trim() || aiLoading) return;
      setAiLoading(action);
      setAiError(null);
      setAiFlashcardMsg(null);
      setAiResult(null);
      try {
        const data = await runNoteAiApi({
          action,
          documentId,
          noteId: noteId ?? undefined,
          title,
          content,
          selectedText,
          locale,
        });
        setAiResult({
          action,
          selectedText,
          selectionStart,
          sourceContent: content,
          markdown: data.markdown || "",
        });
      } catch (err) {
        setAiError(err instanceof Error ? err.message : "AI action failed");
      } finally {
        setAiLoading(null);
      }
    },
    [aiLoading, content, documentId, locale, noteId, title]
  );

  const handleRunAi = useCallback(
    async (action: NoteAiAction) => {
      if (aiLoading) return;
      setShowAiMenu(false);
      if (action !== "draft_from_unit" && !content.trim()) {
        setAiError(
          locale === "vi"
            ? "Hãy viết nội dung ghi chú trước khi dùng Trợ lý AI."
            : "Write some note content before running AI Assist."
        );
        return;
      }

      setAiLoading(action);
      setAiError(null);
      setAiFlashcardMsg(null);
      if (action !== "generate_flashcards") setAiResult(null);

      try {
        const effectiveUnitIndex =
          action === "draft_from_unit"
            ? (unitIndex ?? fallbackUnitIndex)
            : unitIndex;
        const effectiveUnitLabel =
          effectiveUnitIndex !== null
            ? unitLabel || fallbackUnitLabel
            : "";

        const data = await runNoteAiApi({
          action,
          documentId,
          noteId: noteId ?? undefined,
          title,
          content,
          unitIndex: effectiveUnitIndex,
          unitLabel: effectiveUnitLabel,
          count: 4,
          locale,
        });

        if (action === "generate_flashcards") {
          const count = data.flashcards?.length || 0;
          setAiFlashcardMsg(
            locale === "vi"
              ? `Đã tạo ${count} Flashcards từ ghi chú này!`
              : `Created ${count} flashcards from this note!`
          );
          onFlashcardsGenerated?.(count);
        } else {
          setAiResult({
            action,
            sourceContent: content,
            markdown: data.markdown || "",
            score: data.score ?? null,
            verdict: data.verdict || "",
          });
          if (action === "feynman_check") onFeynmanCompleted?.();
        }
      } catch (err) {
        setAiError(err instanceof Error ? err.message : "AI action failed");
      } finally {
        setAiLoading(null);
      }
    },
    [
      aiLoading,
      content,
      documentId,
      fallbackUnitIndex,
      fallbackUnitLabel,
      locale,
      noteId,
      onFeynmanCompleted,
      onFlashcardsGenerated,
      title,
      unitIndex,
      unitLabel,
    ]
  );

  const handleCreateGapFlashcards = useCallback(
    async (feedbackMarkdown: string) => {
      if (creatingGapCards) return;
      setCreatingGapCards(true);
      setAiError(null);
      try {
        const targetUnit = unitIndex ?? fallbackUnitIndex;
        const data = await runNoteAiApi({
          action: "generate_flashcards",
          documentId: documentId ?? fallbackDocumentId ?? null,
          noteId: noteId ?? undefined,
          title:
            locale === "vi"
              ? `Lỗ hổng Feynman — ${title || unitLabel || gapTitleFallback}`
              : `Feynman Gaps — ${title || unitLabel || gapTitleFallback}`,
          content: feedbackMarkdown,
          unitIndex: targetUnit,
          unitLabel: unitLabel || fallbackUnitLabel,
          count: 4,
          locale,
        });
        const count = data.flashcards?.length || 0;
        setAiFlashcardMsg(
          locale === "vi"
            ? `Đã tạo ${count} Flashcards từ lỗ hổng Feynman!`
            : `Created ${count} flashcards from Feynman gaps!`
        );
        onFlashcardsGenerated?.(count);
      } catch (err) {
        setAiError(
          err instanceof Error ? err.message : "Failed to create cards"
        );
      } finally {
        setCreatingGapCards(false);
      }
    },
    [
      creatingGapCards,
      documentId,
      fallbackDocumentId,
      fallbackUnitIndex,
      fallbackUnitLabel,
      gapTitleFallback,
      locale,
      noteId,
      onFlashcardsGenerated,
      title,
      unitIndex,
      unitLabel,
    ]
  );

  return {
    showAiMenu,
    setShowAiMenu,
    aiLoading,
    aiError,
    setAiError,
    aiResult,
    setAiResult,
    aiFlashcardMsg,
    setAiFlashcardMsg,
    creatingGapCards,
    undoReplaceBackup,
    setUndoReplaceBackup,
    resetAiState,
    handleSelectionAiAction,
    handleRunAi,
    handleCreateGapFlashcards,
  };
}
