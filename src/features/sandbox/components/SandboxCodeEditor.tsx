"use client";

import React, { useEffect, useRef } from "react";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, highlightActiveLine } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { javascript } from "@codemirror/lang-javascript";
import { html } from "@codemirror/lang-html";
import { markdown } from "@codemirror/lang-markdown";
import { syntaxHighlighting, defaultHighlightStyle, StreamLanguage } from "@codemirror/language";

const PY_KEYWORDS = new Set([
  "and", "as", "assert", "async", "await", "break", "class", "continue", "def",
  "del", "elif", "else", "except", "finally", "for", "from", "global", "if",
  "import", "in", "is", "lambda", "nonlocal", "not", "or", "pass", "raise",
  "return", "try", "while", "with", "yield", "match", "case",
]);
const PY_ATOMS = new Set(["True", "False", "None", "self", "cls"]);
const PY_BUILTINS = new Set([
  "print", "len", "range", "dict", "list", "set", "tuple", "str", "int", "float",
  "bool", "open", "sum", "min", "max", "abs", "round", "sorted", "enumerate",
  "zip", "map", "filter", "isinstance", "type", "super", "Exception", "ValueError",
]);

const pythonStreamLang = StreamLanguage.define({
  token(stream) {
    if (stream.eatSpace()) return null;
    if (stream.match("#")) { stream.skipToEnd(); return "comment"; }
    if (stream.match(/^("""|''')/)) {
      const q = stream.current();
      while (!stream.eol() && !stream.match(q)) stream.next();
      return "string";
    }
    if (stream.match(/^[furbFURB]{0,2}"([^"\\]|\\.)*"?/) || stream.match(/^[furbFURB]{0,2}'([^'\\]|\\.)*'?/)) {
      return "string";
    }
    if (stream.match(/^@\w+/)) return "meta";
    if (stream.match(/^0[xXbBoO][\da-fA-F_]+/) || stream.match(/^\d[\d_]*(\.[\d_]*)?([eE][+-]?\d+)?/)) {
      return "number";
    }
    if (stream.match(/^[A-Za-z_]\w*/)) {
      const word = stream.current();
      if (PY_KEYWORDS.has(word)) return "keyword";
      if (PY_ATOMS.has(word)) return "atom";
      if (PY_BUILTINS.has(word)) return "variableName.standard";
      return "variableName";
    }
    if (stream.match(/^[+\-*/%=<>!&|^~:@]+/)) return "operator";
    stream.next();
    return null;
  },
});

const SQL_KEYWORDS = new Set([
  "SELECT", "FROM", "WHERE", "GROUP", "BY", "ORDER", "LIMIT", "OFFSET", "JOIN",
  "LEFT", "RIGHT", "INNER", "OUTER", "ON", "AS", "AND", "OR", "NOT", "IN", "IS",
  "NULL", "CREATE", "TABLE", "INSERT", "INTO", "VALUES", "UPDATE", "SET", "DELETE",
  "DISTINCT", "HAVING", "UNION", "ALL", "CASE", "WHEN", "THEN", "ELSE", "END",
  "ASC", "DESC", "COUNT", "SUM", "AVG", "MIN", "MAX", "ROUND", "WITH",
]);

const sqlStreamLang = StreamLanguage.define({
  token(stream) {
    if (stream.eatSpace()) return null;
    if (stream.match("--")) { stream.skipToEnd(); return "comment"; }
    if (stream.match(/^'([^']|'')*'/) || stream.match(/^"([^"]|"")*"/)) return "string";
    if (stream.match(/^\d+(\.\d+)?/)) return "number";
    if (stream.match(/^[A-Za-z_]\w*/)) {
      return SQL_KEYWORDS.has(stream.current().toUpperCase()) ? "keyword" : "variableName";
    }
    stream.next();
    return null;
  },
});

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
  if (ext === "py") {
    return pythonStreamLang;
  }
  if (ext === "sql") {
    return sqlStreamLang;
  }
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
  const initialValueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const onRunRef = useRef(onRunShortcut);
  const onSaveRef = useRef(onSaveShortcut);
  initialValueRef.current = value;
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
      doc: initialValueRef.current,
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
