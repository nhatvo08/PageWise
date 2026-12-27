"use client";

import { useCallback, useEffect, useMemo, useRef, useState, forwardRef } from "react";
import { Compartment } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { useApp } from "@/components/providers/AppProvider";
import type { ResolvedEmbedNote } from "@/components/shared/RichMarkdown";
import type { NoteCanvasItem } from "@/contracts";
import type { UnitOption } from "@/lib/learning/units";
import { NOTE_LARGE_EDITOR_BYTES, utf8ByteLength } from "../../schemas";
import { createObsidianLivePreviewExtension, type LivePreviewCallbacks } from "./cm-live-preview";
import { type ObsidianAutocompleteSources } from "./cm-autocomplete";
import { type SelectionAiAction } from "./cm-bubble-menu";
import { ObsidianEditorToolbar } from "./ObsidianEditorToolbar";
import {
  countWordsFast,
  EditorStatusBar,
  LargeNoteNoticeBar,
  uploadAndInsertEditorImages,
} from "./ObsidianEditorParts";
import { useEditorSetup } from "./useEditorSetup";
import { useEditorCommands } from "./useEditorCommands";
import { EditorOverlays } from "./EditorOverlays";

export type ObsidianViewMode = "live" | "source" | "split" | "reading";

export interface ObsidianEditorHandle {
  insertAtCursor: (before: string, after?: string, placeholder?: string) => void;
  replaceContent: (next: string) => void;
  scrollToLine: (lineNumber: number, headingSlug?: string) => void;
  focus: () => void;
}

export interface ObsidianEditorProps {
  editorRef?: React.Ref<ObsidianEditorHandle>;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  initialMode?: ObsidianViewMode;
  compact?: boolean;
  readOnly?: boolean;
  minHeight?: string;
  units?: UnitOption[];
  currentUnit?: number;
  currentUnitLabel?: string;
  documentId?: string | null;
  noteTitle?: string;
  autocompleteSources: ObsidianAutocompleteSources;
  resolveNote?: (targetTitle: string) => ResolvedEmbedNote | null;
  visitedNoteIds?: string[];
  onOpenWikiLink?: (targetTitle: string, heading?: string) => void;
  onOpenDocument?: (docId: string) => void;
  onNavigateUnit?: (unitIndex: number) => void;
  onClickTag?: (tag: string) => void;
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
  /** Called from the floating selection toolbar when the host wires AI selection actions. */
  onSelectionAiAction?: (
    action: SelectionAiAction,
    selectedText: string,
    start: number
  ) => void;
}

export const ObsidianEditor = forwardRef<
  ObsidianEditorHandle,
  ObsidianEditorProps
>(function ObsidianEditor(
  {
    editorRef,
    value,
    onChange,
    placeholder,
    initialMode = "live",
    compact = false,
    readOnly = false,
    minHeight = "260px",
    currentUnit,
    currentUnitLabel,
    documentId = null,
    noteTitle = "",
    autocompleteSources,
    resolveNote,
    visitedNoteIds,
    onOpenWikiLink,
    onOpenDocument,
    onNavigateUnit,
    onClickTag,
    onAskTutor,
    onCreateFlashcardFromText,
    onOpenCanvas,
    onSelectionAiAction,
  },
  ref
) {
  const { t, locale, theme } = useApp();
  const [viewMode, setViewMode] = useState<ObsidianViewMode>(
    readOnly ? "reading" : initialMode
  );
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [forceFullLargeNote, setForceFullLargeNote] = useState(false);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const readingContainerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const modeCompartmentRef = useRef(new Compartment());
  const placeholderCompartmentRef = useRef(new Compartment());
  const mountedRef = useRef(true);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const localeRef = useRef(locale);
  localeRef.current = locale;
  const selectionAiActionRef = useRef(onSelectionAiAction);
  selectionAiActionRef.current = onSelectionAiAction;
  const currentUnitInfoRef = useRef<{ index: number; label: string } | null>(
    currentUnit !== undefined && currentUnitLabel
      ? { index: currentUnit, label: currentUnitLabel }
      : null
  );
  currentUnitInfoRef.current =
    currentUnit !== undefined && currentUnitLabel
      ? { index: currentUnit, label: currentUnitLabel }
      : null;
  const pickImageRef = useRef<() => void>(() => {});
  pickImageRef.current = () => fileInputRef.current?.click();

  const sourcesRef = useRef<ObsidianAutocompleteSources>(autocompleteSources);
  sourcesRef.current = autocompleteSources;

  const callbacksRef = useRef<LivePreviewCallbacks>({});
  callbacksRef.current = {
    hasNoteTitle: resolveNote ? (title) => Boolean(resolveNote(title)) : undefined,
    onOpenWikiLink,
    onOpenDocument,
    onNavigateUnit,
    onClickTag,
    theme,
    locale,
    documentId,
    noteTitle,
    onAskTutor,
    onCreateFlashcardFromText,
    onOpenCanvas,
  };

  const editorValue = useRef(value);
  const initialValueRef = useRef(value);
  initialValueRef.current = value;

  const getModeExtension = useCallback((mode: ObsidianViewMode, lightweight = false) =>
    !lightweight && (mode === "live" || mode === "split")
      ? createObsidianLivePreviewExtension(callbacksRef)
      : mode === "source" || (lightweight && mode !== "reading")
        ? EditorView.editorAttributes.of({ class: "cm-source-mode" })
        : [], []);

  const valueBytes = useMemo(
    () => (value.length * 3 <= NOTE_LARGE_EDITOR_BYTES ? value.length : utf8ByteLength(value)),
    [value]
  );
  const isLargeNote = valueBytes > NOTE_LARGE_EDITOR_BYTES;
  const lightweightActive = isLargeNote && !forceFullLargeNote && !readOnly;
  const effectiveViewMode: ObsidianViewMode =
    lightweightActive && (viewMode === "live" || viewMode === "split")
      ? "source"
      : viewMode;

  useEffect(() => {
    if (compact && viewMode === "split") setViewMode("live");
  }, [compact, viewMode]);

  useEffect(() => {
    if (readOnly) setViewMode("reading");
  }, [readOnly]);

  useEffect(() => {
    const timer = errorTimerRef;
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const uploadAndInsertImagesRef = useRef<
    (files: File[], insertPos?: number) => Promise<void>
  >(async () => {});

  uploadAndInsertImagesRef.current = (files: File[], insertPos?: number) =>
    uploadAndInsertEditorImages({
      files,
      insertPos,
      mountedRef,
      viewRef,
      onChangeRef,
      initialValueRef,
      errorTimerRef,
      setUploadingImage,
      setUploadError,
      fallbackErrorMsg: t("imageUploadFailed"),
    });

  // Mount CodeMirror 6 ONCE and keep alive across Reading/Live mode switches so Undo history & cursor survive!
  useEditorSetup({
    hostRef, mountedRef, getModeExtension, effectiveViewMode, lightweightActive, localeRef,
    currentUnitInfoRef, pickImageRef, initialValueRef, placeholderCompartmentRef, placeholder,
    sourcesRef, modeCompartmentRef, selectionAiActionRef, uploadAndInsertImagesRef,
    editorValue, onChangeRef, viewRef, autocompleteSources, theme, locale, value,
  });
  const { runInEditorView, insertBlockSnippet, insertAtCursor } = useEditorCommands({
    readOnly, mountedRef, viewRef, onChangeRef, value, viewMode, setViewMode, editorRef, ref,
    onChange, readingContainerRef,
  });

  const showEditor = !readOnly && effectiveViewMode !== "reading";
  const wordCount = useMemo(() => countWordsFast(value), [value]);
  const readingMinutes =
    wordCount === 0 ? 0 : Math.max(1, Math.ceil(wordCount / 200));

  const handleToolbarUploadFiles = (files: File[]) => {
    const fromReading = viewMode === "reading";
    if (fromReading) setViewMode("live");
    const applyUpload = () => {
      const insertPos = fromReading
        ? viewRef.current?.state.doc.length
        : undefined;
      void uploadAndInsertImagesRef.current(files, insertPos);
    };
    if (fromReading) requestAnimationFrame(applyUpload);
    else applyUpload();
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ObsidianEditorToolbar
        t={t}
        locale={locale}
        readOnly={readOnly}
        compact={compact}
        viewMode={viewMode}
        effectiveViewMode={effectiveViewMode}
        uploadingImage={uploadingImage}
        uploadError={uploadError}
        currentUnit={currentUnit}
        currentUnitLabel={currentUnitLabel}
        fileInputRef={fileInputRef}
        onSelectMode={setViewMode}
        onRunInEditorView={runInEditorView}
        onInsertBlockSnippet={insertBlockSnippet}
        onInsertAtCursor={insertAtCursor}
        onUploadFiles={handleToolbarUploadFiles}
      />

      {isLargeNote && !readOnly && (
        <LargeNoteNoticeBar
          valueBytes={valueBytes}
          forceFullLargeNote={forceFullLargeNote}
          onToggleFull={() => setForceFullLargeNote((prev) => !prev)}
          noticeText={t("editorLargeNoteNotice")}
          useLightText={t("editorLargeNoteUseLight")}
          enableFullText={t("editorLargeNoteEnableFull")}
        />
      )}

      <EditorOverlays {...{
        minHeight, hostRef, showEditor, effectiveViewMode, readOnly, readingContainerRef,
        value, onNavigateUnit, resolveNote, onOpenWikiLink, onOpenDocument, onClickTag,
        visitedNoteIds, documentId, noteTitle, onChange, onAskTutor,
        onCreateFlashcardFromText, onOpenCanvas, placeholder,
      }} />

      <EditorStatusBar
        valueLength={value.length}
        valueBytes={valueBytes}
        wordCount={wordCount}
        readingMinutes={readingMinutes}
        wordsLabel={t("editorStatusWords")}
        charsLabel={t("editorStatusChars")}
        readingTimeLabel={t("editorStatusReadingTime")}
      />
    </div>
  );
});
