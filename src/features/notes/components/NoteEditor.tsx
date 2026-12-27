"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/providers/AppProvider";
import type { UnitOption } from "@/lib/learning/units";
import type { NoteCategory, NoteItem } from "@/contracts";
import { useNoteAiActions } from "../hooks/useNoteAiActions";
import { NoteEditorMetaBar } from "./NoteEditorMetaBar";
import { LazyObsidianEditor as ObsidianEditor } from "./editor/LazyObsidianEditor";
import { useNoteState } from "./useNoteState";
import { useNotePersistence } from "./useNotePersistence";
import { useNoteActions } from "./useNoteActions";
import { NoteToolbar } from "./NoteToolbar";
import { NoteAiTools } from "./NoteAiTools";
import { NoteBacklinks } from "./NoteBacklinks";

export interface NoteEditorProps {
  documentId: string;
  initialNote: NoteItem | null;
  units?: UnitOption[];
  defaultUnitIndex?: number | null;
  currentUnit: number;
  currentUnitLabel: string;
  isActiveTab?: boolean;
  backLabel?: string;
  onBack: (skipRefresh?: boolean) => void;
  onSaved: (note: NoteItem, isNew: boolean) => void;
  onDelete?: (note: NoteItem) => void;
  onNavigate: (unitIndex: number) => void;
  onOpenInPlaceNote?: (note: NoteItem) => void;
  onCreateFlashcardFromNote?: (note: NoteItem) => void;
  onCreateFlashcardFromText?: (
    front: string,
    back: string,
    unitIndex: number
  ) => void;
  onFlashcardsGenerated?: (count: number) => void;
  onFeynmanCompleted?: () => void;
  onAskTutor?: (
    prompt: string,
    unitIndex: number,
    overrideScope?: "unit" | "book"
  ) => void;
}

function resolveInitialNoteScope(
  initialNote: NoteItem | null,
  defaultUnitIndex: number | null | undefined,
  currentUnit: number,
  units: UnitOption[],
  currentUnitLabel: string
): { unitIndex: number | null; unitLabel: string } {
  if (initialNote) {
    return {
      unitIndex: initialNote.unitIndex,
      unitLabel: initialNote.unitLabel,
    };
  }
  const unitIndex =
    defaultUnitIndex !== undefined ? defaultUnitIndex : currentUnit;
  const unitLabel =
    unitIndex !== null
      ? units.find((u) => u.unitIndex === unitIndex)?.displayLabel ||
        currentUnitLabel
      : "";
  return { unitIndex, unitLabel };
}

function NoteTitleInput({
  title,
  placeholder,
  onChange,
  onCommit,
}: {
  title: string;
  placeholder: string;
  onChange: (value: string) => void;
  onCommit: () => void;
}) {
  return (
    <div
      className="border-b px-3.5 py-2 shrink-0"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <input
        type="text"
        value={title}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onCommit();
            e.currentTarget.blur();
          }
        }}
        onBlur={onCommit}
        placeholder={placeholder}
        className="w-full bg-transparent text-base font-bold tracking-tight outline-none placeholder:opacity-45"
        style={{ color: "var(--text-primary)" }}
      />
    </div>
  );
}

export function NoteEditor({
  documentId,
  initialNote,
  units = [],
  defaultUnitIndex,
  currentUnit,
  currentUnitLabel,
  isActiveTab = true,
  backLabel,
  onBack,
  onSaved,
  onDelete,
  onNavigate,
  onOpenInPlaceNote,
  onCreateFlashcardFromNote,
  onCreateFlashcardFromText,
  onFlashcardsGenerated,
  onFeynmanCompleted,
  onAskTutor,
}: NoteEditorProps) {
  const { t, locale } = useApp();
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const templatesBtnRef = useRef<HTMLButtonElement | null>(null);
  const moreBtnRef = useRef<HTMLButtonElement | null>(null);

  const effectiveDocId = initialNote ? initialNote.documentId : documentId;
  const initialScope = resolveInitialNoteScope(
    initialNote,
    defaultUnitIndex,
    currentUnit,
    units,
    currentUnitLabel
  );

  const [noteId, setNoteId] = useState<string | null>(initialNote?.id ?? null);
  const [title, setTitle] = useState(initialNote?.title ?? "");
  const [content, setContent] = useState(initialNote?.content ?? "");
  const [folderId, setFolderId] = useState<string | null>(
    initialNote?.folderId ?? null
  );
  const [category, setCategory] = useState<NoteCategory>(
    initialNote?.category ?? "general"
  );
  const [tags, setTags] = useState<string[]>(initialNote?.tags ?? []);
  const [aliases, setAliases] = useState<string[]>(initialNote?.aliases ?? []);
  const [isPinned, setIsPinned] = useState<boolean>(
    initialNote?.isPinned ?? false
  );
  const [unitIndex, setUnitIndex] = useState<number | null>(
    initialScope.unitIndex
  );
  const [unitLabel, setUnitLabel] = useState<string>(initialScope.unitLabel);

  const [expanded, setExpanded] = useState(false);
  const [saveState, setSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [copied, setCopied] = useState(false);

  const [showTemplates, setShowTemplates] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [backlinksOpen, setBacklinksOpen] = useState(false);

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
    documentId: effectiveDocId,
    fallbackDocumentId: documentId,
    noteId,
    title,
    content,
    unitIndex,
    unitLabel,
    fallbackUnitIndex: currentUnit,
    fallbackUnitLabel: currentUnitLabel,
    gapTitleFallback:
      locale === "vi"
        ? `Mục ${unitIndex ?? currentUnit}`
        : `Section ${unitIndex ?? currentUnit}`,
    locale,
    onFlashcardsGenerated,
    onFeynmanCompleted,
  });

  const {
    deletedRef, latestStateRef, committedTitleRef, inFlightSaveRef, editVersionRef,
    savedVersionRef, setSavedCount, lastSaved, setVaultNotes, resolveVaultNote, vaultNotes,
    initialNoteRef, onSavedRef, obsidianEditorRef, vaultFolders, autocompleteSources,
    backlinks,
  } = useNoteState({
    initialNote, onSaved, setNoteId, setTitle, setContent, setFolderId, setCategory, setTags,
    setAliases, setIsPinned, setUnitIndex, setUnitLabel, noteId, tags, effectiveDocId,
    documentId, units, title, content, folderId, category, aliases, isPinned, unitIndex,
    unitLabel,
  });
  const { persistNote, handleOpenWikiLinkFromReader, handleOpenBacklink } = useNotePersistence({
    deletedRef, latestStateRef, committedTitleRef, inFlightSaveRef, editVersionRef,
    savedVersionRef, setSaveState, effectiveDocId, setNoteId, setTags, setSavedCount,
    lastSaved, onSaved, setVaultNotes, resolveVaultNote, router, onOpenInPlaceNote,
    vaultNotes, title, content, folderId, category, tags, aliases, isPinned, unitIndex,
    unitLabel, initialNoteRef, onSavedRef,
  });
  const {
    handleBack, availableTemplates, applyTemplate, markDirty, handleCopyMarkdown,
    handleManualFlashcard, handleOpenInVault, inlineTagSet, addTag, removeTag, hasAiBanner,
    handleSocraticDrillGaps,
  } = useNoteActions({
    isActiveTab, rootRef, persistNote, expanded, setExpanded, editVersionRef, setSaveState,
    savedVersionRef, latestStateRef, onBack, locale, content, setShowTemplates, setContent,
    title, setTitle, unitIndex, unitLabel, setCategory, tags, setTags, obsidianEditorRef,
    setCopied, onAskTutor, currentUnit, setShowMoreMenu, lastSaved, onCreateFlashcardFromNote,
    noteId, effectiveDocId, router, aiError, aiFlashcardMsg, aiResult, undoReplaceBackup,
  });
  const visitedNoteIds = useMemo(() => (noteId ? [noteId] : []), [noteId]);
  const handleOpenDocument = useCallback(
    (docId: string) => router.push(`/reader/${docId}`),
    [router]
  );
  const scopedUnits = effectiveDocId === documentId ? units : [];

  // Keep identical DOM tree depth on expand/collapse so ObsidianEditor never remounts
  return (
    <div
      ref={rootRef}
      className={
        expanded
          ? "fixed inset-0 z-50 flex items-center justify-center p-4"
          : "h-full"
      }
      style={expanded ? { backgroundColor: "rgba(0, 0, 0, 0.5)" } : undefined}
      onClick={(e) => {
        if (expanded && e.target === e.currentTarget) setExpanded(false);
      }}
    >
      <div
        className={`flex flex-col min-h-0 overflow-hidden ${
          expanded
            ? "h-[90vh] w-full max-w-4xl rounded-2xl border shadow-2xl"
            : "h-full"
        }`}
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <NoteToolbar {...{
          handleBack, backLabel, t, saveState, persistNote, locale, templatesBtnRef,
          setShowTemplates, setShowAiMenu, setShowMoreMenu, showTemplates, availableTemplates,
          applyTemplate, showAiMenu, aiLoading, effectiveDocId, content, handleRunAi,
          initialNote, noteId, title, folderId, category, tags, aliases, isPinned, unitIndex,
          unitLabel, moreBtnRef, showMoreMenu, markDirty, setIsPinned, handleCopyMarkdown,
          copied, onCreateFlashcardFromNote, handleManualFlashcard, handleOpenInVault,
          setExpanded, expanded, onDelete, editVersionRef, savedVersionRef, deletedRef, onBack,
        }} />

        <NoteTitleInput
          title={title}
          placeholder={t("noteTitlePlaceholder")}
          onChange={(next) => {
            markDirty();
            setTitle(next);
          }}
          onCommit={() => void persistNote()}
        />

        <NoteEditorMetaBar
          units={scopedUnits}
          currentUnit={currentUnit}
          currentUnitLabel={currentUnitLabel}
          unitIndex={unitIndex}
          unitLabel={unitLabel}
          folderId={folderId}
          folders={vaultFolders}
          category={category}
          tags={tags}
          inlineTagSet={inlineTagSet}
          aliases={aliases}
          onChangeUnit={(nextUnit, nextLabel) => {
            markDirty();
            setUnitIndex(nextUnit);
            setUnitLabel(nextLabel);
          }}
          onChangeFolderId={(nextFolderId) => {
            markDirty();
            setFolderId(nextFolderId);
          }}
          onChangeCategory={(nextCat) => {
            markDirty();
            setCategory(nextCat);
          }}
          onAddTag={addTag}
          onRemoveTag={removeTag}
          onChangeAliases={(nextAliases) => {
            markDirty();
            setAliases(nextAliases);
          }}
        />

        <NoteAiTools {...{
          hasAiBanner, aiError, aiFlashcardMsg, aiResult, content, creatingGapCards,
          undoReplaceBackup, markDirty, obsidianEditorRef, setContent, setUndoReplaceBackup,
          setAiError, setAiFlashcardMsg, setAiResult, locale, latestStateRef, t,
          handleCreateGapFlashcards, onAskTutor, handleSocraticDrillGaps, onNavigate,
          resolveVaultNote, handleOpenWikiLinkFromReader, router,
        }} />

        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <ObsidianEditor
            ref={obsidianEditorRef}
            value={content}
            onChange={(next) => {
              markDirty();
              setContent(next);
            }}
            placeholder={t("notePlaceholder")}
            initialMode="live"
            compact={!expanded}
            units={scopedUnits}
            currentUnit={currentUnit}
            currentUnitLabel={currentUnitLabel}
            documentId={effectiveDocId}
            noteTitle={title}
            autocompleteSources={autocompleteSources}
            resolveNote={resolveVaultNote}
            visitedNoteIds={visitedNoteIds}
            onOpenWikiLink={handleOpenWikiLinkFromReader}
            onOpenDocument={handleOpenDocument}
            onNavigateUnit={onNavigate}
            onAskTutor={onAskTutor}
            onCreateFlashcardFromText={onCreateFlashcardFromText}
            onSelectionAiAction={handleSelectionAiAction}
          />
        </div>

        <NoteBacklinks {...{ backlinks, setBacklinksOpen, t, backlinksOpen, handleOpenBacklink }} />
      </div>
    </div>
  );
}
