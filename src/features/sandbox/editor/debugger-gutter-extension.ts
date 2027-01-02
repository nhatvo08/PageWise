"use client";

import { RangeSet, RangeSetBuilder, StateEffect, StateField, type Extension } from "@codemirror/state";
import { Decoration, EditorView, GutterMarker, gutter } from "@codemirror/view";

export const setBreakpointsEffect = StateEffect.define<number[]>();
export const setDebugActiveLineEffect = StateEffect.define<number | null>();

class BreakpointMarker extends GutterMarker {
  toDOM(): HTMLElement {
    const dot = document.createElement("span");
    dot.textContent = "●";
    dot.style.cssText =
      "color:#ef4444;font-size:11px;line-height:1;display:inline-block;padding-left:3px;cursor:pointer;";
    return dot;
  }
}

const bpMarker = new BreakpointMarker();

const breakpointField = StateField.define<RangeSet<GutterMarker>>({
  create: () => RangeSet.empty,
  update(set, tr) {
    let next = set.map(tr.changes);
    for (const eff of tr.effects) {
      if (eff.is(setBreakpointsEffect)) {
        const builder = new RangeSetBuilder<GutterMarker>();
        const uniqueSorted = Array.from(new Set(eff.value))
          .filter((n) => n >= 1 && n <= tr.state.doc.lines)
          .sort((a, b) => a - b);
        for (const ln of uniqueSorted) {
          const line = tr.state.doc.line(ln);
          builder.add(line.from, line.from, bpMarker);
        }
        next = builder.finish();
      }
    }
    return next;
  },
});

const activeDebugLineField = StateField.define<RangeSet<Decoration>>({
  create: () => RangeSet.empty,
  update(set, tr) {
    let next = set.map(tr.changes);
    for (const eff of tr.effects) {
      if (eff.is(setDebugActiveLineEffect)) {
        const ln = eff.value;
        if (!ln || ln < 1 || ln > tr.state.doc.lines) {
          next = RangeSet.empty;
        } else {
          const line = tr.state.doc.line(ln);
          next = Decoration.set([
            Decoration.line({
              attributes: {
                style:
                  "background-color: rgba(245, 158, 11, 0.22); box-shadow: inset 3px 0 0 #f59e0b;",
              },
            }).range(line.from),
          ]);
        }
      }
    }
    return next;
  },
  provide: (f) => EditorView.decorations.from(f),
});

export function createDebuggerGutterExtension(
  onToggleBreakpoint: (lineNumber: number) => void
): Extension[] {
  return [
    breakpointField,
    activeDebugLineField,
    gutter({
      class: "cm-pw-bp-gutter",
      markers: (v) => v.state.field(breakpointField),
      initialSpacer: () => bpMarker,
      domEventHandlers: {
        mousedown(view, line) {
          const ln = view.state.doc.lineAt(line.from).number;
          onToggleBreakpoint(ln);
          return true;
        },
      },
    }),
  ];
}
