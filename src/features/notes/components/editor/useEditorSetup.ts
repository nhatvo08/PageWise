"use client";

import { useEffect, useMemo, useRef } from "react";
import { Annotation, EditorState, Compartment } from "@codemirror/state";
import { EditorView, keymap, placeholder as cmPlaceholder, highlightActiveLine } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import { foldGutter, foldKeymap } from "@codemirror/language";
import { searchKeymap } from "@codemirror/search";
import { obsidianCmTheme, obsidianSyntaxHighlighting } from "./cm-theme";
import { refreshLivePreviewEffect } from "./cm-live-preview";
import { createObsidianAutocompleteExtension, type ObsidianAutocompleteSources } from "./cm-autocomplete";
import { createSlashCommandSource } from "./cm-slash-command";
import { createObsidianBubbleMenuExtension, type SelectionAiAction } from "./cm-bubble-menu";
import { createObsidianKeymapExtension } from "./cm-keymap";
import type { Extension } from "@codemirror/state";
import type { ThemeMode } from "@/components/providers/AppProvider";
import type { ObsidianViewMode } from "./ObsidianEditor";

const ExternalSyncAnnotation = Annotation.define<boolean>();

interface UseEditorSetupArgs {
  hostRef: React.RefObject<HTMLDivElement | null>;
  mountedRef: React.RefObject<boolean>;
  getModeExtension: (mode: ObsidianViewMode, lightweight?: boolean) => Extension;
  effectiveViewMode: ObsidianViewMode;
  lightweightActive: boolean;
  localeRef: React.RefObject<"vi" | "en">;
  currentUnitInfoRef: React.RefObject<{ index: number; label: string; } | null>;
  pickImageRef: React.RefObject<() => void>;
  initialValueRef: React.RefObject<string>;
  placeholderCompartmentRef: React.RefObject<Compartment>;
  placeholder: string | undefined;
  sourcesRef: React.RefObject<ObsidianAutocompleteSources>;
  modeCompartmentRef: React.RefObject<Compartment>;
  selectionAiActionRef: React.RefObject<((action: SelectionAiAction, selectedText: string, start: number) => void) | undefined>;
  uploadAndInsertImagesRef: React.RefObject<(files: File[], insertPos?: number) => Promise<void>>;
  editorValue: React.RefObject<string>;
  onChangeRef: React.RefObject<(next: string) => void>;
  viewRef: React.RefObject<EditorView | null>;
  autocompleteSources: ObsidianAutocompleteSources;
  theme: ThemeMode;
  locale: "vi" | "en";
  value: string;
}

function handleClipboardImagePaste(
  event: ClipboardEvent,
  uploadAndInsertImages: (files: File[], insertPos?: number) => Promise<void>
): boolean {
  const dt = event.clipboardData;
  if (!dt) return false;
  // Rich text from Word/Docs/browsers must paste as text even when the
  // clipboard also carries a screenshot bitmap.
  if (dt.getData("text/plain").trim() || dt.getData("text/html").trim()) {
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
    void uploadAndInsertImages(imageFiles);
    return true;
  }
  return false;
}

function handleImageDrop(
  event: DragEvent,
  view: EditorView,
  uploadAndInsertImages: (files: File[], insertPos?: number) => Promise<void>
): boolean {
  const files = Array.from(event.dataTransfer?.files || []).filter((f) =>
    f.type.startsWith("image/")
  );
  if (files.length === 0) return false;
  event.preventDefault();
  const pos =
    view.posAtCoords({ x: event.clientX, y: event.clientY }) ??
    view.state.selection.main.to;
  void uploadAndInsertImages(files, pos);
  return true;
}

function buildEditorExtensions(a: UseEditorSetupArgs): Extension[] {
  const initialModeExt = a.getModeExtension(a.effectiveViewMode, a.lightweightActive);
  const slashSource = createSlashCommandSource({
    getLocale: () => a.localeRef.current,
    getCurrentUnit: () => a.currentUnitInfoRef.current,
    onPickImage: () => a.pickImageRef.current(),
  });

  return [
    history(),
    EditorView.lineWrapping,
    highlightActiveLine(),
    foldGutter(),
    markdown(),
    obsidianCmTheme,
    obsidianSyntaxHighlighting,
    a.placeholderCompartmentRef.current.of(cmPlaceholder(a.placeholder || "")),
    createObsidianAutocompleteExtension(a.sourcesRef, {
      getLocale: () => a.localeRef.current,
      extraSources: [slashSource],
    }),
    a.modeCompartmentRef.current.of(initialModeExt),
    createObsidianKeymapExtension(),
    createObsidianBubbleMenuExtension({
      getLocale: () => a.localeRef.current,
      getOnSelectionAiAction: () => a.selectionAiActionRef.current,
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
        return handleClipboardImagePaste(event, a.uploadAndInsertImagesRef.current);
      },
      drop(event, view) {
        return handleImageDrop(event, view, a.uploadAndInsertImagesRef.current);
      },
    }),
    EditorView.updateListener.of((update) => {
      if (!update.docChanged) return;
      if (update.transactions.some((tr) => tr.annotation(ExternalSyncAnnotation))) {
        return;
      }
      a.editorValue.current = update.state.doc.toString();
      a.onChangeRef.current(a.editorValue.current);
    }),
  ];
}

function computeNoteSignatureKey(notes: ObsidianAutocompleteSources["notes"]): string {
  let hash = 5381;
  for (const note of notes) {
    const source = `${note.id}\u0001${note.title}\u0001${(
      note.aliases || []
    ).join("\u0002")}\u0003`;
    for (let i = 0; i < source.length; i++) {
      hash = ((hash << 5) + hash + source.charCodeAt(i)) | 0;
    }
  }
  return `${notes.length}:${hash}`;
}

export function useEditorSetup(args: UseEditorSetupArgs) {
  const {
    getModeExtension,
    effectiveViewMode,
    lightweightActive,
    placeholderCompartmentRef,
    placeholder,
    modeCompartmentRef,
    viewRef,
    autocompleteSources,
    theme,
    locale,
    value,
    editorValue,
  } = args;
  const setupArgsRef = useRef(args);
  setupArgsRef.current = args;

  useEffect(() => {
    const a = setupArgsRef.current;
    if (!a.hostRef.current) return;
    a.mountedRef.current = true;

    const state = EditorState.create({
      doc: a.initialValueRef.current,
      extensions: buildEditorExtensions(a),
    });

    const editorView = new EditorView({
      state,
      parent: a.hostRef.current,
    });
    a.viewRef.current = editorView;

    return () => {
      a.mountedRef.current = false;
      editorView.destroy();
      a.viewRef.current = null;
    };
    // Keep CM mounted for the lifetime of this editor instance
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
  }, [placeholder, placeholderCompartmentRef, viewRef]);

  // Reconfigure Live Preview vs Source mode attributes without remounting CodeMirror
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const ext = getModeExtension(effectiveViewMode, lightweightActive);
    view.dispatch({
      effects: modeCompartmentRef.current.reconfigure(ext),
    });
  }, [effectiveViewMode, getModeExtension, lightweightActive, modeCompartmentRef, viewRef]);

  // Refresh Live Preview decorations whenever vault note list, theme, or locale changes
  const noteSignatureKey = useMemo(
    () => computeNoteSignatureKey(autocompleteSources.notes),
    [autocompleteSources.notes]
  );

  useEffect(() => {
    const view = viewRef.current;
    if (
      !view ||
      lightweightActive ||
      (effectiveViewMode !== "live" && effectiveViewMode !== "split")
    ) {
      return;
    }
    view.dispatch({ effects: refreshLivePreviewEffect.of(null) });
  }, [noteSignatureKey, effectiveViewMode, lightweightActive, theme, locale, viewRef]);

  // Sync external value changes WITHOUT triggering onChange dirty loops & preserving cursor
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    if (editorValue.current !== value) {
      editorValue.current = value;
      const prevAnchor = Math.min(view.state.selection.main.anchor, value.length);
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: value },
        selection: { anchor: prevAnchor },
        annotations: ExternalSyncAnnotation.of(true),
      });
    }
  }, [editorValue, value, viewRef]);
}
