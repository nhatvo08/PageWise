"use client";

import { useImperativeHandle } from "react";
import { EditorView } from "@codemirror/view";
import { startCompletion } from "@codemirror/autocomplete";
import type { ObsidianViewMode, ObsidianEditorHandle } from "./ObsidianEditor";

interface UseEditorCommandsArgs {
  readOnly: boolean;
  mountedRef: React.RefObject<boolean>;
  viewRef: React.RefObject<EditorView | null>;
  onChangeRef: React.RefObject<(next: string) => void>;
  value: string;
  viewMode: ObsidianViewMode;
  setViewMode: React.Dispatch<React.SetStateAction<ObsidianViewMode>>;
  editorRef: React.Ref<ObsidianEditorHandle> | undefined;
  ref: React.ForwardedRef<ObsidianEditorHandle>;
  onChange: (next: string) => void;
  readingContainerRef: React.RefObject<HTMLDivElement | null>;
}

function runInLiveMode(
  viewMode: ObsidianViewMode,
  setViewMode: React.Dispatch<React.SetStateAction<ObsidianViewMode>>,
  fn: () => void
) {
  if (viewMode === "reading") {
    setViewMode("live");
    requestAnimationFrame(fn);
  } else {
    fn();
  }
}

function dispatchInsertAtCursor(
  view: EditorView,
  before: string,
  after: string,
  ph: string,
  triggerCompletion: boolean
) {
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
}

function dispatchInsertBlockSnippet(
  view: EditorView,
  snippet: string,
  cursorOffset?: number
) {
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
  const cursor = insertFrom + prefix.length + (cursorOffset ?? snippet.length);
  view.dispatch({
    changes: { from: insertFrom, to: sel.to, insert },
    selection: { anchor: cursor },
    scrollIntoView: true,
  });
  view.focus();
}

function dispatchReplaceContent(view: EditorView, next: string) {
  const current = view.state.doc.toString();
  if (current === next) return;
  const prevAnchor = Math.min(view.state.selection.main.anchor, next.length);
  // Dispatched WITHOUT ExternalSyncAnnotation so Ctrl+Z cleanly undoes it
  view.dispatch({
    changes: { from: 0, to: current.length, insert: next },
    selection: { anchor: prevAnchor },
  });
}

function scrollEditorViewToLine(view: EditorView, lineNumber: number) {
  const safeLine = Math.max(1, Math.min(view.state.doc.lines, lineNumber));
  const line = view.state.doc.line(safeLine);
  view.dispatch({
    selection: { anchor: line.from },
    effects: EditorView.scrollIntoView(line.from, { y: "start" }),
  });
  view.focus();
}

export function useEditorCommands({
  readOnly, mountedRef, viewRef, onChangeRef, value, viewMode, setViewMode, editorRef, ref,
  onChange, readingContainerRef,
}: UseEditorCommandsArgs) {
  const insertAtCursor = (
    before: string,
    after = "",
    ph = "",
    triggerCompletion = false
  ) => {
    if (readOnly) return;
    runInLiveMode(viewMode, setViewMode, () => {
      if (!mountedRef.current) return;
      const view = viewRef.current;
      if (!view) {
        onChangeRef.current(value + before + ph + after);
        return;
      }
      dispatchInsertAtCursor(view, before, after, ph, triggerCompletion);
    });
  };

  const runInEditorView = (action: (view: EditorView) => void) => {
    if (readOnly) return;
    runInLiveMode(viewMode, setViewMode, () => {
      if (!mountedRef.current) return;
      const view = viewRef.current;
      if (!view) return;
      action(view);
      view.focus();
    });
  };

  const insertBlockSnippet = (snippet: string, cursorOffset?: number) => {
    if (readOnly) return;
    runInLiveMode(viewMode, setViewMode, () => {
      if (!mountedRef.current) return;
      const view = viewRef.current;
      if (!view) {
        onChangeRef.current(`${value}${snippet}`);
        return;
      }
      dispatchInsertBlockSnippet(view, snippet, cursorOffset);
    });
  };

  useImperativeHandle(editorRef ?? ref, () => ({
    insertAtCursor,
    replaceContent(next: string) {
      if (readOnly) return;
      const view = viewRef.current;
      if (!view) {
        onChange(next);
        return;
      }
      dispatchReplaceContent(view, next);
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
      if (!viewRef.current) return;
      runInLiveMode(viewMode, setViewMode, () => {
        if (!mountedRef.current || !viewRef.current) return;
        scrollEditorViewToLine(viewRef.current, lineNumber);
      });
    },
    focus() {
      runInLiveMode(viewMode, setViewMode, () => {
        if (mountedRef.current) viewRef.current?.focus();
      });
    },
  }));

  return { runInEditorView, insertBlockSnippet, insertAtCursor };
}
