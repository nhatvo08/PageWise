"use client";

import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { createNoteApi, runCrossDocAiApi } from "../api";
import type { NoteItem } from "@/contracts";
import { MAX_SELECTED_DOCS, MAX_SELECTED_NOTES } from "./synthesis-limits";
import { SynthesisStatus } from "./SynthesisStatus";
import { SynthesisSidebar } from "./SynthesisSidebar";
import { SynthesisResult } from "./SynthesisResult";

export interface DocSummary {
  id: string;
  title: string;
}

export interface NoteSummary {
  id: string;
  title: string;
  hasContent?: boolean;
}

interface CrossDocSynthesisPanelProps {
  docs: DocSummary[];
  notes?: NoteSummary[];
  selectedNoteIds: string[];
  selectedDocIds: string[];
  onToggleDoc: (docId: string) => void;
  onToggleNote?: (noteId: string) => void;
  onClearSelection: () => void;
  onNoteSaved?: (note: NoteItem) => void;
  onOpenWikiLink?: (targetTitle: string, heading?: string) => void;
  onOpenDocument?: (docId: string) => void;
  onClickTag?: (tag: string) => void;
  variant?: "default" | "sidebar";
}

export function CrossDocSynthesisPanel({
  docs,
  notes = [],
  selectedNoteIds,
  selectedDocIds,
  onToggleDoc,
  onToggleNote,
  onClearSelection,
  onNoteSaved,
  onOpenWikiLink,
  onOpenDocument,
  onClickTag,
  variant = "default",
}: CrossDocSynthesisPanelProps) {
  const { t, locale } = useApp();
  const [focusTopic, setFocusTopic] = useState("");
  const [sourceQuery, setSourceQuery] = useState("");
  const [loadingAction, setLoadingAction] = useState<
    "compare_synthesize" | "interleaved_flashcards" | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [markdownResult, setMarkdownResult] = useState<string | null>(null);
  const [resultModalOpen, setResultModalOpen] = useState(false);

  useEffect(() => {
    if (!resultModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setResultModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [resultModalOpen]);
  const [createdCardsCount, setCreatedCardsCount] = useState<number | null>(
    null
  );
  const [copied, setCopied] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [savedNoteMsg, setSavedNoteMsg] = useState(false);

  const isSidebar = variant === "sidebar";
  const totalSelected = selectedNoteIds.length + selectedDocIds.length;
  const docsAtCap = selectedDocIds.length >= MAX_SELECTED_DOCS;
  const notesAtCap = selectedNoteIds.length >= MAX_SELECTED_NOTES;
  const canRun = totalSelected >= 2 && !loadingAction;

  const filteredDocs = useMemo(() => {
    const q = sourceQuery.trim().toLowerCase();
    if (!q) return docs;
    return docs.filter((d) => d.title.toLowerCase().includes(q));
  }, [docs, sourceQuery]);

  const filteredNotes = useMemo(() => {
    const q = sourceQuery.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter((n) => (n.title || "Untitled").toLowerCase().includes(q));
  }, [notes, sourceQuery]);

  const runAction = async (
    action: "compare_synthesize" | "interleaved_flashcards"
  ) => {
    if (!canRun) return;
    setLoadingAction(action);
    setError(null);
    setSavedNoteMsg(false);
    if (action === "compare_synthesize") {
      setMarkdownResult(null);
    } else {
      setCreatedCardsCount(null);
    }

    try {
      const data = await runCrossDocAiApi({
        action,
        noteIds: selectedNoteIds.slice(0, MAX_SELECTED_NOTES),
        documentIds: selectedDocIds.slice(0, MAX_SELECTED_DOCS),
        focusTopic: focusTopic.trim(),
        count: 8,
        locale,
      });

      if (action === "compare_synthesize") {
        setMarkdownResult(data.markdown || "");
      } else {
        setCreatedCardsCount(data.flashcards?.length || 0);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cross-document AI failed");
    } finally {
      setLoadingAction(null);
    }
  };

  const handleSaveSynthesisToNote = async () => {
    if (!markdownResult || savingNote) return;
    const targetDocId = selectedDocIds[0] ?? null;

    setSavingNote(true);
    try {
      const title = focusTopic.trim()
        ? locale === "vi"
          ? `Tổng hợp liên tài liệu: ${focusTopic.trim()}`
          : `Cross-Doc Synthesis: ${focusTopic.trim()}`
        : locale === "vi"
          ? `Tổng hợp liên tài liệu (${totalSelected} nguồn)`
          : `Cross-Doc Synthesis (${totalSelected} sources)`;

      const { note } = await createNoteApi({
        documentId: targetDocId,
        title: title.slice(0, 160),
        content: markdownResult,
        category: "key_idea",
        tags: ["cross-doc", "synthesis"],
        unitIndex: null,
        unitLabel: "",
        sourceType: "summary",
      });
      setSavedNoteMsg(true);
      onNoteSaved?.(note);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save note");
    } finally {
      setSavingNote(false);
    }
  };

  const handleCopyMarkdown = () => {
    if (!markdownResult || !navigator.clipboard?.writeText) return;
    navigator.clipboard
      .writeText(markdownResult)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      })
      .catch(() => {});
  };

  const handleClearAll = () => {
    onClearSelection();
    setMarkdownResult(null);
    setResultModalOpen(false);
    setCreatedCardsCount(null);
    setSavedNoteMsg(false);
    setError(null);
  };

  const statusBanners = (
    <SynthesisStatus {...{
      error, setError, createdCardsCount, locale, markdownResult, isSidebar,
      setResultModalOpen, handleCopyMarkdown, copied, t, savingNote, savedNoteMsg,
      handleSaveSynthesisToNote, setMarkdownResult, onOpenWikiLink, onOpenDocument,
      onClickTag,
    }} />
  );

  if (isSidebar) {
    return (
      <SynthesisSidebar {...{
        t, totalSelected, handleClearAll, locale, selectedDocIds, selectedNoteIds, docs,
        notes, sourceQuery, setSourceQuery, statusBanners, markdownResult, error,
        createdCardsCount, filteredDocs, docsAtCap, onToggleDoc, onToggleNote, filteredNotes,
        notesAtCap, focusTopic, setFocusTopic, canRun, runAction, loadingAction,
        resultModalOpen, setResultModalOpen, handleCopyMarkdown, copied, savingNote,
        savedNoteMsg, handleSaveSynthesisToNote, onOpenWikiLink, onOpenDocument, onClickTag,
      }} />
    );
  }

  // Default standalone card variant (responsive, zero overflow)
  return (
    <SynthesisResult {...{
      t, selectedNoteIds, locale, selectedDocIds, totalSelected, handleClearAll, docs,
      docsAtCap, onToggleDoc, notes, onToggleNote, sourceQuery, setSourceQuery, filteredNotes,
      notesAtCap, focusTopic, setFocusTopic, canRun, runAction, loadingAction, statusBanners,
    }} />
  );
}
