import { EditorView } from "@codemirror/view";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags } from "@lezer/highlight";

export const obsidianCmTheme = EditorView.theme({
  "&": {
    backgroundColor: "var(--bg-primary)",
    color: "var(--text-primary)",
    fontSize: "14px",
    height: "100%",
  },
  ".cm-scroller": {
    fontFamily: "var(--font-sans, ui-sans-serif, system-ui, sans-serif)",
    lineHeight: "1.7",
    padding: "16px 20px 64px 20px",
    overflow: "auto",
  },
  "&.cm-source-mode .cm-scroller": {
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
    fontSize: "13.5px",
  },
  ".cm-content": {
    caretColor: "var(--accent)",
    maxWidth: "820px",
    margin: "0 auto",
  },
  ".cm-line": {
    padding: "1px 0",
  },
  "&.cm-focused": {
    outline: "none",
  },
  ".cm-cursor, .cm-dropCursor": {
    borderLeftColor: "var(--accent)",
    borderLeftWidth: "2px",
  },
  ".cm-selectionBackground, ::selection": {
    backgroundColor: "var(--accent-soft) !important",
  },
  ".cm-activeLine": {
    backgroundColor: "color-mix(in srgb, var(--bg-secondary) 55%, transparent)",
    borderRadius: "4px",
  },
  ".cm-gutters": {
    backgroundColor: "transparent",
    border: "none",
    color: "var(--text-muted)",
  },
  ".cm-foldGutter .cm-gutterElement": {
    padding: "0 4px",
    cursor: "pointer",
    opacity: "0.45",
  },
  ".cm-foldGutter .cm-gutterElement:hover": {
    opacity: "1",
    color: "var(--accent)",
  },
  // Live Preview Decorations
  ".cm-obs-h1": {
    fontSize: "1.65em",
    fontWeight: "700",
    lineHeight: "1.3",
    letterSpacing: "-0.02em",
    color: "var(--text-primary)",
  },
  ".cm-obs-h2": {
    fontSize: "1.35em",
    fontWeight: "700",
    lineHeight: "1.35",
    letterSpacing: "-0.015em",
    color: "var(--text-primary)",
  },
  ".cm-obs-h3": {
    fontSize: "1.15em",
    fontWeight: "650",
    lineHeight: "1.4",
    color: "var(--text-primary)",
  },
  ".cm-obs-h4": {
    fontSize: "1.03em",
    fontWeight: "600",
    color: "var(--text-primary)",
  },
  ".cm-obs-bold": {
    fontWeight: "700",
  },
  ".cm-obs-italic": {
    fontStyle: "italic",
  },
  ".cm-obs-strike": {
    textDecoration: "line-through",
    opacity: "0.65",
  },
  ".cm-obs-code": {
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
    fontSize: "0.9em",
    backgroundColor: "var(--bg-secondary)",
    borderRadius: "4px",
    padding: "1px 5px",
  },
  ".cm-obs-math": {
    fontSize: "1.04em",
    padding: "0 2px",
  },
  ".cm-obs-math-display": {
    display: "block",
    overflowX: "auto",
    padding: "6px 0",
    textAlign: "center",
  },
  ".cm-obs-math-error": {
    color: "var(--danger)",
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
    fontSize: "0.9em",
  },
  ".cm-obs-markdown-link": {
    color: "var(--accent)",
    textDecoration: "underline",
    textUnderlineOffset: "3px",
    cursor: "pointer",
  },
  ".cm-obs-highlight": {
    backgroundColor: "color-mix(in srgb, #fde047 42%, transparent)",
    borderRadius: "3px",
    padding: "0 2px",
  },
  ".cm-obs-wikilink": {
    color: "var(--accent)",
    textDecoration: "underline",
    textUnderlineOffset: "3px",
    fontWeight: "500",
    cursor: "pointer",
  },
  ".cm-obs-wikilink-ghost": {
    color: "var(--text-muted)",
    textDecoration: "underline dashed",
    textUnderlineOffset: "3px",
    cursor: "pointer",
  },
  ".cm-obs-doclink": {
    backgroundColor: "var(--bg-secondary)",
    border: "1px solid var(--border-strong)",
    color: "var(--accent)",
    borderRadius: "6px",
    padding: "0px 6px",
    fontSize: "0.88em",
    fontWeight: "600",
    cursor: "pointer",
  },
  ".cm-obs-unitlink": {
    backgroundColor: "var(--accent-soft)",
    color: "var(--accent)",
    borderRadius: "6px",
    padding: "0px 6px",
    fontSize: "0.88em",
    fontWeight: "600",
    cursor: "pointer",
  },
  ".cm-obs-tag": {
    backgroundColor: "var(--accent-soft)",
    color: "var(--accent)",
    borderRadius: "9999px",
    padding: "0px 7px",
    fontSize: "0.86em",
    fontWeight: "500",
    cursor: "pointer",
  },
  ".cm-obs-quote": {
    borderLeft: "3px solid var(--border-strong)",
    paddingLeft: "10px",
    color: "var(--text-secondary)",
  },
  ".cm-obs-callout": {
    borderLeft: "3px solid var(--accent)",
    backgroundColor: "var(--accent-soft)",
    paddingLeft: "10px",
    borderRadius: "0 6px 6px 0",
    fontWeight: "600",
    color: "var(--accent)",
  },
  ".cm-obs-checkbox": {
    verticalAlign: "middle",
    marginRight: "6px",
    cursor: "pointer",
    accentColor: "var(--accent)",
    width: "14px",
    height: "14px",
  },
  ".cm-obs-hr": {
    display: "inline-block",
    width: "100%",
    height: "1px",
    backgroundColor: "var(--border-strong)",
    verticalAlign: "middle",
    margin: "6px 0",
  },
  ".cm-obs-image-wrap": {
    display: "inline-block",
    margin: "6px 0",
    maxWidth: "100%",
  },
  ".cm-obs-image": {
    display: "block",
    maxWidth: "100%",
    maxHeight: "420px",
    borderRadius: "10px",
    border: "1px solid var(--border-subtle)",
    objectFit: "contain",
    backgroundColor: "var(--bg-secondary)",
  },
  ".cm-obs-mermaid-react-host": {
    display: "block",
    lineHeight: "1.4",
    whiteSpace: "normal",
    fontFamily: "var(--font-sans, ui-sans-serif, system-ui, sans-serif)",
  },
  // Autocomplete tooltip
  ".cm-tooltip": {
    backgroundColor: "var(--bg-elevated)",
    border: "1px solid var(--border-strong)",
    borderRadius: "10px",
    boxShadow: "0 10px 30px rgba(0, 0, 0, 0.14)",
    overflow: "hidden",
    zIndex: "60",
  },
  ".cm-tooltip-autocomplete > ul": {
    fontFamily: "var(--font-sans, ui-sans-serif, system-ui, sans-serif)",
    fontSize: "12.5px",
    maxHeight: "260px",
    padding: "4px",
  },
  ".cm-tooltip-autocomplete > ul > li": {
    borderRadius: "6px",
    padding: "5px 9px",
    color: "var(--text-primary)",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
  },
  ".cm-tooltip-autocomplete > ul > li[aria-selected]": {
    backgroundColor: "var(--accent-soft)",
    color: "var(--accent)",
  },
  ".cm-completionDetail": {
    fontSize: "11px",
    color: "var(--text-muted)",
    fontStyle: "normal",
    marginLeft: "auto",
  },
  ".cm-placeholder": {
    color: "var(--text-muted)",
    fontStyle: "italic",
  },
});

const markdownHighlightStyle = HighlightStyle.define([
  { tag: tags.heading1, fontWeight: "700", color: "var(--text-primary)" },
  { tag: tags.heading2, fontWeight: "700", color: "var(--text-primary)" },
  { tag: tags.heading3, fontWeight: "650", color: "var(--text-primary)" },
  { tag: tags.strong, fontWeight: "700" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.strikethrough, textDecoration: "line-through", opacity: "0.7" },
  { tag: tags.link, color: "var(--accent)" },
  { tag: tags.url, color: "var(--accent)", textDecoration: "underline" },
  {
    tag: tags.monospace,
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
    color: "var(--accent)",
  },
  { tag: tags.quote, color: "var(--text-secondary)" },
  { tag: tags.meta, color: "var(--text-muted)" },
  { tag: tags.processingInstruction, color: "var(--text-muted)" },
]);

export const obsidianSyntaxHighlighting = syntaxHighlighting(
  markdownHighlightStyle
);
