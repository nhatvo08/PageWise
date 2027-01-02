"use client";

import { RangeSetBuilder, type Extension } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
  type DecorationSet,
  type ViewUpdate,
} from "@codemirror/view";

const CELL_MARKER_RE = /^\s*#\s*%%(.*)$/;

export interface PythonCellSlice {
  title: string;
  startLine: number;
  endLine: number;
  code: string;
}

export function extractPythonCellAtLine(docText: string, targetLine: number): PythonCellSlice | null {
  const lines = docText.split(/\r?\n/);
  const markers: Array<{ line: number; title: string }> = [];
  for (let i = 0; i < lines.length; i += 1) {
    const m = lines[i].match(CELL_MARKER_RE);
    if (m) markers.push({ line: i + 1, title: (m[1] || "").trim() });
  }
  if (markers.length === 0) return null;

  let startLine = 1;
  let title = "";
  let endLine = lines.length;

  for (let i = 0; i < markers.length; i += 1) {
    if (markers[i].line <= targetLine) {
      startLine = markers[i].line;
      title = markers[i].title;
      endLine = i + 1 < markers.length ? markers[i + 1].line - 1 : lines.length;
    } else {
      if (i === 0) {
        startLine = 1;
        endLine = markers[0].line - 1;
      }
      break;
    }
  }

  const code = lines.slice(startLine - 1, endLine).join("\n").trim();
  return { title, startLine, endLine, code };
}

class RunCellWidget extends WidgetType {
  constructor(
    private readonly lineNumber: number,
    private readonly onRunCell: (code: string, startLine: number) => void
  ) {
    super();
  }

  eq(other: RunCellWidget): boolean {
    return other.lineNumber === this.lineNumber;
  }

  toDOM(view: EditorView): HTMLElement {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "▶ Run Cell";
    btn.title = "Run this # %% cell (Shift+Enter)";
    btn.style.cssText =
      "margin-left:10px;padding:1px 7px;border-radius:999px;font-size:10px;font-weight:600;border:1px solid var(--border-subtle);background:var(--accent-soft);color:var(--accent);cursor:pointer;vertical-align:middle;";
    btn.onmousedown = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const slice = extractPythonCellAtLine(view.state.doc.toString(), this.lineNumber);
      if (slice?.code) {
        this.onRunCell(slice.code, slice.startLine);
      }
    };
    return btn;
  }
}

export function createPythonCellExtension(
  onRunCell: (code: string, startLine: number) => void
): Extension {
  function buildDecorations(view: EditorView): DecorationSet {
    const builder = new RangeSetBuilder<Decoration>();
    const { doc } = view.state;
    const first = doc.lineAt(view.viewport.from).number;
    const last = doc.lineAt(view.viewport.to).number;
    for (let ln = first; ln <= last; ln += 1) {
      const line = view.state.doc.line(ln);
      if (CELL_MARKER_RE.test(line.text)) {
        builder.add(
          line.from,
          line.from,
          Decoration.line({
            attributes: {
              style: "border-top: 1px dashed var(--border-subtle); padding-top: 2px;",
            },
          })
        );
        builder.add(
          line.to,
          line.to,
          Decoration.widget({
            widget: new RunCellWidget(ln, onRunCell),
            side: 1,
          })
        );
      }
    }
    return builder.finish();
  }

  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = buildDecorations(view);
      }
      update(update: ViewUpdate) {
        if (update.docChanged || update.viewportChanged) {
          this.decorations = buildDecorations(update.view);
        }
      }
    },
    {
      decorations: (v) => v.decorations,
    }
  );
}
