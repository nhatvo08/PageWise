"use client";

import React, { useEffect, useRef } from "react";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, highlightActiveLine } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { javascript } from "@codemirror/lang-javascript";
import { html } from "@codemirror/lang-html";
import { markdown } from "@codemirror/lang-markdown";
import { syntaxHighlighting, defaultHighlightStyle } from "@codemirror/language";

interface SandboxCodeEditorProps {
  value: string;
  filePath: string;
  isDark?: boolean;
  readOnly?: boolean;
  minHeight?: string;
  onChange: (next: string) => void;
  onRunShortcut?: () => void;
  onSaveShortcut?: () => void;
}

function getLanguageExtension(filePath: string) {
  const ext = filePath.split(".").pop()?.toLowerCase() ?? "";
  if (["js", "mjs", "cjs", "jsx"].includes(ext)) {
    return javascript({ jsx: ext === "jsx" });
  }
  if (["ts", "mts", "tsx"].includes(ext)) {
    return javascript({ typescript: true, jsx: ext === "tsx" });
  }
  if (["html", "htm", "svg", "xml"].includes(ext)) {
    return html();
  }
  if (["md", "markdown"].includes(ext)) {
    return markdown();
  }
  return [];
}

export const SandboxCodeEditor = React.memo(function SandboxCodeEditor({
  value,
  filePath,
  isDark = false,
  readOnly = false,
  minHeight = "220px",
  onChange,
  onRunShortcut,
  onSaveShortcut,
}: SandboxCodeEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onRunRef = useRef(onRunShortcut);
  const onSaveRef = useRef(onSaveShortcut);
  onChangeRef.current = onChange;
  onRunRef.current = onRunShortcut;
  onSaveRef.current = onSaveShortcut;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const theme = EditorView.theme(
      {
        "&": {
          height: "100%",
          minHeight,
          fontSize: "12.5px",
          fontFamily: "var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace)",
          backgroundColor: "var(--bg-primary)",
          color: "var(--text-primary)",
        },
        ".cm-scroller": {
          overflow: "auto",
          lineHeight: "1.6",
        },
        ".cm-content": {
          padding: "10px 0",
        },
        ".cm-gutters": {
          backgroundColor: "var(--bg-secondary)",
          color: "var(--text-muted)",
          borderRight: "1px solid var(--border-subtle)",
        },
        ".cm-activeLine": {
          backgroundColor: isDark ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.03)",
        },
        "&.cm-focused .cm-cursor": {
          borderLeftColor: "var(--accent)",
        },
      },
      { dark: isDark }
    );

    const customKeys = keymap.of([
      {
        key: "Mod-Enter",
        run: () => {
          onRunRef.current?.();
          return true;
        },
      },
      {
        key: "Mod-s",
        run: () => {
          onSaveRef.current?.();
          return true;
        },
      },
    ]);

    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        highlightActiveLine(),
        history(),
        syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
        getLanguageExtension(filePath),
        customKeys,
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        EditorState.readOnly.of(readOnly),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
        theme,
      ],
    });

    const view = new EditorView({ state, parent: host });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Recreate editor when file path, theme, or readOnly changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filePath, isDark, readOnly, minHeight]);

  // Sync external updates (e.g., AI edited the active file or snapshot restored)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  return (
    <div
      ref={hostRef}
      className="h-full w-full overflow-hidden"
      aria-label={`Code editor for ${filePath}`}
    />
  );
});
