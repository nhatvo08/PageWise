"use client";

import { useEffect, useMemo } from "react";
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

export function useEditorSetup({
  hostRef, mountedRef, getModeExtension, effectiveViewMode, lightweightActive, localeRef,
  currentUnitInfoRef, pickImageRef, initialValueRef, placeholderCompartmentRef, placeholder,
  sourcesRef, modeCompartmentRef, selectionAiActionRef, uploadAndInsertImagesRef, editorValue,
  onChangeRef, viewRef, autocompleteSources, theme, locale, value,
}: UseEditorSetupArgs) {
  useEffect(() => {
    if (!hostRef.current) return;
    mountedRef.current = true;

    const initialModeExt = getModeExtension(effectiveViewMode, lightweightActive);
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
          editorValue.current = update.state.doc.toString();
          onChangeRef.current(editorValue.current);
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
