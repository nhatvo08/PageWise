"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { type NoteTemplate } from "@/lib/learning/note-templates";
import type { CustomNoteTemplateItem, NoteCanvasItem, NoteFolderItem, NoteItem } from "@/contracts";
import {
  createCustomNoteTemplateApi,
  fetchCustomNoteTemplatesApi,
} from "../../vault-extras-api";
import { VaultNoteHistoryModal } from "./VaultNoteHistoryModal";
import { useNotePreview } from "../../hooks/useNotePreview";
import { useNoteAiActions } from "../../hooks/useNoteAiActions";
import { extractInlineTags, removeInlineTagFromMarkdown } from "@/lib/notes/wikilink-parser";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import { LazyObsidianEditor as ObsidianEditor, type ObsidianEditorHandle } from "../editor/LazyObsidianEditor";
import { VaultNoteProperties } from "./VaultNoteProperties";
import { VaultNoteHeader } from "./VaultNoteHeader";
import { VaultNoteAi } from "./VaultNoteAi";
import {
  buildNoteAutocompleteSources,
  computeTemplateApplication,
  copyNoteToClipboard,
  useNoteDraftAutosave,
  useSaveShortcut,
} from "./VaultNotePaneHelpers";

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

function useVaultNoteTemplates(params: {
  locale: "vi" | "en";
  title: string;
  content: string;
  category: NoteItem["category"];
  tags: string[];
  unitIndex: number | null;
  unitLabel: string;
  editorRef?: React.RefObject<ObsidianEditorHandle | null>;
  markDirty: () => void;
  setTitle: (v: string) => void;
  setContent: (v: string) => void;
  setCategory: (v: NoteItem["category"]) => void;
}) {
  const {
    locale,
    title,
    content,
    category,
    tags,
    unitIndex,
    unitLabel,
    editorRef,
    markDirty,
    setTitle,
    setContent,
    setCategory,
  } = params;
  const [showTemplates, setShowTemplates] = useState(false);
  const [customTemplates, setCustomTemplates] = useState<CustomNoteTemplateItem[]>([]);

  useEffect(() => {
    if (!showTemplates) return;
    fetchCustomNoteTemplatesApi()
      .then((res) => setCustomTemplates(res.templates || []))
      .catch(() => {});
  }, [showTemplates]);

  const applyTemplate = (tpl: NoteTemplate) => {
    setShowTemplates(false);
    markDirty();
    const patch = computeTemplateApplication({
      tpl,
      locale,
      content,
      title,
      unitIndex,
      unitLabel,
    });
    if (patch.content !== undefined) setContent(patch.content);
    if (patch.title !== undefined) setTitle(patch.title);
    if (patch.category !== undefined) setCategory(patch.category);
  };

  const applyCustomTemplate = (ct: CustomNoteTemplateItem) => {
    setShowTemplates(false);
    markDirty();
    const nextContent = content.trim() ? `${content.trimEnd()}\n\n${ct.content}` : ct.content;
    if (editorRef?.current) editorRef.current.replaceContent(nextContent);
    else setContent(nextContent);
    if (!title.trim() || title === "Ghi chú mới" || title === "Untitled Note") {
      setTitle(ct.name);
    }
    setCategory(ct.category);
  };

  const handleSaveAsTemplate = async () => {
    setShowTemplates(false);
    const tplName = title.trim() || (locale === "vi" ? "Bản mẫu tùy chỉnh" : "Custom Template");
    try {
      const { template } = await createCustomNoteTemplateApi({
        name: tplName,
        description: locale === "vi" ? "Tạo từ ghi chú" : "Saved from note",
        category,
        content,
        tags,
      });
      setCustomTemplates((prev) => [template, ...prev]);
    } catch {
      // ignore error silently
    }
  };

  return {
    showTemplates,
    setShowTemplates,
    customTemplates,
    applyTemplate,
    applyCustomTemplate,
    handleSaveAsTemplate,
  };
}

function useVaultNoteTagHandler(params: {
  indexedContent: string;
  latestRef: React.MutableRefObject<{ content: string }>;
  editorRef?: React.RefObject<ObsidianEditorHandle | null>;
  markDirty: () => void;
  setContent: React.Dispatch<React.SetStateAction<string>>;
  setTags: React.Dispatch<React.SetStateAction<string[]>>;
}) {
  const { indexedContent, latestRef, editorRef, markDirty, setContent, setTags } = params;
  return useCallback(
    (targetTag: string, isInline: boolean) => {
      markDirty();
      setTags((prev) => prev.filter((tg) => tg.toLowerCase() !== targetTag.toLowerCase()));
      if (isInline || indexedContent !== latestRef.current.content) {
        const { content: cleaned, changed } = removeInlineTagFromMarkdown(
          latestRef.current.content,
          targetTag
        );
        if (changed) {
          if (editorRef?.current) editorRef.current.replaceContent(cleaned);
          else setContent(cleaned);
        }
      }
    },
    [editorRef, indexedContent, latestRef, markDirty, setContent, setTags]
  );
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
  const {
    title, setTitle, content, setContent, documentId, setDocumentId,
    unitIndex, setUnitIndex, unitLabel, setUnitLabel, docUnits,
    folderId, setFolderId, category, setCategory, tags, setTags,
    aliases, setAliases, properties, setProperties, isPinned, setIsPinned,
    snapshot, latestRef, persist, saveState, markDirty,
  } = useNoteDraftAutosave({
    note,
    folders,
    locale,
    readOnly,
    isDeleted,
    onNoteUpdated,
  });

  const [copied, setCopied] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const templatesTriggerRef = useRef<HTMLButtonElement | null>(null);
  const {
    showTemplates,
    setShowTemplates,
    customTemplates,
    applyTemplate,
    applyCustomTemplate,
    handleSaveAsTemplate,
  } = useVaultNoteTemplates({
    locale,
    title,
    content,
    category,
    tags,
    unitIndex,
    unitLabel,
    editorRef,
    markDirty,
    setTitle,
    setContent,
    setCategory,
  });
  const {
    showAiMenu, setShowAiMenu, aiLoading, aiError, setAiError, aiResult, setAiResult,
    aiFlashcardMsg, setAiFlashcardMsg, creatingGapCards, undoReplaceBackup,
    setUndoReplaceBackup, handleSelectionAiAction, handleRunAi, handleCreateGapFlashcards,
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

  // Only the focused editable pane owns Ctrl+S.
  useSaveShortcut(!readOnly && shortcutsEnabled, persist);

  const autocompleteSources = useMemo(
    () =>
      buildNoteAutocompleteSources({
        allNotes,
        folders,
        documents,
        allTags,
        docUnits,
      }),
    [allNotes, folders, documents, allTags, docUnits]
  );

  const indexedContent = useNotePreview(content);
  useEffect(() => {
    if (!readOnly) onLiveContentChange?.(note.id, indexedContent);
  }, [indexedContent, note.id, onLiveContentChange, readOnly]);

  const inlineTagSet = useMemo(
    () => new Set(extractInlineTags(indexedContent).map((tg) => tg.toLowerCase())),
    [indexedContent]
  );

  const handleRemoveTag = useVaultNoteTagHandler({
    indexedContent,
    latestRef,
    editorRef,
    markDirty,
    setContent,
    setTags,
  });

  const visitedIds = useMemo(() => [note.id], [note.id]);
  const handleNavigateUnit = useCallback(
    (u: number) => {
      if (documentId) onNavigateUnit?.(documentId, u);
    },
    [documentId, onNavigateUnit]
  );

  const handleCopy = () => {
    copyNoteToClipboard(title, content, () => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Note Header Bar */}
      <VaultNoteHeader {...{
        readOnly, title, markDirty, setTitle, persist, t, saveState, locale,
        templatesTriggerRef, setShowTemplates, setShowAiMenu, showTemplates, content,
        applyTemplate, customTemplates, onApplyCustomTemplate: applyCustomTemplate,
        onSaveAsTemplate: () => void handleSaveAsTemplate(),
        onOpenHistory: () => setHistoryOpen(true),
        showAiMenu, aiLoading, documentId, handleRunAi, setIsPinned, isPinned,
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
          noteId={note.id}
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
      <VaultNoteHistoryModal
        open={historyOpen}
        noteId={note.id}
        noteTitle={title}
        currentContent={content}
        locale={locale}
        onClose={() => setHistoryOpen(false)}
        onRestored={(restored) => {
          markDirty();
          setTitle(restored.title);
          if (editorRef?.current) {
            editorRef.current.replaceContent(restored.content);
          } else {
            setContent(restored.content);
          }
          onNoteUpdated({ ...note, ...snapshot(), title: restored.title, content: restored.content, updatedAt: Date.now() });
        }}
      />
    </div>
  );
}
