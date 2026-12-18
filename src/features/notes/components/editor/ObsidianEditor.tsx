"use client";

import {
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  forwardRef,
} from "react";
import { Annotation, EditorState, Compartment } from "@codemirror/state";
import {
  EditorView,
  keymap,
  placeholder as cmPlaceholder,
  highlightActiveLine,
} from "@codemirror/view";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import { foldGutter, foldKeymap } from "@codemirror/language";
import { searchKeymap } from "@codemirror/search";
import { startCompletion } from "@codemirror/autocomplete";
import {
  Bold,
  Italic,
  Heading2,
  List,
  CheckSquare,
  Quote,
  Code,
  Sigma,
  Link2,
  MessageSquareQuote,
  Eye,
  Columns2,
  Code2,
  Sparkles,
  MapPin,
  ImagePlus,
  Loader2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import type { ResolvedEmbedNote } from "@/components/shared/RichMarkdown";
import type { NoteCanvasItem } from "@/contracts";
import { replaceMermaidBlockInMarkdown } from "@/features/mindmap";
import type { UnitOption } from "@/lib/learning/units";
import { uploadNoteImageApi } from "../../api";
import { obsidianCmTheme, obsidianSyntaxHighlighting } from "./cm-theme";
import {
  createObsidianLivePreviewExtension,
  refreshLivePreviewEffect,
  type LivePreviewCallbacks,
} from "./cm-live-preview";
import {
  createObsidianAutocompleteExtension,
  type ObsidianAutocompleteSources,
} from "./cm-autocomplete";
import { createSlashCommandSource } from "./cm-slash-command";
import {
  createObsidianBubbleMenuExtension,
  type SelectionAiAction,
} from "./cm-bubble-menu";
import {
  createObsidianKeymapExtension,
  toggleBlockPrefix,
  toggleWrap,
} from "./cm-keymap";

const ExternalSyncAnnotation = Annotation.define<boolean>();

export type ObsidianViewMode = "live" | "source" | "split" | "reading";

export interface ObsidianEditorHandle {
  insertAtCursor: (before: string, after?: string, placeholder?: string) => void;
  replaceContent: (next: string) => void;
  scrollToLine: (lineNumber: number, headingSlug?: string) => void;
  focus: () => void;
}

export interface ObsidianEditorProps {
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
    selectedText: string
  ) => void;
}

export const ObsidianEditor = forwardRef<
  ObsidianEditorHandle,
  ObsidianEditorProps
>(function ObsidianEditor(
  {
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

  const initialValueRef = useRef(value);
  initialValueRef.current = value;

  const getModeExtension = (mode: ObsidianViewMode) =>
    mode === "live" || mode === "split"
      ? createObsidianLivePreviewExtension(callbacksRef)
      : mode === "source"
        ? EditorView.editorAttributes.of({ class: "cm-source-mode" })
        : [];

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
  useEffect(() => {
    if (!hostRef.current) return;
    mountedRef.current = true;

    const initialModeExt = getModeExtension(viewMode);
    const slashSource = createSlashCommandSource({
      getLocale: () => localeRef.current,
      getCurrentUnit: () => currentUnitInfoRef.current,
      onPickImage: () => pickImageRef.current(),
    });

    const state = EditorState.create({
      doc: initialValueRef.current,
      extensions: [
        history(),
        EditorView.lineWrapping,
        highlightActiveLine(),
        foldGutter(),
        markdown(),
        obsidianCmTheme,
        obsidianSyntaxHighlighting,
        placeholderCompartmentRef.current.of(cmPlaceholder(placeholder || "")),
        createObsidianAutocompleteExtension(sourcesRef, {
          getLocale: () => localeRef.current,
          extraSources: [slashSource],
        }),
        modeCompartmentRef.current.of(initialModeExt),
        createObsidianKeymapExtension(),
        createObsidianBubbleMenuExtension({
          getLocale: () => localeRef.current,
          getOnSelectionAiAction: () => selectionAiActionRef.current,
        }),
        keymap.of([
          ...defaultKeymap,
          ...historyKeymap,
          ...foldKeymap,
          ...searchKeymap,
          indentWithTab,
        ]),
        EditorView.domEventHandlers({
          paste(event) {
            const dt = event.clipboardData;
            if (!dt) return false;
            // Rich text from Word/Docs/browsers must paste as text even when the
            // clipboard also carries a screenshot bitmap.
            if (
              dt.getData("text/plain").trim() ||
              dt.getData("text/html").trim()
            ) {
              return false;
            }
            const imageFiles: File[] = [];
            for (const item of Array.from(dt.items || [])) {
              if (item.kind === "file" && item.type.startsWith("image/")) {
                const f = item.getAsFile();
                if (f) imageFiles.push(f);
              }
            }
            if (imageFiles.length === 0 && dt.files?.length) {
              for (const f of Array.from(dt.files)) {
                if (f.type.startsWith("image/")) imageFiles.push(f);
              }
            }
            if (imageFiles.length > 0) {
              event.preventDefault();
              void uploadAndInsertImagesRef.current(imageFiles);
              return true;
            }
            return false;
          },
          drop(event, view) {
            const files = Array.from(event.dataTransfer?.files || []).filter(
              (f) => f.type.startsWith("image/")
            );
            if (files.length === 0) return false;
            event.preventDefault();
            const pos =
              view.posAtCoords({ x: event.clientX, y: event.clientY }) ??
              view.state.selection.main.to;
            void uploadAndInsertImagesRef.current(files, pos);
            return true;
          },
        }),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged) return;
          if (
            update.transactions.some((tr) =>
              tr.annotation(ExternalSyncAnnotation)
            )
          ) {
            return;
          }
          onChangeRef.current(update.state.doc.toString());
        }),
      ],
    });

    const editorView = new EditorView({
      state,
      parent: hostRef.current,
    });
    viewRef.current = editorView;

    return () => {
      mountedRef.current = false;
      editorView.destroy();
      viewRef.current = null;
    };
    // Keep CM mounted for the lifetime of this editor instance
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reconfigure the placeholder without tearing down CodeMirror (and its undo history).
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: placeholderCompartmentRef.current.reconfigure(
        cmPlaceholder(placeholder || "")
      ),
    });
  }, [placeholder]);

  // Reconfigure Live Preview vs Source mode attributes without remounting CodeMirror
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const ext = getModeExtension(viewMode);
    view.dispatch({
      effects: modeCompartmentRef.current.reconfigure(ext),
    });
  }, [viewMode]);

  // Refresh Live Preview decorations whenever vault note list, theme, or locale changes
  const noteSignatureKey = useMemo(() => {
    let hash = 5381;
    for (const note of autocompleteSources.notes) {
      const source = `${note.id}\u0001${note.title}\u0001${(
        note.aliases || []
      ).join("\u0002")}\u0003`;
      for (let i = 0; i < source.length; i++) {
        hash = ((hash << 5) + hash + source.charCodeAt(i)) | 0;
      }
    }
    return `${autocompleteSources.notes.length}:${hash}`;
  }, [autocompleteSources.notes]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || (viewMode !== "live" && viewMode !== "split")) return;
    view.dispatch({ effects: refreshLivePreviewEffect.of(null) });
  }, [noteSignatureKey, viewMode, theme, locale]);

  // Sync external value changes WITHOUT triggering onChange dirty loops & preserving cursor
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      const prevAnchor = Math.min(view.state.selection.main.anchor, value.length);
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
        selection: { anchor: prevAnchor },
        annotations: ExternalSyncAnnotation.of(true),
      });
    }
  }, [value]);

  const insertAtCursor = (
    before: string,
    after = "",
    ph = "",
    triggerCompletion = false
  ) => {
    if (readOnly) return;
    const applyInsert = () => {
      if (!mountedRef.current) return;
      const view = viewRef.current;
      if (!view) {
        onChangeRef.current(value + before + ph + after);
        return;
      }
      const sel = view.state.selection.main;
      const selected = view.state.sliceDoc(sel.from, sel.to) || ph;
      const insert = `${before}${selected}${after}`;
      view.dispatch({
        changes: { from: sel.from, to: sel.to, insert },
        selection: {
          anchor: sel.from + before.length,
          head: sel.from + before.length + selected.length,
        },
        scrollIntoView: true,
      });
      view.focus();
      if (triggerCompletion) {
        startCompletion(view);
      }
    };

    if (viewMode === "reading") {
      setViewMode("live");
      requestAnimationFrame(applyInsert);
    } else {
      applyInsert();
    }
  };

  const runInEditorView = (action: (view: EditorView) => void) => {
    if (readOnly) return;
    const run = () => {
      if (!mountedRef.current) return;
      const view = viewRef.current;
      if (!view) return;
      action(view);
      view.focus();
    };
    if (viewMode === "reading") {
      setViewMode("live");
      requestAnimationFrame(run);
    } else {
      run();
    }
  };

  const insertBlockSnippet = (snippet: string, cursorOffset?: number) => {
    if (readOnly) return;
    const run = () => {
      if (!mountedRef.current) return;
      const view = viewRef.current;
      if (!view) {
        onChangeRef.current(`${value}${snippet}`);
        return;
      }
      const sel = view.state.selection.main;
      const line = view.state.doc.lineAt(sel.from);
      const before = view.state.sliceDoc(line.from, sel.from);
      let insertFrom = sel.from;
      let prefix = "";
      if (before.trim()) {
        prefix = "\n";
      } else {
        const indent = /^[ \t]*/.exec(before)?.[0] ?? "";
        insertFrom = line.from + indent.length;
      }
      const insert = `${prefix}${snippet}`;
      const cursor =
        insertFrom + prefix.length + (cursorOffset ?? snippet.length);
      view.dispatch({
        changes: { from: insertFrom, to: sel.to, insert },
        selection: { anchor: cursor },
        scrollIntoView: true,
      });
      view.focus();
    };
    if (viewMode === "reading") {
      setViewMode("live");
      requestAnimationFrame(run);
    } else {
      run();
    }
  };

  useImperativeHandle(ref, () => ({
    insertAtCursor,
    replaceContent(next: string) {
      if (readOnly) return;
      const view = viewRef.current;
      if (!view) {
        onChange(next);
        return;
      }
      const current = view.state.doc.toString();
      if (current === next) return;
      const prevAnchor = Math.min(view.state.selection.main.anchor, next.length);
      // Dispatched WITHOUT ExternalSyncAnnotation so Ctrl+Z cleanly undoes it
      view.dispatch({
        changes: { from: 0, to: current.length, insert: next },
        selection: { anchor: prevAnchor },
      });
    },
    scrollToLine(lineNumber: number, headingSlug?: string) {
      if (viewMode === "reading" && headingSlug && readingContainerRef.current) {
        const target = readingContainerRef.current.querySelector(
          `#${CSS.escape(headingSlug)}`
        );
        if (target) {
          target.scrollIntoView({ behavior: "smooth", block: "start" });
          return;
        }
      }
      const view = viewRef.current;
      if (!view) return;
      const applyScroll = () => {
        if (!mountedRef.current) return;
        const current = viewRef.current;
        if (!current) return;
        const safeLine = Math.max(
          1,
          Math.min(current.state.doc.lines, lineNumber)
        );
        const line = current.state.doc.line(safeLine);
        current.dispatch({
          selection: { anchor: line.from },
          effects: EditorView.scrollIntoView(line.from, { y: "start" }),
        });
        current.focus();
      };
      if (viewMode === "reading") {
        setViewMode("live");
        requestAnimationFrame(applyScroll);
      } else {
        applyScroll();
      }
    },
    focus() {
      if (viewMode === "reading") {
        setViewMode("live");
        requestAnimationFrame(() => {
          if (mountedRef.current) viewRef.current?.focus();
        });
      } else {
        viewRef.current?.focus();
      }
    },
  }));

  const tools = [
    {
      icon: Bold,
      title: t("editorBold"),
      run: () => runInEditorView((view) => toggleWrap(view, "**")),
    },
    {
      icon: Italic,
      title: t("editorItalic"),
      run: () => runInEditorView((view) => toggleWrap(view, "*")),
    },
    {
      icon: Heading2,
      title: t("editorHeading"),
      run: () => runInEditorView((view) => toggleBlockPrefix(view, "## ")),
    },
    {
      icon: List,
      title: t("editorBulletList"),
      run: () => runInEditorView((view) => toggleBlockPrefix(view, "- ")),
    },
    {
      icon: CheckSquare,
      title: t("editorChecklist"),
      run: () =>
        runInEditorView((view) => toggleBlockPrefix(view, "- [ ] ")),
    },
    {
      icon: Quote,
      title: t("editorQuote"),
      run: () => runInEditorView((view) => toggleBlockPrefix(view, "> ")),
    },
    {
      icon: MessageSquareQuote,
      title: t("editorCallout"),
      run: () => {
        const label = locale === "vi" ? "Ghi chú nổi bật" : "Key takeaway";
        insertBlockSnippet(`> [!tip] ${label}\n> `);
      },
    },
    {
      icon: Code,
      title: t("editorCode"),
      run: () => runInEditorView((view) => toggleWrap(view, "`")),
    },
    {
      icon: Sigma,
      title: t("editorMath"),
      run: () => runInEditorView((view) => toggleWrap(view, "$")),
    },
    {
      icon: Link2,
      title: t("editorWikilink"),
      run: () => insertAtCursor("[[", "", "", true),
    },
  ];

  const modeButtons: Array<{
    id: ObsidianViewMode;
    icon: typeof Sparkles;
    label: string;
  }> = readOnly
    ? [{ id: "reading", icon: Eye, label: t("editorModeReading") }]
    : [
        { id: "live", icon: Sparkles, label: t("editorModeLive") },
        { id: "source", icon: Code2, label: t("editorModeSource") },
        ...(compact
          ? []
          : [{ id: "split" as const, icon: Columns2, label: t("editorModeSplit") }]),
        {
          id: "reading",
          icon: Eye,
          label: t("editorModeReading"),
        },
      ];

  const showEditor = !readOnly && viewMode !== "reading";
  const wordCount = value.trim() ? value.trim().split(/\s+/).length : 0;
  const charCount = value.length;
  const readingMinutes =
    wordCount === 0 ? 0 : Math.max(1, Math.ceil(wordCount / 200));

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Compact Obsidian Formatting + View Mode Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-1.5 border-b px-2.5 py-1.5 shrink-0"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-center gap-0.5">
          {!readOnly &&
            tools.map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.title}
                  type="button"
                  onClick={tool.run}
                  className="rounded-md p-1.5 cursor-pointer hover:bg-[var(--bg-elevated)] transition-colors"
                  style={{ color: "var(--text-secondary)" }}
                  title={tool.title}
                  aria-label={tool.title}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              );
            })}

          {!readOnly && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                multiple
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  if (files.length > 0) {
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
                  }
                  e.target.value = "";
                }}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingImage}
                onClick={() => {
                  if (viewMode === "reading") {
                    setViewMode("live");
                    requestAnimationFrame(() =>
                      fileInputRef.current?.click()
                    );
                  } else {
                    fileInputRef.current?.click();
                  }
                }}
                className="rounded-md p-1.5 cursor-pointer hover:bg-[var(--bg-elevated)] transition-colors disabled:opacity-50"
                style={{ color: "var(--text-secondary)" }}
                title={uploadingImage ? t("uploadingImage") : t("insertImage")}
                aria-label={t("insertImage")}
              >
                {uploadingImage ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5" />
                )}
              </button>
            </>
          )}

          {uploadError && (
            <span
              className="ml-1 text-[11px] font-medium"
              style={{ color: "var(--danger)" }}
            >
              {uploadError}
            </span>
          )}

          {!readOnly && currentUnit !== undefined && currentUnitLabel && (
            <button
              type="button"
              onClick={() =>
                insertAtCursor(
                  ` [[unit:${currentUnit}|${currentUnitLabel}]] `,
                  "",
                  ""
                )
              }
              className="ml-1 inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--accent)",
              }}
              title={`[[unit:${currentUnit}|${currentUnitLabel}]]`}
            >
              <MapPin className="h-3 w-3" />
              <span className="hidden sm:inline truncate max-w-[120px]">
                {currentUnitLabel}
              </span>
            </button>
          )}
        </div>

        <div
          className="inline-flex items-center rounded-lg border p-0.5 text-[11px]"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {modeButtons.map((btn) => {
            const Icon = btn.icon;
            const active = viewMode === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setViewMode(btn.id)}
                title={btn.label}
                aria-label={btn.label}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "transparent",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                <Icon className="h-3 w-3" />
                <span>{btn.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Editor / Split / Reading Surface */}
      <div className="flex flex-1 min-h-0 overflow-hidden" style={{ minHeight }}>
        <div
          ref={hostRef}
          className={`min-h-0 flex-1 overflow-hidden ${
            showEditor ? "" : "hidden"
          } ${viewMode === "split" ? "border-r" : ""}`}
          style={{ borderColor: "var(--border-subtle)" }}
        />

        {(viewMode === "reading" || viewMode === "split" || readOnly) && (
          <div
            ref={readingContainerRef}
            className="min-h-0 flex-1 overflow-y-auto px-5 py-4"
            style={{ backgroundColor: "var(--bg-primary)" }}
          >
            <div className="mx-auto max-w-[780px]">
              {value.trim() ? (
                <NoteMarkdown
                  content={value}
                  onNavigate={onNavigateUnit}
                  enableObsidian
                  resolveNote={resolveNote}
                  onOpenWikiLink={onOpenWikiLink}
                  onOpenDocument={onOpenDocument}
                  onClickTag={onClickTag}
                  visitedNoteIds={visitedNoteIds}
                  mermaidDocumentId={documentId}
                  mermaidNoteTitle={noteTitle}
                  onUpdateMermaidCode={
                    readOnly
                      ? undefined
                      : (oldCode, nextCode) => {
                          const updated = replaceMermaidBlockInMarkdown(
                            value,
                            oldCode,
                            nextCode
                          );
                          if (updated !== value) onChange(updated);
                        }
                  }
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

      {/* Editor status bar */}
      <div
        className="flex shrink-0 items-center justify-end gap-3 border-t px-3 py-1 text-[10.5px]"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
      >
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
