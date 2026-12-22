"use client";

import { useCallback, useEffect, useMemo, useRef, useState, forwardRef } from "react";
import { Compartment } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { useApp } from "@/components/providers/AppProvider";
import type { ResolvedEmbedNote } from "@/components/shared/RichMarkdown";
import type { NoteCanvasItem } from "@/contracts";
import type { UnitOption } from "@/lib/learning/units";
import { uploadNoteImageApi } from "../../api";
import { NOTE_LARGE_EDITOR_BYTES, utf8ByteLength } from "../../schemas";
import { createObsidianLivePreviewExtension, type LivePreviewCallbacks } from "./cm-live-preview";
import { type ObsidianAutocompleteSources } from "./cm-autocomplete";
import { type SelectionAiAction } from "./cm-bubble-menu";
import { ObsidianEditorToolbar } from "./ObsidianEditorToolbar";
import { useEditorSetup } from "./useEditorSetup";
import { useEditorCommands } from "./useEditorCommands";
import { EditorOverlays } from "./EditorOverlays";

function countWordsFast(text: string): number {
  let count = 0;
  let inWord = false;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    const isSpace =
      c === 32 || c === 10 || c === 13 || c === 9 || c === 12 || c === 11;
    if (isSpace) {
      inWord = false;
    } else if (!inWord) {
      inWord = true;
      count++;
    }
  }
  return count;
}

function formatByteSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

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

  // Exit split mode gracefully if container switches to compact
  useEffect(() => {
    if (compact && viewMode === "split") {
      setViewMode("live");
    }
  }, [compact, viewMode]);

  useEffect(() => {
    if (readOnly) setViewMode("reading");
  }, [readOnly]);

  useEffect(() => {
    return () => {
      if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    };
  }, []);

  const uploadAndInsertImagesRef = useRef<
    (files: File[], insertPos?: number) => Promise<void>
  >(async () => {});

  uploadAndInsertImagesRef.current = async (
    files: File[],
    insertPos?: number
  ) => {
    const imageFiles = files.filter((f) => f.type.startsWith("image/"));
    if (imageFiles.length === 0) return;

    setUploadingImage(true);
    setUploadError(null);
    if (errorTimerRef.current) {
      clearTimeout(errorTimerRef.current);
      errorTimerRef.current = null;
    }

    try {
      const uploadedMarkdowns: string[] = [];
      for (const file of imageFiles) {
        const asset = await uploadNoteImageApi(file);
        uploadedMarkdowns.push(asset.markdown);
      }

      if (!mountedRef.current) return;
      const snippet = `\n${uploadedMarkdowns.join("\n")}\n`;
      const view = viewRef.current;
      if (view) {
        const pos =
          insertPos !== undefined
            ? Math.max(0, Math.min(view.state.doc.length, insertPos))
            : view.state.selection.main.to;
        view.dispatch({
          changes: { from: pos, to: pos, insert: snippet },
          selection: { anchor: pos + snippet.length },
        });
        view.focus();
      } else {
        onChangeRef.current(`${initialValueRef.current}${snippet}`);
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setUploadError(err instanceof Error ? err.message : t("imageUploadFailed"));
      errorTimerRef.current = setTimeout(() => {
        if (mountedRef.current) setUploadError(null);
        errorTimerRef.current = null;
      }, 4500);
    } finally {
      if (mountedRef.current) setUploadingImage(false);
    }
  };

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
  const charCount = value.length;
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
    if (fromReading) {
      requestAnimationFrame(applyUpload);
    } else {
      applyUpload();
    }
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

      {/* Large-note lightweight mode notice */}
      {isLargeNote && !readOnly && (
        <div
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px]"
          style={{
            backgroundColor: "color-mix(in srgb, var(--accent-soft) 55%, var(--bg-secondary))",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <span>
            {t("editorLargeNoteNotice")} ({formatByteSize(valueBytes)})
          </span>
          <button
            type="button"
            onClick={() => setForceFullLargeNote((prev) => !prev)}
            className="rounded px-2 py-0.5 font-semibold cursor-pointer hover:opacity-85"
            style={{
              backgroundColor: "var(--bg-elevated)",
              color: "var(--accent)",
            }}
          >
            {forceFullLargeNote
              ? t("editorLargeNoteUseLight")
              : t("editorLargeNoteEnableFull")}
          </button>
        </div>
      )}

      {/* Main Editor / Split / Reading Surface */}
      <EditorOverlays {...{
        minHeight, hostRef, showEditor, effectiveViewMode, readOnly, readingContainerRef,
        value, onNavigateUnit, resolveNote, onOpenWikiLink, onOpenDocument, onClickTag,
        visitedNoteIds, documentId, noteTitle, onChange, onAskTutor,
        onCreateFlashcardFromText, onOpenCanvas, placeholder,
      }} />

      {/* Editor status bar */}
      <div
        className="flex shrink-0 items-center justify-end gap-3 border-t px-3 py-1 text-[10.5px]"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
      >
        {value.length > 50_000 && (
          <>
            <span>{formatByteSize(valueBytes)}</span>
            <span aria-hidden="true">·</span>
          </>
        )}
        <span>
          {wordCount} {t("editorStatusWords")}
        </span>
        <span aria-hidden="true">·</span>
        <span>
          {charCount} {t("editorStatusChars")}
        </span>
        <span aria-hidden="true">·</span>
        <span>
          ~{readingMinutes} {t("editorStatusReadingTime")}
        </span>
      </div>
    </div>
  );
});
