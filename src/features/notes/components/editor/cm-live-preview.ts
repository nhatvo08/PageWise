import {
  RangeSetBuilder,
  StateEffect,
  type Extension,
  type Text,
} from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";
import type React from "react";
import { getFencedCodeLines } from "./cm-markdown-utils";
import {
  CheckboxWidget,
  HrWidget,
  ImageWidget,
  InlineChipWidget,
  MathWidget,
  MarkdownLinkWidget,
  type LivePreviewCallbacks,
} from "./cm-live-preview-widgets";
import { createMermaidLivePreviewExtension } from "./cm-mermaid-preview";

export type { LivePreviewCallbacks } from "./cm-live-preview-widgets";

export const refreshLivePreviewEffect = StateEffect.define<null>();

interface DecoItem {
  from: number;
  to: number;
  deco: Decoration;
  priority: number;
  isReplace?: boolean;
}

function buildLiveDecorations(
  view: EditorView,
  callbacksRef: React.MutableRefObject<LivePreviewCallbacks>,
  fenceLines: Set<number>
): DecorationSet {
  const state = view.state;
  const doc = state.doc;
  const callbacks = callbacksRef.current;
  const selectionRanges = state.selection.ranges;
  const touched = (from: number, to: number) =>
    selectionRanges.some((range) => range.from <= to && range.to >= from);

  const items: DecoItem[] = [];
  const hidden = Decoration.replace({});

  // Only decorate lines in the current viewport. Fenced code is pre-scanned
  // once per document change instead of scanning from line 1 on every cursor move.
  const visibleLineSet = new Set<number>();
  for (const range of view.visibleRanges) {
    const fromLine = doc.lineAt(range.from).number;
    const toLine = doc.lineAt(range.to).number;
    for (let n = fromLine; n <= toLine; n++) visibleLineSet.add(n);
  }
  const lineNumbers = Array.from(visibleLineSet).sort((a, b) => a - b);

  for (const lineNum of lineNumbers) {
    if (fenceLines.has(lineNum)) continue;
    const line = doc.line(lineNum);
    const text = line.text;
    if (!text.trim()) continue;

    const blocked: Array<[number, number]> = [];
    const markerRanges: Array<[number, number]> = [];
    const overlaps = (
      ranges: Array<[number, number]>,
      from: number,
      to: number
    ) => ranges.some(([start, end]) => from < end && to > start);
    const addBlocked = (from: number, to: number) => blocked.push([from, to]);
    const addMarkers = (from: number, to: number) =>
      markerRanges.push([from, to]);

    // Headings: only the marker token goes raw when touched; the rest of the
    // line keeps its inline widgets.
    const hMatch = /^(#{1,6})(\s+)(.*)$/.exec(text);
    if (hMatch) {
      const level = Math.min(4, hMatch[1].length);
      items.push({
        from: line.from,
        to: line.from,
        deco: Decoration.line({ class: `cm-obs-h${level}` }),
        priority: 0,
      });
      const prefixEnd = line.from + hMatch[1].length + hMatch[2].length;
      addBlocked(line.from, prefixEnd);
      if (!touched(line.from, prefixEnd)) {
        items.push({
          from: line.from,
          to: prefixEnd,
          deco: hidden,
          priority: 1,
          isReplace: true,
        });
      }
    }

    // Horizontal rule
    if (/^(\s*)(-{3,}|\*{3,}|_{3,})\s*$/.test(text)) {
      if (!touched(line.from, line.to)) {
        items.push({
          from: line.from,
          to: line.to,
          deco: Decoration.replace({ widget: new HrWidget() }),
          priority: 2,
          isReplace: true,
        });
      }
      continue;
    }

    // Callout header or blockquote
    if (/^>\s*\[!([a-zA-Z0-9_-]+)\]/.test(text)) {
      items.push({
        from: line.from,
        to: line.from,
        deco: Decoration.line({ class: "cm-obs-callout" }),
        priority: 0,
      });
    } else if (/^>\s?/.test(text)) {
      items.push({
        from: line.from,
        to: line.from,
        deco: Decoration.line({ class: "cm-obs-quote" }),
        priority: 0,
      });
    }

    // Task checkbox
    const taskMatch = /^(\s*)([-*+]\s+)(\[[ xX]\])/.exec(text);
    if (taskMatch) {
      const markerStart = line.from + taskMatch[1].length;
      const boxStart = markerStart + taskMatch[2].length;
      const boxEnd = boxStart + 3;
      addBlocked(markerStart, boxEnd);
      if (!touched(markerStart, boxEnd)) {
        items.push({
          from: markerStart,
          to: boxEnd,
          deco: Decoration.replace({
            widget: new CheckboxWidget(
              taskMatch[3].toLowerCase() === "[x]",
              boxStart
            ),
          }),
          priority: 2,
          isReplace: true,
        });
      }
    }

    let m: RegExpExecArray | null;

    // 1. Inline code `...`
    const codeRe = /(`+)(?!`)(?:(?!\1)[^\n])+\1/g;
    while ((m = codeRe.exec(text)) !== null) {
      const tickLen = m[1].length;
      const start = line.from + m.index;
      const end = start + m[0].length;
      if (overlaps(blocked, start, end)) continue;
      addBlocked(start, end);
      if (touched(start, end)) continue;
      items.push({
        from: start,
        to: start + tickLen,
        deco: hidden,
        priority: 3,
        isReplace: true,
      });
      items.push({
        from: start + tickLen,
        to: end - tickLen,
        deco: Decoration.mark({ class: "cm-obs-code" }),
        priority: 4,
      });
      items.push({
        from: end - tickLen,
        to: end,
        deco: hidden,
        priority: 3,
        isReplace: true,
      });
    }

    // 2. Display math $$...$$ (single-line live preview)
    const displayMathRe = /\$\$([^$\n]+?)\$\$/g;
    while ((m = displayMathRe.exec(text)) !== null) {
      const start = line.from + m.index;
      const end = start + m[0].length;
      if (overlaps(blocked, start, end)) continue;
      addBlocked(start, end);
      if (touched(start, end)) continue;
      items.push({
        from: start,
        to: end,
        deco: Decoration.replace({
          widget: new MathWidget(m[1], true, start),
        }),
        priority: 3,
        isReplace: true,
      });
    }

    // 3. Inline math $...$
    const inlineMathRe = /(?<!\\)\$(?!\s)((?:\\.|[^$\n])+?)(?<!\s)\$/g;
    while ((m = inlineMathRe.exec(text)) !== null) {
      const start = line.from + m.index;
      const end = start + m[0].length;
      if (overlaps(blocked, start, end)) continue;
      addBlocked(start, end);
      if (touched(start, end)) continue;
      const tex = m[0].slice(1, -1);
      items.push({
        from: start,
        to: end,
        deco: Decoration.replace({
          widget: new MathWidget(tex, false, start),
        }),
        priority: 3,
        isReplace: true,
      });
    }

    // 4. Images ![alt](url) rendered inline
    const imgRe = /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
    while ((m = imgRe.exec(text)) !== null) {
      const start = line.from + m.index;
      const end = start + m[0].length;
      if (overlaps(blocked, start, end)) continue;
      addBlocked(start, end);
      if (touched(start, end)) continue;
      const alt = m[1] || "";
      const src = m[2] || "";
      if (
        !src.startsWith("/api/notes/assets/") &&
        !src.startsWith("https://") &&
        !src.startsWith("http://")
      ) {
        continue;
      }
      items.push({
        from: start,
        to: end,
        deco: Decoration.replace({ widget: new ImageWidget(src, alt) }),
        priority: 3,
        isReplace: true,
      });
    }

    // 5. Markdown links [text](url)
    const linkMdRe = /(?<!!)\[([^\]\n]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
    while ((m = linkMdRe.exec(text)) !== null) {
      const start = line.from + m.index;
      const end = start + m[0].length;
      if (overlaps(blocked, start, end)) continue;
      addBlocked(start, end);
      if (touched(start, end)) continue;
      items.push({
        from: start,
        to: end,
        deco: Decoration.replace({
          widget: new MarkdownLinkWidget(m[1], m[2], start),
        }),
        priority: 3,
        isReplace: true,
      });
    }

    // 6. Wikilinks, embeds, doc_ref, unit_ref
    const linkRe = /(!?)\[\[([^\[\]\n]+)\]\]/g;
    while ((m = linkRe.exec(text)) !== null) {
      const start = line.from + m.index;
      const end = start + m[0].length;
      if (overlaps(blocked, start, end)) continue;
      addBlocked(start, end);
      if (touched(start, end)) continue;

      const isEmbed = m[1] === "!";
      const inner = m[2].trim();

      const unitM = /^unit:(\d+)(?:\|(.*))?$/i.exec(inner);
      if (unitM) {
        const unitNum = parseInt(unitM[1], 10);
        const label = (unitM[2] || `#${unitNum}`).trim();
        items.push({
          from: start,
          to: end,
          deco: Decoration.replace({
            widget: new InlineChipWidget(
              `📍 ${label}`,
              "cm-obs-unitlink",
              "unit",
              { unitIndex: unitNum },
              callbacksRef
            ),
          }),
          priority: 3,
          isReplace: true,
        });
        continue;
      }

      const docM = /^doc:([^|\s#]+)(?:#([^|]+))?(?:\|(.*))?$/i.exec(inner);
      if (docM) {
        const docId = docM[1].trim();
        const label = (docM[3] || docId).trim();
        items.push({
          from: start,
          to: end,
          deco: Decoration.replace({
            widget: new InlineChipWidget(
              `📖 ${label}`,
              "cm-obs-doclink",
              "doc",
              { docId },
              callbacksRef
            ),
          }),
          priority: 3,
          isReplace: true,
        });
        continue;
      }

      const pipeIdx = inner.indexOf("|");
      const targetPart = (pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner).trim();
      const alias = (pipeIdx >= 0 ? inner.slice(pipeIdx + 1) : "").trim();
      const hashIdx = targetPart.indexOf("#");
      const targetTitle = (
        hashIdx >= 0 ? targetPart.slice(0, hashIdx) : targetPart
      ).trim();
      const heading = (
        hashIdx >= 0 ? targetPart.slice(hashIdx + 1) : ""
      ).trim();
      if (!targetTitle) continue;

      const exists = callbacks.hasNoteTitle
        ? callbacks.hasNoteTitle(targetTitle)
        : true;
      const display =
        (isEmbed ? "📎 " : "") +
        (alias || (heading ? `${targetTitle} › ${heading}` : targetTitle));

      items.push({
        from: start,
        to: end,
        deco: Decoration.replace({
          widget: new InlineChipWidget(
            display,
            exists ? "cm-obs-wikilink" : "cm-obs-wikilink-ghost",
            "wiki",
            { title: targetTitle, heading },
            callbacksRef
          ),
        }),
        priority: 3,
        isReplace: true,
      });
    }

    // 7. Inline #tags
    const tagRe = /(^|[\s([{-])#([\p{L}\p{N}_-]+(?:\/[\p{L}\p{N}_-]+)*)/gu;
    while ((m = tagRe.exec(text)) !== null) {
      const prefix = m[1];
      const tag = m[2];
      if (/^\d+$/.test(tag)) continue;
      if (
        /[0-9]/.test(tag) &&
        /^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$|^[0-9a-fA-F]{8}$/.test(tag)
      ) {
        continue;
      }
      if (prefix === "(" && m.index > 0 && text[m.index - 1] === "]") continue;

      const start = line.from + m.index + prefix.length;
      const end = start + 1 + tag.length;
      if (overlaps(blocked, start, end)) continue;
      addBlocked(start, end);
      if (touched(start, end)) continue;
      items.push({
        from: start,
        to: end,
        deco: Decoration.replace({
          widget: new InlineChipWidget(
            `#${tag}`,
            "cm-obs-tag",
            "tag",
            { tag },
            callbacksRef
          ),
        }),
        priority: 5,
        isReplace: true,
      });
    }

    // 8. Emphasis. Inline tokens above are protected, while mark decorations
    // may still wrap code/wikilinks inside `**bold with code**`.
    const addEmphasis = (
      match: RegExpExecArray,
      openLen: number,
      closeLen: number,
      className: string,
      protectWhole = false
    ) => {
      const start = line.from + match.index;
      const end = start + match[0].length;
      const openEnd = start + openLen;
      const closeStart = end - closeLen;
      if (
        end - start <= openLen + closeLen ||
        overlaps(blocked, start, openEnd) ||
        overlaps(blocked, closeStart, end) ||
        overlaps(markerRanges, start, openEnd) ||
        overlaps(markerRanges, closeStart, end)
      ) {
        return;
      }
      addMarkers(start, openEnd);
      addMarkers(closeStart, end);
      if (protectWhole) addBlocked(start, end);
      if (touched(start, end)) return;
      items.push({
        from: start,
        to: openEnd,
        deco: hidden,
        priority: 3,
        isReplace: true,
      });
      items.push({
        from: openEnd,
        to: closeStart,
        deco: Decoration.mark({ class: className }),
        priority: 4,
      });
      items.push({
        from: closeStart,
        to: end,
        deco: hidden,
        priority: 3,
        isReplace: true,
      });
    };

    const tripleStarRe = /\*\*\*([^\n]+?)\*\*\*/g;
    while ((m = tripleStarRe.exec(text)) !== null) {
      addEmphasis(m, 3, 3, "cm-obs-bold cm-obs-italic", true);
    }
    const tripleUnderscoreRe = /(?<![\w])___([^_\n]+?)___(?![\w])/g;
    while ((m = tripleUnderscoreRe.exec(text)) !== null) {
      addEmphasis(m, 3, 3, "cm-obs-bold cm-obs-italic", true);
    }

    const boldStarRe = /\*\*([^\n]+?)\*\*/g;
    while ((m = boldStarRe.exec(text)) !== null) {
      addEmphasis(m, 2, 2, "cm-obs-bold");
    }
    const boldUnderscoreRe = /(?<![\w])__([^_\n]+?)__(?![\w])/g;
    while ((m = boldUnderscoreRe.exec(text)) !== null) {
      addEmphasis(m, 2, 2, "cm-obs-bold");
    }

    const italicStarRe = /(?<!\*)\*([^*\n]+)\*(?!\*)/g;
    while ((m = italicStarRe.exec(text)) !== null) {
      addEmphasis(m, 1, 1, "cm-obs-italic");
    }
    const italicUnderscoreRe = /(?<![\w])_([^_\n]+)_(?![\w])/g;
    while ((m = italicUnderscoreRe.exec(text)) !== null) {
      addEmphasis(m, 1, 1, "cm-obs-italic");
    }

    const strikeRe = /~~([^~\n]+?)~~/g;
    while ((m = strikeRe.exec(text)) !== null) {
      addEmphasis(m, 2, 2, "cm-obs-strike");
    }

    const highlightRe = /==([^=\n]+?)==/g;
    while ((m = highlightRe.exec(text)) !== null) {
      addEmphasis(m, 2, 2, "cm-obs-highlight");
    }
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

class LivePreviewPlugin {
  decorations: DecorationSet;
  private fenceDoc: Text | null = null;
  private fenceLines: Set<number> = new Set();
  private readonly callbacksRef: React.MutableRefObject<LivePreviewCallbacks>;

  constructor(
    view: EditorView,
    callbacksRef: React.MutableRefObject<LivePreviewCallbacks>
  ) {
    this.callbacksRef = callbacksRef;
    this.refreshFences(view);
    this.decorations = buildLiveDecorations(
      view,
      callbacksRef,
      this.fenceLines
    );
  }

  update(update: ViewUpdate) {
    if (update.view.composing) {
      if (update.docChanged) {
        this.decorations = this.decorations.map(update.changes);
      }
      return;
    }
    if (update.docChanged) this.refreshFences(update.view);

    const forcedRefresh = update.transactions.some((tr) =>
      tr.effects.some((e) => e.is(refreshLivePreviewEffect))
    );
    if (
      update.docChanged ||
      update.selectionSet ||
      update.viewportChanged ||
      forcedRefresh
    ) {
      this.decorations = buildLiveDecorations(
        update.view,
        this.callbacksRef,
        this.fenceLines
      );
    }
  }

  private refreshFences(view: EditorView) {
    if (this.fenceDoc !== view.state.doc) {
      this.fenceDoc = view.state.doc;
      this.fenceLines = getFencedCodeLines(view.state.doc);
    }
  }
}

export function createObsidianLivePreviewExtension(
  callbacksRef: React.MutableRefObject<LivePreviewCallbacks>
): Extension {
  const inlinePlugin = ViewPlugin.fromClass(
    class extends LivePreviewPlugin {
      constructor(view: EditorView) {
        super(view, callbacksRef);
      }
    },
    { decorations: (v) => v.decorations }
  );

  const mermaidField = createMermaidLivePreviewExtension(
    callbacksRef,
    refreshLivePreviewEffect
  );

  const compositionEndExtension = EditorView.domEventHandlers({
    compositionend(_event, view) {
      window.setTimeout(() => {
        try {
          if (view.dom.isConnected && !view.composing) {
            view.dispatch({ effects: refreshLivePreviewEffect.of(null) });
          }
        } catch {
          // View may have been destroyed between compositionend and timeout.
        }
      }, 0);
    },
  });

  return [inlinePlugin, mermaidField, compositionEndExtension];
}
