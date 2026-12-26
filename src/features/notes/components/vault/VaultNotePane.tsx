"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { type NoteTemplate } from "@/lib/learning/note-templates";
import type { NoteCanvasItem, NoteCategory, NoteFolderItem, NoteItem } from "@/contracts";
import { buildDocumentUnits, type UnitOption } from "@/lib/learning/units";
import type { DocumentDetail } from "@/components/viewer/types";
import { useVaultAutosave } from "../../hooks/useVaultAutosave";
import { updateNoteApi } from "../../api";
import { useNotePreview } from "../../hooks/useNotePreview";
import { useNoteAiActions } from "../../hooks/useNoteAiActions";
import { extractInlineTags, removeInlineTagFromMarkdown } from "../../wikilink-parser";
import { NOTE_LARGE_AUTOSAVE_BYTES } from "../../schemas";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import { LazyObsidianEditor as ObsidianEditor, type ObsidianEditorHandle } from "../editor/LazyObsidianEditor";
import type { ObsidianAutocompleteSources } from "../editor/cm-autocomplete";
import { VaultNoteProperties } from "./VaultNoteProperties";
import { VaultNoteHeader } from "./VaultNoteHeader";
import { VaultNoteAi } from "./VaultNoteAi";

interface VaultNotePaneProps {
  shortcutsEnabled?: boolean;
  note: NoteItem;
  allNotes: NoteItem[];
  folders: NoteFolderItem[];
  documents: VaultDocSummary[];
  allTags: string[];
  editorRef?: React.RefObject<ObsidianEditorHandle | null>;
  readOnly?: boolean;
  isDeleted?: boolean;
  canSplit?: boolean;
  onSplitRight?: () => void;
  onNoteUpdated: (note: NoteItem, updatedLinkedNotes?: NoteItem[], optimistic?: boolean) => void;
  onLiveContentChange?: (noteId: string, content: string) => void;
  onDeleteNote: (note: NoteItem) => void;
  resolveNote: (title: string) => NoteItem | null;
  onOpenWikiLink: (targetTitle: string, heading?: string) => void;
  onOpenDocument: (docId: string) => void;
  onClickTag: (tag: string) => void;
  onNavigateUnit?: (docId: string, unitIndex: number) => void;
  onOpenCanvas?: (canvas: NoteCanvasItem) => void;
}

export function VaultNotePane({
  shortcutsEnabled = true,
  note,
  allNotes,
  folders,
  documents,
  allTags,
  editorRef,
  readOnly = false,
  isDeleted = false,
  canSplit = false,
  onSplitRight,
  onNoteUpdated,
  onLiveContentChange,
  onDeleteNote,
  resolveNote,
  onOpenWikiLink,
  onOpenDocument,
  onClickTag,
  onNavigateUnit,
  onOpenCanvas,
}: VaultNotePaneProps) {
  const { t, locale } = useApp();
  const [title, setTitle] = useState(note.title);
  const [content, setContent] = useState(note.content);
  const [documentId, setDocumentId] = useState<string | null>(note.documentId);
  const [unitIndex, setUnitIndex] = useState<number | null>(note.unitIndex);
  const [unitLabel, setUnitLabel] = useState<string>(note.unitLabel);
  const [docUnits, setDocUnits] = useState<UnitOption[]>([]);
  const [folderId, setFolderId] = useState<string | null>(note.folderId);
  const [category, setCategory] = useState<NoteCategory>(note.category);
  const [tags, setTags] = useState<string[]>(note.tags);
  const [aliases, setAliases] = useState<string[]>(note.aliases);
  const [properties, setProperties] = useState<Record<string, string>>(
    note.properties
  );
  const [isPinned, setIsPinned] = useState(note.isPinned);

  const [copied, setCopied] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const templatesTriggerRef = useRef<HTMLButtonElement | null>(null);
  const {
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
    handleSelectionAiAction,
    handleRunAi,
    handleCreateGapFlashcards,
  } = useNoteAiActions({
    documentId,
    noteId: note.id,
    title,
    content,
    unitIndex,
    unitLabel,
    fallbackUnitIndex: note.unitIndex,
    fallbackUnitLabel: note.unitLabel,
    gapTitleFallback: "Vault",
    locale,
  });

  const snapshot = () => ({
    title, content, documentId, folderId, category, tags, aliases, properties, isPinned,
    unitIndex: documentId ? unitIndex : null,
    unitLabel: documentId && unitIndex !== null ? unitLabel : "",
  });
  const latestRef = useRef({ content });
  latestRef.current = { content };

  const { persist, saveState, triggerSave: markDirty, dirty } = useVaultAutosave({
    key: "note:" + note.id,
    delay: content.length > NOTE_LARGE_AUTOSAVE_BYTES ? 2000 : 800,
    disabled: () => readOnly || isDeleted,
    optimistic: () => onNoteUpdated({ ...note, ...snapshot(), title: title.trim(), updatedAt: Date.now() }, undefined, true),
    save: async (leaving) => {
      const { note: saved, updatedLinkedNotes } = await updateNoteApi(note.id, {
        ...snapshot(),
        updateIncomingLinks: true,
      }, leaving);
      onNoteUpdated(saved, updatedLinkedNotes);
    },
  });

  // Load linked document's units for UnitPicker & [[unit:...]] autocomplete parity
  useEffect(() => {
    if (!documentId) {
      setDocUnits([]);
      return;
    }
    let cancelled = false;
    fetch(`/api/documents/${encodeURIComponent(documentId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { document?: DocumentDetail } | null) => {
        if (cancelled || !data?.document) return;
        setDocUnits(buildDocumentUnits(data.document, locale));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [documentId, locale]);

  // Sync external updates ONLY when there are no unsaved local edits
  useEffect(() => {
    if (!dirty()) {
      setTitle(note.title);
      setContent(note.content);
      setDocumentId(note.documentId);
      setUnitIndex(note.unitIndex);
      setUnitLabel(note.unitLabel);
      setFolderId(note.folderId);
      setCategory(note.category);
      setTags(note.tags);
      setAliases(note.aliases);
      setProperties(note.properties);
      setIsPinned(note.isPinned);
    } else if (
      folderId !== null &&
      note.folderId !== folderId &&
      !folders.some((f) => f.id === folderId)
    ) {
      // Clear stale folderId if folder was deleted externally
      setFolderId(note.folderId);
    }
  }, [
    note.id,
    note.title,
    note.content,
    note.documentId,
    note.unitIndex,
    note.unitLabel,
    note.folderId,
    note.category,
    note.tags,
    note.aliases,
    note.properties,
    note.isPinned,
    folderId,
    folders,
    dirty,
  ]);

  // Only the focused editable pane owns Ctrl+S.
  useEffect(() => {
    if (readOnly || !shortcutsEnabled) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void persist();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [persist, readOnly, shortcutsEnabled]);

  const folderNameMap = useMemo(
    () => new Map(folders.map((f) => [f.id, f.name])),
    [folders]
  );

  const autocompleteSources = useMemo<ObsidianAutocompleteSources>(
    () => ({
      notes: allNotes.map((n) => ({
        id: n.id,
        title: n.title,
        aliases: n.aliases,
        content: n.content,
        folderName: n.folderId ? folderNameMap.get(n.folderId) : undefined,
      })),
      documents,
      tags: allTags,
      units: docUnits,
    }),
    [allNotes, folderNameMap, documents, allTags, docUnits]
  );

  const indexedContent = useNotePreview(content);
  useEffect(() => {
    if (!readOnly) onLiveContentChange?.(note.id, indexedContent);
  }, [indexedContent, note.id, onLiveContentChange, readOnly]);

  const inlineTagSet = useMemo(
    () => new Set(extractInlineTags(indexedContent).map((tg) => tg.toLowerCase())),
    [indexedContent]
  );

  const handleRemoveTag = useCallback(
    (targetTag: string, isInline: boolean) => {
      markDirty();
      setTags((prev) =>
        prev.filter((tg) => tg.toLowerCase() !== targetTag.toLowerCase())
      );
      if (isInline || indexedContent !== latestRef.current.content) {
        const { content: cleaned, changed } = removeInlineTagFromMarkdown(
          latestRef.current.content,
          targetTag
        );
        if (changed) {
          if (editorRef?.current) {
            editorRef.current.replaceContent(cleaned);
          } else {
            setContent(cleaned);
          }
        }
      }
    },
    [editorRef, indexedContent, markDirty]
  );

  const visitedIds = useMemo(() => [note.id], [note.id]);
  const handleNavigateUnit = useCallback(
    (u: number) => {
      if (documentId) onNavigateUnit?.(documentId, u);
    },
    [documentId, onNavigateUnit]
  );

  const applyTemplate = (tpl: NoteTemplate) => {
    setShowTemplates(false);
    markDirty();
    const tplContent = tpl.content[locale];
    const tplTitle = tpl.defaultTitle[locale];
    if (!content.trim()) {
      setContent(tplContent);
      if (
        (!title.trim() || title === "Ghi chú mới" || title === "Untitled Note") &&
        tplTitle
      ) {
        setTitle(
          unitIndex !== null
            ? `${tplTitle}${unitLabel || `${locale === "vi" ? "Mục" : "Section"} ${unitIndex}`}`
            : tplTitle.replace(/\s*—\s*$/, "")
        );
      }
      if (tpl.id !== "blank") setCategory(tpl.defaultCategory);
    } else if (tplContent.trim()) {
      const next = `${content.trimEnd()}\n\n${tplContent}`;
      setContent(next);
    }
  };

  const handleCopy = () => {
    if (!navigator.clipboard?.writeText) return;
    navigator.clipboard
      .writeText(`# ${title}\n\n${content}`)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      })
      .catch(() => {});
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Note Header Bar */}
      <VaultNoteHeader {...{
        readOnly, title, markDirty, setTitle, persist, t, saveState, locale,
        templatesTriggerRef, setShowTemplates, setShowAiMenu, showTemplates, content,
        applyTemplate, showAiMenu, aiLoading, documentId, handleRunAi, setIsPinned, isPinned,
        canSplit, onSplitRight, note, snapshot, documents, handleCopy, copied, onDeleteNote,
      }} />

      {/* Collapsible Obsidian Properties Bar */}
      {!readOnly && (
        <VaultNoteProperties
          documentId={documentId}
          folderId={folderId}
          category={category}
          tags={tags}
          inlineTags={inlineTagSet}
          aliases={aliases}
          properties={properties}
          unitIndex={unitIndex}
          unitLabel={unitLabel}
          units={docUnits}
          folders={folders}
          documents={documents}
          onChangeDocumentId={(v) => {
            markDirty();
            setDocumentId(v);
            setUnitIndex(null);
            setUnitLabel("");
          }}
          onChangeUnit={(nextUnit, nextLabel) => {
            markDirty();
            setUnitIndex(nextUnit);
            setUnitLabel(nextLabel);
          }}
          onChangeFolderId={(v) => {
            markDirty();
            setFolderId(v);
          }}
          onChangeCategory={(v) => {
            markDirty();
            setCategory(v);
          }}
          onChangeTags={(v) => {
            markDirty();
            setTags(v);
          }}
          onRemoveTag={handleRemoveTag}
          onChangeAliases={(v) => {
            markDirty();
            setAliases(v);
          }}
          onChangeProperties={(v) => {
            markDirty();
            setProperties(v);
          }}
        />
      )}

      {/* AI Result Banner if active */}
      <VaultNoteAi {...{
        aiError, aiFlashcardMsg, aiResult, undoReplaceBackup, content, creatingGapCards,
        markDirty, editorRef, setContent, setUndoReplaceBackup, setAiError, setAiFlashcardMsg,
        setAiResult, latestRef, t, documentId, handleCreateGapFlashcards, onNavigateUnit,
        resolveNote, onOpenWikiLink, onOpenDocument, onClickTag,
      }} />

      {/* CodeMirror 6 Obsidian Editor */}
      <div className="flex-1 min-h-0 overflow-hidden">
        <ObsidianEditor
          ref={editorRef}
          value={content}
          readOnly={readOnly}
          onChange={(next) => {
            markDirty();
            setContent(next);
          }}
          placeholder={t("notePlaceholder")}
          units={docUnits}
          documentId={documentId}
          noteTitle={title}
          autocompleteSources={autocompleteSources}
          resolveNote={resolveNote}
          visitedNoteIds={visitedIds}
          onOpenWikiLink={onOpenWikiLink}
          onOpenDocument={onOpenDocument}
          onNavigateUnit={handleNavigateUnit}
          onClickTag={onClickTag}
          onOpenCanvas={onOpenCanvas}
          onSelectionAiAction={
            readOnly
              ? undefined
              : handleSelectionAiAction
          }
        />
      </div>
    </div>
  );
}
