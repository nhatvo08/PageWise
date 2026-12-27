"use client";

import React, { useEffect, useRef, useState } from "react";
import { EditorState, Transaction, Compartment } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, highlightActiveLine } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { searchKeymap, openSearchPanel, gotoLine, highlightSelectionMatches } from "@codemirror/search";
import { javascript } from "@codemirror/lang-javascript";
import { html } from "@codemirror/lang-html";
import { markdown } from "@codemirror/lang-markdown";
import { bracketMatching, foldGutter, syntaxHighlighting, defaultHighlightStyle } from "@codemirror/language";
import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { Bold, Italic, Link2, List, ListChecks, Search, WrapText, Heading2, Table2 } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { Tool, ToolRow } from "./ArtifactControls";
import type { ArtifactKind } from "../schemas";

interface ArtifactCodeEditorProps {
  value: string;
  language?: string;
  locale?: Locale;
  kind: ArtifactKind;
  readOnly?: boolean;
  onChange: (nextValue: string) => void;
  onSaveShortcut?: () => void;
}

const editorTheme = EditorView.theme({
  "&": {
    height: "100%",
    fontSize: "12.5px",
    backgroundColor: "var(--bg-primary)",
    color: "var(--text-primary)",
  },
  ".cm-scroller": {
    overflow: "auto",
    fontFamily: "var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace)",
    lineHeight: "1.6",
  },
  ".cm-content": {
    padding: "12px 8px",
    caretColor: "var(--accent)",
  },
  ".cm-gutters": {
    backgroundColor: "var(--bg-secondary)",
    color: "var(--text-muted)",
    borderRight: "1px solid var(--border-subtle)",
    userSelect: "none",
  },
  ".cm-activeLineGutter, .cm-activeLine": {
    backgroundColor: "color-mix(in srgb, var(--accent) 8%, transparent)",
  },
  "&.cm-focused": {
    outline: "none",
  },
  ".cm-selectionBackground, ::selection": {
    backgroundColor: "color-mix(in srgb, var(--accent) 24%, transparent)",
  },
});

export const ArtifactCodeEditor = React.memo(function ArtifactCodeEditor({
  value,
  locale = "vi",
  language = "",
  kind,
  readOnly = false,
  onChange,
  onSaveShortcut,
}: ArtifactCodeEditorProps) {
  const t = translations[locale];
  const rich = kind === "docx" && /^\s*<article[ >]/i.test(value);
  const [wrap, setWrap] = useState(true);
  const [wrapping] = useState(() => new Compartment());
  const [position, setPosition] = useState([1, 1]);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onSaveRef = useRef(onSaveShortcut);
  const valueRef = useRef(value);
  onChangeRef.current = onChange;
  onSaveRef.current = onSaveShortcut;
  valueRef.current = value;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const extensions = [
      lineNumbers(),
      highlightActiveLine(),
      history(),
      highlightSelectionMatches(),
      wrapping.of(EditorView.lineWrapping),
      bracketMatching(),
      closeBrackets(),
      foldGutter(),
      syntaxHighlighting(defaultHighlightStyle),
      editorTheme,
      keymap.of([
        {
          key: "Mod-s",
          run: () => {
            onSaveRef.current?.();
            return true;
          },
        },
        ...closeBracketsKeymap,
        indentWithTab,
        ...defaultKeymap,
        ...historyKeymap,
        ...searchKeymap,
      ]),
      EditorState.readOnly.of(readOnly),
      EditorView.updateListener.of((update) => {
        if (update.docChanged || update.selectionSet) {
          const cursor = update.state.selection.main.head;
          const line = update.state.doc.lineAt(cursor);
          setPosition([line.number, cursor - line.from + 1]);
        }
        if (update.docChanged && update.transactions.some(tr => tr.annotation(Transaction.addToHistory) !== false)) {
          onChangeRef.current(update.state.doc.toString());
        }
      }),
    ];

    if (kind === "markdown" || (kind === "docx" && !rich)) {
      extensions.push(markdown());
    } else if (rich || kind === "html" || kind === "svg" || kind === "xml") {
      extensions.push(html());
    } else if (kind === "react" || (kind === "code" && /^(js|ts|javascript|typescript|mjs|cjs)$/i.test(language))) {
      extensions.push(javascript({ jsx: kind === "react", typescript: /^(ts|tsx|typescript)$/i.test(language) }));
    } else if (["json","chart","flashcards","xlsx","pptx","whiteboard"].includes(kind)) {
      extensions.push(javascript());
    }

    const state = EditorState.create({
      doc: valueRef.current,
      extensions,
    });

    const view = new EditorView({ state, parent: host });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // Recreate editor only when kind or readOnly changes; external value updates are synced below.
  }, [kind, language, readOnly, wrapping, rich]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value.replace(/\r\n?/g, "\n")) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
        annotations: Transaction.addToHistory.of(false),
        selection: { anchor: Math.min(view.state.selection.main.head, value.replace(/\r\n?/g, "\n").length) },
      });
    }
  }, [value]);

  useEffect(() => {
    viewRef.current?.dispatch({ effects: wrapping.reconfigure(wrap ? EditorView.lineWrapping : []) });
  }, [wrap, wrapping, kind, language, readOnly]);

  const insert = (left: string, right = "", fallback = "") => {
    const view = viewRef.current;
    if (!view || readOnly) return;
    const { from, to } = view.state.selection.main;
    const text = view.state.sliceDoc(from, to) || fallback;
    const anchor = from + left.length;
    view.focus();
    view.dispatch({
      changes: { from, to, insert: left + text + right },
      selection: { anchor, head: anchor + text.length }, scrollIntoView: true,
    });
  };

  return <div className="flex h-full min-w-0 flex-col">
    <ToolRow>
      {!readOnly && !rich && (kind === "docx" || kind === "markdown") && <>
        <Tool title={t.studioHeading} onClick={() => insert("## ")}><Heading2/></Tool>
        <Tool title={t.studioBold} onClick={() => insert("**","**")}><Bold/></Tool>
        <Tool title={t.studioItalic} onClick={() => insert("*","*")}><Italic/></Tool>
        <Tool title={t.studioLink} onClick={() => insert("[", "](https://)")}><Link2/></Tool>
        <Tool title={t.studioList} onClick={() => insert("- ")}><List/></Tool>
        <Tool title={t.studioChecklist} onClick={() => insert("- [ ] ")}><ListChecks/></Tool>
        <Tool title={t.studioTable} onClick={() => insert("\n| A | B |\n|---|---|\n| ", " |  |\n")}><Table2/></Tool>
      </>}
      {!readOnly && kind === "latex" && <>
        <Tool title={t.studioFraction} onClick={() => insert("\\frac{","}{b}", "a")}>a⁄b</Tool>
        <Tool title={t.studioRoot} onClick={() => insert("\\sqrt{","}", "x")}>√x</Tool>
        <Tool title={t.studioTotal} onClick={() => insert("\\sum_{i=1}^{n} ","","x_i")}>∑</Tool>
        <Tool title={t.studioIntegral} onClick={() => insert("\\int_{a}^{b} ","\\,dx","f(x)")}>∫</Tool>
        <Tool title={t.studioMatrix} onClick={() => insert("\\begin{pmatrix} "," \\end{pmatrix}", "a & b \\\\ c & d")}>[ ]</Tool>
      </>}
      <Tool title={t.studioSearch} onClick={() => viewRef.current && openSearchPanel(viewRef.current)}><Search/></Tool>
      <Tool title={t.studioWrap} aria-pressed={wrap} onClick={() => setWrap(!wrap)}><WrapText/></Tool>
      <span className="ml-auto font-mono text-[10px] opacity-70">{value.length.toLocaleString(locale)} {t.studioChars}</span>
      <Tool title={t.studioGoLine} onClick={() => viewRef.current && gotoLine(viewRef.current)}>{position.join(":")}</Tool>
    </ToolRow>
    <div ref={hostRef} className="min-h-0 flex-1 overflow-hidden" />
  </div>;
});
