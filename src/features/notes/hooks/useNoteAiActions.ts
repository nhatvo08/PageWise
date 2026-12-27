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

async function executeSelectionAiRequest(params: {
  action: SelectionNoteAiAction;
  documentId: string | null;
  noteId?: string | null;
  title: string;
  content: string;
  selectedText: string;
  selectionStart: number;
  locale: Locale;
}): Promise<NoteAiResultState> {
  const data = await runNoteAiApi({
    action: params.action,
    documentId: params.documentId,
    noteId: params.noteId ?? undefined,
    title: params.title,
    content: params.content,
    selectedText: params.selectedText,
    locale: params.locale,
  });
  return {
    action: params.action,
    selectedText: params.selectedText,
    selectionStart: params.selectionStart,
    sourceContent: params.content,
    markdown: data.markdown || "",
  };
}

async function executeFullNoteAiRequest(params: {
  action: NoteAiAction;
  documentId: string | null;
  noteId?: string | null;
  title: string;
  content: string;
  unitIndex: number | null;
  unitLabel: string;
  fallbackUnitIndex: number | null;
  fallbackUnitLabel: string;
  locale: Locale;
}): Promise<
  | { kind: "flashcards"; count: number; message: string }
  | { kind: "result"; result: NoteAiResultState }
> {
  const effectiveUnitIndex =
    params.action === "draft_from_unit"
      ? (params.unitIndex ?? params.fallbackUnitIndex)
      : params.unitIndex;
  const effectiveUnitLabel =
    effectiveUnitIndex !== null
      ? params.unitLabel || params.fallbackUnitLabel
      : "";

  const data = await runNoteAiApi({
    action: params.action,
    documentId: params.documentId,
    noteId: params.noteId ?? undefined,
    title: params.title,
    content: params.content,
    unitIndex: effectiveUnitIndex,
    unitLabel: effectiveUnitLabel,
    count: 4,
    locale: params.locale,
  });

  if (params.action === "generate_flashcards") {
    const count = data.flashcards?.length || 0;
    const message =
      params.locale === "vi"
        ? `Đã tạo ${count} Flashcards từ ghi chú này!`
        : `Created ${count} flashcards from this note!`;
    return { kind: "flashcards", count, message };
  }

  return {
    kind: "result",
    result: {
      action: params.action,
      sourceContent: params.content,
      markdown: data.markdown || "",
      score: data.score ?? null,
      verdict: data.verdict || "",
    },
  };
}

async function executeGapFlashcardsRequest(params: {
  documentId: string | null;
  fallbackDocumentId?: string | null;
  noteId?: string | null;
  title: string;
  unitIndex: number | null;
  unitLabel: string;
  fallbackUnitIndex: number | null;
  fallbackUnitLabel: string;
  gapTitleFallback: string;
  feedbackMarkdown: string;
  locale: Locale;
}): Promise<{ count: number; message: string }> {
  const targetUnit = params.unitIndex ?? params.fallbackUnitIndex;
  const data = await runNoteAiApi({
    action: "generate_flashcards",
    documentId: params.documentId ?? params.fallbackDocumentId ?? null,
    noteId: params.noteId ?? undefined,
    title:
      params.locale === "vi"
        ? `Lỗ hổng Feynman — ${params.title || params.unitLabel || params.gapTitleFallback}`
        : `Feynman Gaps — ${params.title || params.unitLabel || params.gapTitleFallback}`,
    content: params.feedbackMarkdown,
    unitIndex: targetUnit,
    unitLabel: params.unitLabel || params.fallbackUnitLabel,
    count: 4,
    locale: params.locale,
  });
  const count = data.flashcards?.length || 0;
  const message =
    params.locale === "vi"
      ? `Đã tạo ${count} Flashcards từ lỗ hổng Feynman!`
      : `Created ${count} flashcards from Feynman gaps!`;
  return { count, message };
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
  const [undoReplaceBackup, setUndoReplaceBackup] = useState<string | null>(null);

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
        const result = await executeSelectionAiRequest({
          action, documentId, noteId, title, content, selectedText, selectionStart, locale,
        });
        setAiResult(result);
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
        const outcome = await executeFullNoteAiRequest({
          action, documentId, noteId, title, content, unitIndex, unitLabel,
          fallbackUnitIndex, fallbackUnitLabel, locale,
        });
        if (outcome.kind === "flashcards") {
          setAiFlashcardMsg(outcome.message);
          onFlashcardsGenerated?.(outcome.count);
        } else {
          setAiResult(outcome.result);
          if (action === "feynman_check") onFeynmanCompleted?.();
        }
      } catch (err) {
        setAiError(err instanceof Error ? err.message : "AI action failed");
      } finally {
        setAiLoading(null);
      }
    },
    [
      aiLoading, content, documentId, fallbackUnitIndex, fallbackUnitLabel,
      locale, noteId, onFeynmanCompleted, onFlashcardsGenerated, title, unitIndex, unitLabel,
    ]
  );

  const handleCreateGapFlashcards = useCallback(
    async (feedbackMarkdown: string) => {
      if (creatingGapCards) return;
      setCreatingGapCards(true);
      setAiError(null);
      try {
        const { count, message } = await executeGapFlashcardsRequest({
          documentId, fallbackDocumentId, noteId, title, unitIndex, unitLabel,
          fallbackUnitIndex, fallbackUnitLabel, gapTitleFallback, feedbackMarkdown, locale,
        });
        setAiFlashcardMsg(message);
        onFlashcardsGenerated?.(count);
      } catch (err) {
        setAiError(err instanceof Error ? err.message : "Failed to create cards");
      } finally {
        setCreatingGapCards(false);
      }
    },
    [
      creatingGapCards, documentId, fallbackDocumentId, fallbackUnitIndex, fallbackUnitLabel,
      gapTitleFallback, locale, noteId, onFlashcardsGenerated, title, unitIndex, unitLabel,
    ]
  );

  return {
    showAiMenu, setShowAiMenu, aiLoading, aiError, setAiError, aiResult, setAiResult,
    aiFlashcardMsg, setAiFlashcardMsg, creatingGapCards, undoReplaceBackup,
    setUndoReplaceBackup, resetAiState, handleSelectionAiAction, handleRunAi,
    handleCreateGapFlashcards,
  };
}
