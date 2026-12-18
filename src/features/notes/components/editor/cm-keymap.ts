import {
  EditorSelection,
  Prec,
  type EditorState,
  type Extension,
  type Line,
} from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { isInsideCode } from "./cm-markdown-utils";

function hasSurroundingMarker(
  state: EditorState,
  from: number,
  to: number,
  before: string,
  after: string
): boolean {
  if (from < before.length) return false;
  if (to + after.length > state.doc.length) return false;
  return (
    state.sliceDoc(from - before.length, from) === before &&
    state.sliceDoc(to, to + after.length) === after
  );
}

/**
 * Smart wrap/unwrap for inline markers (`**`, `*`, `` ` ``, `$`, `~~`, `==`).
 * Never produces doubled markers like `****text****` and handles all cursors.
 */
export function toggleWrap(
  view: EditorView,
  before: string,
  after = before
): boolean {
  if (view.composing) return false;
  if (!before && !after) return false;

  let changed = false;
  const spec = view.state.changeByRange((range) => {
    const { from, to } = range;
    const selected = view.state.sliceDoc(from, to);

    // Selection already includes the surrounding markers, e.g. `**bold**`.
    if (
      selected.length >= before.length + after.length &&
      selected.startsWith(before) &&
      selected.endsWith(after)
    ) {
      changed = true;
      const inner = selected.slice(before.length, selected.length - after.length);
      return {
        changes: { from, to, insert: inner },
        range: EditorSelection.range(from, from + inner.length),
      };
    }

    const surrounded = hasSurroundingMarker(
      view.state,
      from,
      to,
      before,
      after
    );
    // Single-character markers must not steal one star from a `**bold**` pair.
    const partOfLongerMarker =
      before.length === 1 &&
      ((from >= before.length + 1 &&
        view.state.sliceDoc(from - before.length - 1, from - before.length) ===
          before) ||
        (to + after.length < view.state.doc.length &&
          view.state.sliceDoc(to + after.length, to + after.length + 1) ===
            after));

    if (surrounded && !partOfLongerMarker) {
      changed = true;
      return {
        changes: [
          { from: from - before.length, to: from, insert: "" },
          { from: to, to: to + after.length, insert: "" },
        ],
        range: EditorSelection.range(
          from - before.length,
          to - before.length
        ),
      };
    }

    changed = true;
    const insert = `${before}${selected}${after}`;
    return {
      changes: { from, to, insert },
      range: EditorSelection.range(
        from + before.length,
        to + before.length
      ),
    };
  });

  if (!changed) return false;
  view.dispatch(spec);
  view.focus();
  return true;
}

/** Insert/wrap a Markdown link. Selects the label or the URL for quick typing. */
export function insertMarkdownLink(view: EditorView): boolean {
  if (view.composing) return false;
  const spec = view.state.changeByRange((range) => {
    const selected = view.state.sliceDoc(range.from, range.to);
    if (selected) {
      const insert = `[${selected}](https://)`;
      const urlStart = range.from + selected.length + 3;
      return {
        changes: { from: range.from, to: range.to, insert },
        range: EditorSelection.range(urlStart, urlStart + 8),
      };
    }
    const insert = "[text](https://)";
    const labelStart = range.from + 1;
    return {
      changes: { from: range.from, to: range.to, insert },
      range: EditorSelection.range(labelStart, labelStart + 4),
    };
  });
  view.dispatch(spec);
  view.focus();
  return true;
}

type BlockKind = "heading" | "bullet" | "ordered" | "checklist" | "quote";

interface CurrentBlockPrefix {
  kind: BlockKind;
  prefix: string;
}

function detectBlockPrefix(rest: string): CurrentBlockPrefix | null {
  const heading = /^#{1,6}[ \t]+/.exec(rest);
  if (heading) return { kind: "heading", prefix: heading[0] };

  const quote = /^>[ \t]?/.exec(rest);
  if (quote) return { kind: "quote", prefix: quote[0] };

  const list = /^(?:([-*+])|(\d+)([.)]))[ \t]+(?:(\[[ xX]\])[ \t]*)?/.exec(
    rest
  );
  if (list) {
    if (list[4]) return { kind: "checklist", prefix: list[0] };
    if (list[1]) return { kind: "bullet", prefix: list[0] };
    return { kind: "ordered", prefix: list[0] };
  }
  return null;
}

function targetBlockKind(prefix: string): BlockKind {
  if (/^#{1,6}[ \t]+/.test(prefix)) return "heading";
  if (/^>/.test(prefix)) return "quote";
  if (/^[-*+][ \t]+\[[ xX]\][ \t]*/.test(prefix)) return "checklist";
  if (/^\d+[.)][ \t]+/.test(prefix)) return "ordered";
  return "bullet";
}

function selectedLines(state: EditorState): Line[] {
  const lines = new Map<number, Line>();
  for (const range of state.selection.ranges) {
    const start = state.doc.lineAt(range.from).number;
    const end = state.doc.lineAt(range.to).number;
    for (let n = start; n <= end; n++) lines.set(n, state.doc.line(n));
  }
  return Array.from(lines.values()).sort((a, b) => a.from - b.from);
}

/**
 * Toggle/convert a block-level prefix (heading, list, checklist, quote) on every
 * selected line without inserting spurious blank lines at the document start.
 */
export function toggleBlockPrefix(view: EditorView, targetPrefix: string): boolean {
  if (view.composing) return false;
  const targetKind = targetBlockKind(targetPrefix);
  const changes: Array<{ from: number; to: number; insert: string }> = [];

  for (const line of selectedLines(view.state)) {
    const indentMatch = /^[ \t]*/.exec(line.text);
    const indent = indentMatch ? indentMatch[0] : "";
    const rest = line.text.slice(indent.length);
    const current = detectBlockPrefix(rest);
    const start = line.from + indent.length;

    if (current && current.kind === targetKind) {
      changes.push({
        from: start,
        to: start + current.prefix.length,
        insert: "",
      });
    } else if (current) {
      changes.push({
        from: start,
        to: start + current.prefix.length,
        insert: targetPrefix,
      });
    } else {
      changes.push({ from: start, to: start, insert: targetPrefix });
    }
  }

  if (changes.length === 0) return false;
  view.dispatch({ changes });
  view.focus();
  return true;
}

interface ListLineInfo {
  indent: string;
  marker: string;
  separator: string;
  checkbox: string;
  rest: string;
  prefixEnd: number;
  ordered: boolean;
  task: boolean;
}

function parseListLine(text: string): ListLineInfo | null {
  const base = /^([ \t]*)([-*+]|\d+[.)])([ \t]+)(.*)$/.exec(text);
  if (!base) return null;

  const indent = base[1];
  const marker = base[2];
  const separator = base[3];
  let rest = base[4];
  let checkbox = "";
  let task = false;

  const taskMatch = /^(\[[ xX]\])([ \t]*)(.*)$/.exec(rest);
  if (taskMatch) {
    checkbox = taskMatch[1];
    rest = taskMatch[3];
    task = true;
  }

  const basePrefixLength = indent.length + marker.length + separator.length;
  const taskPrefixLength = task
    ? checkbox.length +
      (taskMatch ? taskMatch[2].length : 0)
    : 0;

  return {
    indent,
    marker,
    separator,
    checkbox,
    rest,
    prefixEnd: basePrefixLength + taskPrefixLength,
    ordered: /^\d+[.)]$/.test(marker),
    task,
  };
}

function nextListPrefix(info: ListLineInfo): string {
  if (info.task) {
    if (info.ordered) {
      const num = parseInt(info.marker, 10);
      const delimiter = info.marker.endsWith(")") ? ")" : ".";
      return `${info.indent}${num + 1}${delimiter}${info.separator}[ ] `;
    }
    return `${info.indent}${info.marker}${info.separator}[ ] `;
  }
  if (info.ordered) {
    const num = parseInt(info.marker, 10);
    const delimiter = info.marker.endsWith(")") ? ")" : ".";
    return `${info.indent}${num + 1}${delimiter}${info.separator}`;
  }
  return `${info.indent}${info.marker}${info.separator}`;
}

/** Continue bullet/ordered/checklist lines on Enter; exit on an empty item. */
export function smartListEnter(view: EditorView): boolean {
  if (view.composing) return false;
  const range = view.state.selection.main;
  if (!range.empty) return false;

  const line = view.state.doc.lineAt(range.from);
  const info = parseListLine(line.text);
  if (!info) return false;
  if (range.from < line.from + info.prefixEnd) return false;

  if (!info.rest.trim()) {
    // Empty item: leave the list by removing its marker.
    const from = line.from + info.indent.length;
    view.dispatch({
      changes: { from, to: line.from + info.prefixEnd, insert: "" },
      selection: { anchor: from },
    });
    view.focus();
    return true;
  }

  const insert = `\n${nextListPrefix(info)}`;
  view.dispatch({
    changes: { from: range.from, to: range.from, insert },
    selection: { anchor: range.from + insert.length },
  });
  view.focus();
  return true;
}

/** Indent / outdent list and checklist lines by two spaces. */
export function indentList(view: EditorView, direction: 1 | -1): boolean {
  if (view.composing) return false;
  const changes: Array<{ from: number; to: number; insert: string }> = [];
  let foundList = false;

  for (const line of selectedLines(view.state)) {
    if (!/^[ \t]*(?:[-*+]|\d+[.)])[ \t]+/.test(line.text)) continue;
    foundList = true;
    if (direction > 0) {
      changes.push({ from: line.from, to: line.from, insert: "  " });
    } else if (line.text.startsWith("\t")) {
      changes.push({ from: line.from, to: line.from + 1, insert: "" });
    } else if (line.text.startsWith("  ")) {
      changes.push({ from: line.from, to: line.from + 2, insert: "" });
    } else if (line.text.startsWith(" ")) {
      changes.push({ from: line.from, to: line.from + 1, insert: "" });
    }
  }

  if (!foundList || changes.length === 0) return false;
  view.dispatch({ changes });
  view.focus();
  return true;
}

const PAIR_OPENERS: Record<string, string> = {
  "`": "``",
};

/**
 * Smart auto-pairing for `[[`, `**`, backticks, and inline math. Disabled while
 * an IME composition is active so Vietnamese Telex/VNI input stays untouched.
 */
export function createObsidianInputHandlersExtension(): Extension {
  return EditorView.inputHandler.of((view, from, to, text) => {
    if (view.composing) return false;
    if (from !== to) return false;
    if (text.length !== 1) return false;
    if (isInsideCode(view.state, from)) return false;

    const doc = view.state.doc;
    const beforeChar = from > 0 ? doc.sliceString(from - 1, from) : "";
    const nextChar = from < doc.length ? doc.sliceString(from, from + 1) : "";
    const nextTwo = doc.sliceString(from, Math.min(doc.length, from + 2));
    const beforeTwo =
      from >= 2 ? doc.sliceString(from - 2, from) : "";
    const line = doc.lineAt(from);
    const atLineStart = from === line.from || /^\s*$/.test(line.text.slice(0, from - line.from));

    // Close auto-inserted pairs when the user types the matching closer.
    if (text === "]" && nextTwo === "]]") {
      view.dispatch({ selection: { anchor: from + 2 } });
      return true;
    }
    if (text === "*" && nextTwo === "**") {
      view.dispatch({ selection: { anchor: from + 2 } });
      return true;
    }
    if (text === "*" && nextChar === "*") {
      view.dispatch({ selection: { anchor: from + 1 } });
      return true;
    }
    if (text === "`" && nextChar === "`") {
      view.dispatch({ selection: { anchor: from + 1 } });
      return true;
    }
    if (text === "$" && nextChar === "$") {
      view.dispatch({ selection: { anchor: from + 1 } });
      return true;
    }

    // `[[` -> `[[]]` with the cursor between the inner brackets.
    if (text === "[" && beforeChar === "[" && nextChar !== "]") {
      view.dispatch({
        changes: { from, to: from, insert: "[]" },
        selection: { anchor: from + 1 },
      });
      return true;
    }

    // Complete an opening `**` with a matching closing pair: `**|**`.
    if (text === "*" && beforeChar === "*" && nextChar !== "*") {
      if (beforeTwo === "**") return false;
      view.dispatch({
        changes: { from, to: from, insert: "***" },
        selection: { anchor: from + 1 },
      });
      return true;
    }

    // Avoid hijacking ``` / fenced code at the beginning of a line.
    if (text === "`" && !atLineStart && nextChar !== "`") {
      view.dispatch({
        changes: { from, to: from, insert: PAIR_OPENERS["`"] },
        selection: { anchor: from + 1 },
      });
      return true;
    }

    if (text === "$" && !atLineStart && nextChar !== "$") {
      view.dispatch({
        changes: { from, to: from, insert: "$$" },
        selection: { anchor: from + 1 },
      });
      return true;
    }

    return false;
  });
}

export function createObsidianKeymapExtension(): Extension {
  return [
    Prec.high(
      keymap.of([
        { key: "Mod-b", run: (view) => toggleWrap(view, "**") },
        { key: "Mod-i", run: (view) => toggleWrap(view, "*") },
        { key: "Mod-e", run: (view) => toggleWrap(view, "`") },
        { key: "Mod-k", run: insertMarkdownLink },
        { key: "Mod-Shift-x", run: (view) => toggleWrap(view, "~~") },
        { key: "Mod-Shift-m", run: (view) => toggleWrap(view, "$") },
        {
          key: "Mod-Shift-7",
          run: (view) => toggleBlockPrefix(view, "1. "),
        },
        {
          key: "Mod-Shift-8",
          run: (view) => toggleBlockPrefix(view, "- "),
        },
        {
          key: "Mod-Shift-9",
          run: (view) => toggleBlockPrefix(view, "- [ ] "),
        },
        { key: "Enter", run: smartListEnter },
        { key: "Tab", run: (view) => indentList(view, 1) },
        {
          key: "Shift-Tab",
          run: (view) => indentList(view, -1),
        },
      ])
    ),
    createObsidianInputHandlersExtension(),
  ];
}
