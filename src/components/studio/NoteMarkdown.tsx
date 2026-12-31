"use client";

import React from "react";
import {
  RichMarkdown,
  type ResolvedEmbedNote,
} from "@/components/shared/RichMarkdown";
import type { NoteCanvasItem } from "@/contracts";
import { extractSectionByHeading } from "@/lib/notes/wikilink-parser";

export interface NoteMarkdownProps {
  content: string;
  onNavigate?: (unitIndex: number) => void;
  enableObsidian?: boolean;
  resolveNote?: (targetTitle: string) => ResolvedEmbedNote | null;
  onOpenWikiLink?: (targetTitle: string, heading?: string) => void;
  onOpenDocument?: (documentId: string) => void;
  onInsertAttachmentMarkdown?: (markdown: string) => void;
  onClickTag?: (tag: string) => void;
  visitedNoteIds?: string[];
  mermaidDocumentId?: string | null;
  mermaidNoteTitle?: string;
  onUpdateMermaidCode?: (oldCode: string, nextCode: string) => void;
  onAskTutor?: (
    prompt: string,
    unitIndex: number,
    overrideScope?: "unit" | "book"
  ) => void;
  onCreateFlashcardFromText?: (
    front: string,
    back: string,
    unitIndex: number
  ) => void;
  onOpenCanvas?: (canvas: NoteCanvasItem) => void;
  compact?: boolean;
  className?: string;
}

export const NoteMarkdown = React.memo(function NoteMarkdown({
  content,
  onNavigate,
  enableObsidian = true,
  resolveNote,
  onOpenWikiLink,
  onOpenDocument,
  onInsertAttachmentMarkdown,
  onClickTag,
  visitedNoteIds,
  mermaidDocumentId,
  mermaidNoteTitle,
  onUpdateMermaidCode,
  onAskTutor,
  onCreateFlashcardFromText,
  onOpenCanvas,
  compact = false,
  className = "",
}: NoteMarkdownProps) {
  return (
    <RichMarkdown
      content={content}
      enableUnitLinks
      onNavigateUnit={onNavigate}
      enableObsidian={enableObsidian}
      resolveNote={resolveNote}
      extractEmbedSection={extractSectionByHeading}
      onOpenWikiLink={onOpenWikiLink}
      onOpenDocument={onOpenDocument}
      onInsertAttachmentMarkdown={onInsertAttachmentMarkdown}
      onClickTag={onClickTag}
      visitedNoteIds={visitedNoteIds}
      mermaidDocumentId={mermaidDocumentId}
      mermaidNoteTitle={mermaidNoteTitle}
      onUpdateMermaidCode={onUpdateMermaidCode}
      onAskTutor={onAskTutor}
      onCreateFlashcardFromText={onCreateFlashcardFromText}
      onOpenCanvas={onOpenCanvas}
      enableRichBlocks
      className={`reader-prose ${
        compact ? "text-xs leading-relaxed" : "text-[13.5px] leading-relaxed"
      } ${className}`}
    />
  );
});
