import { RangeSetBuilder } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView } from "@codemirror/view";
import type React from "react";
import type { LivePreviewCallbacks } from "./cm-live-preview-widgets";
import {
  decorateEmphasis,
  decorateInlineCodeAndMath,
  decorateInlineTags,
  decorateLinePrefix,
  decorateMediaAndLinks,
  decorateWikilinks,
  type DecoItem,
  type LineDecoContext,
} from "./live-decorationsHelpers";

function collectVisibleLineNumbers(view: EditorView): number[] {
  const doc = view.state.doc;
  const visibleLineSet = new Set<number>();
  for (const range of view.visibleRanges) {
    const fromLine = doc.lineAt(range.from).number;
    const toLine = doc.lineAt(range.to).number;
    for (let n = fromLine; n <= toLine; n++) visibleLineSet.add(n);
  }
  return Array.from(visibleLineSet).sort((a, b) => a - b);
}

export function buildLiveDecorations(
  view: EditorView,
  callbacksRef: React.MutableRefObject<LivePreviewCallbacks>,
  fenceLines: Set<number>
): DecorationSet {
  const state = view.state;
  const doc = state.doc;
  const selectionRanges = state.selection.ranges;
  const touched = (from: number, to: number) =>
    selectionRanges.some((range) => range.from <= to && range.to >= from);

  const items: DecoItem[] = [];
  const hidden = Decoration.replace({});

  // Only decorate lines in the current viewport. Fenced code is pre-scanned
  // once per document change instead of scanning from line 1 on every cursor move.
  const lineNumbers = collectVisibleLineNumbers(view);

  for (const lineNum of lineNumbers) {
    if (fenceLines.has(lineNum)) continue;
    const line = doc.line(lineNum);
    const text = line.text;
    if (!text.trim()) continue;

    const ctx: LineDecoContext = {
      lineFrom: line.from,
      text,
      items,
      blocked: [],
      markerRanges: [],
      hidden,
      touched,
      callbacksRef,
    };

    if (decorateLinePrefix(ctx, line.to)) continue;
    decorateInlineCodeAndMath(ctx);
    decorateMediaAndLinks(ctx);
    decorateWikilinks(ctx);
    decorateInlineTags(ctx);
    decorateEmphasis(ctx);
  }

  items.sort((a, b) => a.from - b.from || a.to - b.to || a.priority - b.priority);

  const builder = new RangeSetBuilder<Decoration>();
  let lastReplaceTo = -1;
  for (const item of items) {
    if (item.isReplace) {
      if (item.from < lastReplaceTo) continue;
      lastReplaceTo = item.to;
    }
    builder.add(item.from, item.to, item.deco);
  }
  return builder.finish();
}
