"use client";

import { useCallback, useDeferredValue, useRef } from "react";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import type { ResolvedEmbedNote } from "@/components/shared/RichMarkdown";
import type { NoteCanvasItem } from "@/contracts";
import { replaceMermaidBlockInMarkdown } from "@/features/mindmap";
import type { ObsidianViewMode } from "./ObsidianEditor";

interface EditorOverlaysProps {
  minHeight: string;
  hostRef: React.RefObject<HTMLDivElement | null>;
  showEditor: boolean;
  effectiveViewMode: ObsidianViewMode;
  readOnly: boolean;
  readingContainerRef: React.RefObject<HTMLDivElement | null>;
  value: string;
  onNavigateUnit: ((unitIndex: number) => void) | undefined;
  resolveNote: ((targetTitle: string) => ResolvedEmbedNote | null) | undefined;
  onOpenWikiLink: ((targetTitle: string, heading?: string) => void) | undefined;
  onOpenDocument: ((docId: string) => void) | undefined;
  onInsertAttachmentMarkdown?: ((markdown: string) => void) | undefined;
  onClickTag: ((tag: string) => void) | undefined;
  visitedNoteIds: string[] | undefined;
  documentId: string | null;
  noteTitle: string;
  onChange: (next: string) => void;
  onAskTutor: ((prompt: string, unitIndex: number, overrideScope?: 'unit' | 'book') => void) | undefined;
  onCreateFlashcardFromText: ((front: string, back: string, unitIndex: number) => void) | undefined;
  onOpenCanvas: ((canvas: NoteCanvasItem) => void) | undefined;
  placeholder: string | undefined;
}

export function EditorOverlays({
  minHeight, hostRef, showEditor, effectiveViewMode, readOnly, readingContainerRef, value,
  onNavigateUnit, resolveNote, onOpenWikiLink, onOpenDocument, onInsertAttachmentMarkdown, onClickTag, visitedNoteIds,
  documentId, noteTitle, onChange, onAskTutor, onCreateFlashcardFromText, onOpenCanvas,
  placeholder,
}: EditorOverlaysProps) {
  const deferredValue = useDeferredValue(value);
  const previewValue = effectiveViewMode === "split" ? deferredValue : value;
  const valueRef = useRef(value);
  valueRef.current = value;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const handleUpdateMermaidCode = useCallback((oldCode: string, nextCode: string) => {
    const cur = valueRef.current;
    const updated = replaceMermaidBlockInMarkdown(cur, oldCode, nextCode);
    if (updated !== cur) onChangeRef.current(updated);
  }, []);

  return (
    <div
      className="flex flex-1 min-h-0 overflow-hidden"
      style={minHeight && minHeight !== "100%" ? { minHeight } : undefined}
    >
      <div
        ref={hostRef}
        className={`min-h-0 flex-1 overflow-hidden ${
          showEditor ? "" : "hidden"
        } ${effectiveViewMode === "split" ? "border-r" : ""}`}
        style={{ borderColor: "var(--border-subtle)" }}
      />

      {(effectiveViewMode === "reading" ||
        effectiveViewMode === "split" ||
        readOnly) && (
        <div
          ref={readingContainerRef}
          className="min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-10"
          style={{ backgroundColor: "var(--bg-primary)" }}
        >
          <div className="mx-auto max-w-[780px]">
            {previewValue.trim() ? (
              <NoteMarkdown
                content={previewValue}
                onNavigate={onNavigateUnit}
                enableObsidian
                resolveNote={resolveNote}
                onOpenWikiLink={onOpenWikiLink}
                onOpenDocument={onOpenDocument}
                onInsertAttachmentMarkdown={onInsertAttachmentMarkdown}
                onClickTag={onClickTag}
                visitedNoteIds={visitedNoteIds}
                mermaidDocumentId={documentId}
                mermaidNoteTitle={noteTitle}
                onUpdateMermaidCode={readOnly ? undefined : handleUpdateMermaidCode}
                onAskTutor={onAskTutor}
                onCreateFlashcardFromText={onCreateFlashcardFromText}
                onOpenCanvas={onOpenCanvas}
              />
            ) : (
              <p
                className="text-xs italic"
                style={{ color: "var(--text-muted)" }}
              >
                {placeholder}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
