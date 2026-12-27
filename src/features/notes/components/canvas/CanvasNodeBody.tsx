"use client";

import { useEffect, useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type { JsonCanvasNode, NoteItem } from "@/contracts";
import { isStructuredTableShape } from "./canvas-shapes";
import {
  getFontFamilyCss,
  getReadableTextColorForFill,
} from "./canvas-style-presets";
import { resolvePlaceholders } from "./engine/placeholders";
import { CanvasDynamicTableBody } from "./CanvasDynamicTableBody";
import {
  NodeFileCardBody,
  NodeLinkCardBody,
  NodeRichTableBody,
  NodeTextEditorBody,
  NodeTextPreviewBody,
} from "./CanvasNodeBodyParts";

interface CanvasNodeBodyProps {
  node: JsonCanvasNode;
  linkedNote?: NoteItem | null;
  pageTitle?: string;
  canvasTitle?: string;
  isEditing: boolean;
  isLocked: boolean;
  strokeColor: string;
  onStopEdit: () => void;
  onUpdateNode: (patch: Partial<JsonCanvasNode>, recordHistory?: boolean) => void;
  onPushHistorySnapshot?: () => void;
  onSaveLinkedNote?: (noteId: string, content: string) => void;
  onOpenNote?: (note: NoteItem) => void;
  onOpenDocument?: (docId: string, unitIndex?: number) => void;
  onOpenNoteByTitle?: (title: string) => void;
}

export function CanvasNodeBody({
  node,
  linkedNote,
  pageTitle,
  canvasTitle,
  isEditing,
  isLocked,
  strokeColor,
  onStopEdit,
  onUpdateNode,
  onPushHistorySnapshot,
  onSaveLinkedNote,
  onOpenNote,
  onOpenDocument,
  onOpenNoteByTitle,
}: CanvasNodeBodyProps) {
  const { t, locale } = useApp();
  const [draft, setDraft] = useState(node.text || "");
  const [noteDraft, setNoteDraft] = useState(linkedNote?.content || "");
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const committedRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingLinkedSave = useRef<(() => void) | null>(null);

  const editInitRef = useRef({
    nodeText: node.text || "",
    linkedNoteContent: linkedNote?.content || "",
    onPushHistorySnapshot,
  });
  editInitRef.current = {
    nodeText: node.text || "",
    linkedNoteContent: linkedNote?.content || "",
    onPushHistorySnapshot,
  };

  useEffect(() => {
    if (isEditing) {
      committedRef.current = false;
      setDraft(editInitRef.current.nodeText);
      setNoteDraft(editInitRef.current.linkedNoteContent);
      editInitRef.current.onPushHistorySnapshot?.();
      setTimeout(() => {
        textareaRef.current?.focus();
      }, 15);
    }
  }, [isEditing, node.id]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      pendingLinkedSave.current?.();
      pendingLinkedSave.current = null;
    };
  }, []);

  const commitTextEdit = () => {
    if (committedRef.current) return;
    committedRef.current = true;
    if (!isLocked && draftRef.current !== (node.text || "")) {
      onUpdateNode({ text: draftRef.current }, false);
    }
    onStopEdit();
  };

  const handleLinkedNoteChange = (val: string) => {
    setNoteDraft(val);
    if (!linkedNote || !onSaveLinkedNote) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    pendingLinkedSave.current = () => onSaveLinkedNote(linkedNote.id, val);
    saveTimerRef.current = setTimeout(() => {
      pendingLinkedSave.current?.();
      pendingLinkedSave.current = null;
      saveTimerRef.current = null;
    }, 500);
  };

  const commitLinkedNoteEdit = () => {
    if (committedRef.current) return;
    committedRef.current = true;
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingLinkedSave.current?.();
    pendingLinkedSave.current = null;
    onStopEdit();
  };

  const wrapSelection = (before: string, after = before) => {
    const el = textareaRef.current;
    if (!el) return;
    const s = el.selectionStart;
    const e = el.selectionEnd;
    const val = draftRef.current;
    const next = val.slice(0, s) + before + val.slice(s, e) + after + val.slice(e);
    setDraft(next);
    draftRef.current = next;
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(s + before.length, e + before.length);
    }, 10);
  };

  const style = node.pwStyle ?? {};
  const textColor = getReadableTextColorForFill(style.fill, style.textColor);
  const fontFamily = getFontFamilyCss(style.fontFamily);
  const fontSize = style.fontSize ?? 13;
  const placeholderCtx = { pageTitle, canvasTitle };

  // 1. Image card
  if (node.pwAssetUrl) {
    return (
      <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-lg bg-black/5">
        <img
          src={node.pwAssetUrl}
          alt={node.label || node.file || "Canvas image"}
          draggable={false}
          className="h-full w-full object-contain select-none"
        />
      </div>
    );
  }

  // 2. Interactive Rich Table (`pwTableData`)
  if (node.type === "text" && !isEditing && node.pwTableData && node.pwTableData.rows.length > 0) {
    return (
      <NodeRichTableBody
        node={node}
        fontSize={fontSize}
        textColor={textColor}
        strokeColor={strokeColor}
        placeholderCtx={placeholderCtx}
      />
    );
  }

  // 2b. Structured UML Class / ERD Table shape
  if (node.type === "text" && isStructuredTableShape(node.pwShape)) {
    return (
      <CanvasDynamicTableBody
        node={node}
        title={resolvePlaceholders(node.text || node.label || "Entity", node, placeholderCtx)}
        rawTitle={node.text || node.label || ""}
        rows={(node.pwTableRows || []).map((r) => resolvePlaceholders(r, node, placeholderCtx))}
        rawRows={node.pwTableRows || []}
        textColor={textColor}
        strokeColor={strokeColor}
        fontSize={fontSize}
        isLocked={isLocked}
        isEditing={isEditing}
        onUpdateNode={onUpdateNode}
      />
    );
  }

  // 3. Text / Shape card
  if (node.type === "text") {
    if (isEditing && !isLocked) {
      return (
        <NodeTextEditorBody
          node={node}
          draft={draft}
          textareaRef={textareaRef}
          textColor={textColor}
          fontFamily={fontFamily}
          fontSize={fontSize}
          onDraftChange={(value) => {
            setDraft(value);
            draftRef.current = value;
          }}
          onWrapSelection={wrapSelection}
          onCommitEdit={commitTextEdit}
        />
      );
    }
    return (
      <NodeTextPreviewBody
        node={node}
        locale={locale}
        textColor={textColor}
        fontFamily={fontFamily}
        fontSize={fontSize}
        placeholderCtx={placeholderCtx}
        onOpenDocument={onOpenDocument}
        onOpenNoteByTitle={onOpenNoteByTitle}
      />
    );
  }

  // 4. Embedded Vault Note / Document card
  if (node.type === "file") {
    return (
      <NodeFileCardBody
        node={node}
        linkedNote={linkedNote}
        isEditing={isEditing}
        isLocked={isLocked}
        noteDraft={noteDraft}
        textareaRef={textareaRef}
        locale={locale}
        openFullNoteLabel={t("canvasOpenFullNote")}
        onLinkedNoteChange={handleLinkedNoteChange}
        onCommitLinkedNoteEdit={commitLinkedNoteEdit}
        onOpenNote={onOpenNote}
        onOpenDocument={onOpenDocument}
        onOpenNoteByTitle={onOpenNoteByTitle}
      />
    );
  }

  // 5. Link card
  return <NodeLinkCardBody node={node} />;
}
