"use client";

import { useCallback, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import {
  buildClozeFromText,
  extractTermAndDefinition,
} from "@/lib/learning/highlight-to-card";
import type {
  HighlightItem,
  NoteItem,
  NoteSourceType,
  StudioTab,
  TextSelectionInfo,
} from "@/contracts";

export interface InstantCaptureToast {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface UseInstantCaptureArgs {
  documentId: string;
  notes: NoteItem[];
  handleSaveToNote: (payload: {
    title: string;
    content: string;
    unitIndex: number | null;
    sourceType: NoteSourceType;
    tags?: string[];
    properties?: Record<string, string>;
  }) => Promise<NoteItem | null>;
  handleAppendToNote: (payload: {
    noteId: string;
    content: string;
    tags?: string[];
    properties?: Record<string, string>;
  }) => Promise<NoteItem | null>;
  handleOpenNoteById: (noteId: string) => void;
  setActiveTab: (tab: StudioTab) => void;
  bumpFlashcardsRefresh: () => void;
  refreshWeakSpotCount: () => Promise<void>;
}

async function postClozeFlashcard(args: {
  documentId: string;
  locale: "vi" | "en";
  text: string;
  unitIndex: number;
  unitLabel: string;
  note?: string;
  highlightId?: string;
}): Promise<boolean> {
  const draft = buildClozeFromText(args.text, args.note, args.locale);
  const res = await fetch("/api/flashcards", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      documentId: args.documentId,
      front: draft.front,
      back: draft.back,
      cardType: draft.cardType,
      unitIndex: args.unitIndex,
      unitLabel: args.unitLabel,
      highlightId: args.highlightId ?? null,
    }),
  });
  return res.ok;
}

async function postConceptCapture(args: {
  documentId: string;
  text: string;
  unitIndex: number;
  note?: string;
}): Promise<string | null> {
  const { term, definition } = extractTermAndDefinition(args.text, args.note);
  const res = await fetch("/api/concepts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      documentId: args.documentId,
      title: term,
      shortDefinition: definition.slice(0, 600),
      unitIndex: args.unitIndex,
      sourceQuote: args.text.slice(0, 500),
      extractionSource: "highlight",
    }),
  });
  return res.ok ? term : null;
}

export function useInstantCapture({
  documentId,
  notes,
  handleSaveToNote,
  handleAppendToNote,
  handleOpenNoteById,
  setActiveTab,
  bumpFlashcardsRefresh,
  refreshWeakSpotCount,
}: UseInstantCaptureArgs) {
  const { locale, t } = useApp();
  const [toast, setToast] = useState<InstantCaptureToast | null>(null);

  const showToast = useCallback(
    (message: string, actionLabel?: string, onAction?: () => void) => {
      const id = Date.now();
      setToast({ id, message, actionLabel, onAction });
      window.setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 4200);
    },
    []
  );

  const createClozeCard = useCallback(
    async (
      text: string,
      unitIndex: number,
      unitLabel: string,
      note?: string,
      highlightId?: string
    ) => {
      const ok = await postClozeFlashcard({
        documentId,
        locale,
        text,
        unitIndex,
        unitLabel,
        note,
        highlightId,
      });
      if (!ok) return;
      bumpFlashcardsRefresh();
      showToast(t("captureToastCardCreated"), t("captureToastOpenCards"), () => {
        setActiveTab("flashcards");
      });
    },
    [documentId, locale, bumpFlashcardsRefresh, showToast, t, setActiveTab]
  );

  const createConceptFromText = useCallback(
    async (text: string, unitIndex: number, note?: string) => {
      const term = await postConceptCapture({ documentId, text, unitIndex, note });
      if (!term) return;
      void refreshWeakSpotCount();
      showToast(
        `${t("captureToastConceptSaved")}: ${term}`,
        t("captureToastOpenCoach"),
        () => setActiveTab("coach")
      );
    },
    [documentId, refreshWeakSpotCount, showToast, t, setActiveTab]
  );

  const handleInstantClozeSelection = useCallback(
    (selection: TextSelectionInfo) => {
      void createClozeCard(selection.text, selection.unitIndex, selection.unitLabel);
    },
    [createClozeCard]
  );

  const handleInstantClozeHighlight = useCallback(
    (hl: HighlightItem) => {
      void createClozeCard(
        hl.selectedText,
        hl.unitIndex,
        hl.unitLabel,
        hl.note,
        hl.id
      );
    },
    [createClozeCard]
  );

  const handleInstantConceptSelection = useCallback(
    (selection: TextSelectionInfo) => {
      void createConceptFromText(selection.text, selection.unitIndex);
    },
    [createConceptFromText]
  );

  const handleInstantConceptHighlight = useCallback(
    (hl: HighlightItem) => {
      void createConceptFromText(hl.selectedText, hl.unitIndex, hl.note);
    },
    [createConceptFromText]
  );

  const handleInstantInsertNoteSelection = useCallback(
    async (selection: TextSelectionInfo) => {
      const quoteBlock = `> ${selection.text.replace(/\r?\n/g, "\n> ")}\n\n— *[${selection.unitLabel}]*`;
      const existing =
        notes.find((n) => n.unitIndex === selection.unitIndex) ?? notes[0];

      let saved: NoteItem | null = null;
      if (existing) {
        const nextContent = existing.content.trim()
          ? `${existing.content.trim()}\n\n${quoteBlock}`
          : quoteBlock;
        saved = await handleAppendToNote({
          noteId: existing.id,
          content: nextContent,
        });
      } else {
        saved = await handleSaveToNote({
          title:
            locale === "vi"
              ? `Ghi chú ${selection.unitLabel}`
              : `Notes — ${selection.unitLabel}`,
          content: quoteBlock,
          unitIndex: selection.unitIndex,
          sourceType: "manual",
        });
      }

      if (saved) {
        const savedId = saved.id;
        showToast(t("captureToastNoteInserted"), t("captureToastOpenNote"), () => {
          handleOpenNoteById(savedId);
        });
      }
    },
    [notes, handleAppendToNote, handleSaveToNote, locale, showToast, t, handleOpenNoteById]
  );

  return {
    toast,
    dismissToast: () => setToast(null),
    handleInstantClozeSelection,
    handleInstantClozeHighlight,
    handleInstantConceptSelection,
    handleInstantConceptHighlight,
    handleInstantInsertNoteSelection,
  };
}
