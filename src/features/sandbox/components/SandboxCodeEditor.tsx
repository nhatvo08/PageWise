"use client";

import React, { useEffect, useRef } from "react";
import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { html } from "@codemirror/lang-html";
import { javascript } from "@codemirror/lang-javascript";
import { markdown } from "@codemirror/lang-markdown";
import { python } from "@codemirror/lang-python";
import {
  bracketMatching,
  defaultHighlightStyle,
  foldGutter,
  foldKeymap,
  indentOnInput,
  StreamLanguage,
  syntaxHighlighting,
} from "@codemirror/language";
import { lintGutter } from "@codemirror/lint";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import { Annotation, EditorState, Transaction } from "@codemirror/state";
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import {
  createDebuggerGutterExtension,
  setBreakpointsEffect,
  setDebugActiveLineEffect,
} from "../editor/debugger-gutter-extension";
import {
  createPythonCellExtension,
  extractPythonCellAtLine,
} from "../editor/python-cell-extension";
import { createPythonLspExtensions } from "../editor/python-lsp-extensions";

const externalChange = Annotation.define<boolean>();
const EMPTY_BREAKPOINTS: number[] = [];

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
    if (stream.match("--")) {
      stream.skipToEnd();
      return "comment";
    }
    if (stream.match(/^'([^']|'')*'/) || stream.match(/^"([^"]|"")*"/)) return "string";
    if (stream.match(/^\d+(\.\d+)?/)) return "number";
    if (stream.match(/^[A-Za-z_]\w*/)) {
      return SQL_KEYWORDS.has(stream.current().toUpperCase()) ? "keyword" : "variableName";
    }
    stream.next();
    return null;
  },
});

export interface SandboxCodeEditorProps {
  value: string;
  filePath: string;
  sessionId?: string | null;
  projectId?: string | null;
  pythonLspEnabled?: boolean;
  breakpoints?: number[];
  activeDebugLine?: number | null;
  isDark?: boolean;
  readOnly?: boolean;
  minHeight?: string;
  onChange: (next: string) => void;
  onRunShortcut?: () => void;
  onRunSelectionOrCell?: (snippet: string) => void;
  onSaveShortcut?: () => void;
  onFormatShortcut?: () => void;
  onToggleBreakpoint?: (lineNumber: number) => void;
  onCursorChange?: (pos: { line: number; col: number }) => void;
}

function getLanguageExtension(filePath: string) {
  const ext = filePath.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "py") return python();
  if (ext === "sql") return sqlStreamLang;
  if (["js", "mjs", "cjs", "jsx"].includes(ext)) return javascript({ jsx: ext === "jsx" });
  if (["ts", "mts", "tsx"].includes(ext)) return javascript({ typescript: true, jsx: ext === "tsx" });
  if (["html", "htm", "svg", "xml"].includes(ext)) return html();
  if (["md", "markdown"].includes(ext)) return markdown();
  return [];
}

export const SandboxCodeEditor = React.memo(function SandboxCodeEditor({
  value,
  filePath,
  sessionId = null,
  projectId = null,
  pythonLspEnabled = false,
  breakpoints = EMPTY_BREAKPOINTS,
  activeDebugLine = null,
  isDark = false,
  readOnly = false,
  minHeight = "0px",
  onChange,
  onRunShortcut,
  onRunSelectionOrCell,
  onSaveShortcut,
  onFormatShortcut,
  onToggleBreakpoint,
  onCursorChange,
}: SandboxCodeEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const initialValueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const onRunRef = useRef(onRunShortcut);
  const onRunSelRef = useRef(onRunSelectionOrCell);
  const onSaveRef = useRef(onSaveShortcut);
  const onFormatRef = useRef(onFormatShortcut);
  const onBpRef = useRef(onToggleBreakpoint);
  const onCursorRef = useRef(onCursorChange);
  const bpRef = useRef(breakpoints);
  const dbgLineRef = useRef(activeDebugLine);

  initialValueRef.current = value;
  onChangeRef.current = onChange;
  onRunRef.current = onRunShortcut;
  onRunSelRef.current = onRunSelectionOrCell;
  onSaveRef.current = onSaveShortcut;
  onFormatRef.current = onFormatShortcut;
  onBpRef.current = onToggleBreakpoint;
  onCursorRef.current = onCursorChange;
  bpRef.current = breakpoints;
  dbgLineRef.current = activeDebugLine;

  const isPythonFile = filePath.toLowerCase().endsWith(".py");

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
        ".cm-scroller": { overflow: "auto", lineHeight: "1.62" },
        ".cm-content": { padding: "8px 0" },
        ".cm-gutters": {
          backgroundColor: "var(--bg-secondary)",
          color: "var(--text-muted)",
          borderRight: "1px solid var(--border-subtle)",
        },
        ".cm-pw-bp-gutter": { width: "16px", cursor: "pointer" },
        ".cm-activeLine": {
          backgroundColor: isDark ? "rgba(255,255,255,0.045)" : "rgba(0,0,0,0.03)",
        },
        ".cm-activeLineGutter": {
          backgroundColor: isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.05)",
        },
        "&.cm-focused .cm-cursor": { borderLeftColor: "var(--accent)" },
        ".cm-tooltip-autocomplete": {
          backgroundColor: "var(--bg-elevated)",
          border: "1px solid var(--border-subtle)",
          borderRadius: "8px",
          overflow: "hidden",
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
        key: "Shift-Enter",
        run: (view) => {
          if (!isPythonFile || !onRunSelRef.current) return false;
          const sel = view.state.selection.main;
          if (!sel.empty) {
            const snippet = view.state.sliceDoc(sel.from, sel.to).trim();
            if (snippet) {
              onRunSelRef.current(snippet);
              return true;
            }
          }
          if (isPythonFile) {
            const lineNum = view.state.doc.lineAt(sel.head).number;
            const cell = extractPythonCellAtLine(view.state.doc.toString(), lineNum);
            if (cell?.code) {
              onRunSelRef.current(cell.code);
              return true;
            }
            const curLine = view.state.doc.line(lineNum).text.trim();
            if (curLine) {
              onRunSelRef.current(curLine);
              return true;
            }
          }
          return false;
        },
      },
      {
        key: "Mod-s",
        run: () => {
          onSaveRef.current?.();
          return true;
        },
      },
      {
        key: "Shift-Alt-f",
        run: () => {
          onFormatRef.current?.();
          return true;
        },
      },
    ]);

    const extensions = [
      ...(isPythonFile && !readOnly
        ? createDebuggerGutterExtension((ln) => onBpRef.current?.(ln))
        : []),
      lineNumbers(),
      highlightActiveLineGutter(),
      foldGutter(),
      drawSelection(),
      EditorState.allowMultipleSelections.of(true),
      indentOnInput(),
      bracketMatching(),
      closeBrackets(),
      highlightActiveLine(),
      highlightSelectionMatches(),
      history(),
      syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
      getLanguageExtension(filePath),
      ...(isPythonFile && !readOnly
        ? [
            lintGutter(),
            ...createPythonLspExtensions({
              sessionId,
              projectId,
              filePath,
              enabled: pythonLspEnabled,
            }),
            createPythonCellExtension((code) => onRunSelRef.current?.(code)),
          ]
        : []),
      customKeys,
      keymap.of([
        ...closeBracketsKeymap,
        ...defaultKeymap,
        ...searchKeymap,
        ...historyKeymap,
        ...foldKeymap,
        indentWithTab,
      ]),
      EditorState.readOnly.of(readOnly),
      EditorView.updateListener.of((update) => {
        if (update.docChanged && !update.transactions.some((tr) => tr.annotation(externalChange))) {
          onChangeRef.current(update.state.doc.toString());
        }
        if (update.selectionSet && onCursorRef.current) {
          const head = update.state.selection.main.head;
          const lineObj = update.state.doc.lineAt(head);
          onCursorRef.current({ line: lineObj.number, col: head - lineObj.from + 1 });
        }
      }),
      theme,
    ];

    const state = EditorState.create({ doc: initialValueRef.current, extensions });
    const view = new EditorView({ state, parent: host });
    viewRef.current = view;

    if (isPythonFile && !readOnly) {
      view.dispatch({
        effects: [
          setBreakpointsEffect.of(bpRef.current),
          setDebugActiveLineEffect.of(dbgLineRef.current),
        ],
      });
    }

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, [filePath, isDark, readOnly, minHeight, isPythonFile, sessionId, projectId, pythonLspEnabled]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
        annotations: [externalChange.of(true), Transaction.addToHistory.of(false)],
      });
    }
  }, [value]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || !isPythonFile || readOnly) return;
    view.dispatch({ effects: setBreakpointsEffect.of(breakpoints) });
  }, [breakpoints, isPythonFile, readOnly]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || !isPythonFile || readOnly) return;
    view.dispatch({ effects: setDebugActiveLineEffect.of(activeDebugLine) });
    if (activeDebugLine && activeDebugLine >= 1 && activeDebugLine <= view.state.doc.lines) {
      const line = view.state.doc.line(activeDebugLine);
      view.dispatch({ effects: EditorView.scrollIntoView(line.from, { y: "center" }) });
    }
  }, [activeDebugLine, isPythonFile, readOnly]);

  return (
    <div
      ref={hostRef}
      className="h-full w-full overflow-hidden"
      aria-label={`Code editor for ${filePath}`}
    />
  );
});
