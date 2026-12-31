import { Decoration } from "@codemirror/view";
import type React from "react";
import {
  CheckboxWidget,
  HrWidget,
  ImageWidget,
  InlineChipWidget,
  MathWidget,
  MarkdownLinkWidget,
  type LivePreviewCallbacks,
} from "./cm-live-preview-widgets";
import { AttachmentEmbedWidget } from "./cm-attachment-widget";

export interface DecoItem {
  from: number;
  to: number;
  deco: Decoration;
  priority: number;
  isReplace?: boolean;
}

export interface LineDecoContext {
  lineFrom: number;
  text: string;
  items: DecoItem[];
  blocked: Array<[number, number]>;
  markerRanges: Array<[number, number]>;
  hidden: Decoration;
  touched: (from: number, to: number) => boolean;
  callbacksRef: React.MutableRefObject<LivePreviewCallbacks>;
}

function overlaps(
  ranges: Array<[number, number]>,
  from: number,
  to: number
): boolean {
  return ranges.some(([start, end]) => from < end && to > start);
}

export function decorateLinePrefix(ctx: LineDecoContext, lineTo: number): boolean {
  const { lineFrom, text, items, blocked, hidden, touched } = ctx;

  // Headings: only the marker token goes raw when touched; the rest of the
  // line keeps its inline widgets.
  const hMatch = /^(#{1,6})(\s+)(.*)$/.exec(text);
  if (hMatch) {
    const level = Math.min(4, hMatch[1].length);
    items.push({
      from: lineFrom,
      to: lineFrom,
      deco: Decoration.line({ class: `cm-obs-h${level}` }),
      priority: 0,
    });
    const prefixEnd = lineFrom + hMatch[1].length + hMatch[2].length;
    blocked.push([lineFrom, prefixEnd]);
    if (!touched(lineFrom, prefixEnd)) {
      items.push({
        from: lineFrom,
        to: prefixEnd,
        deco: hidden,
        priority: 1,
        isReplace: true,
      });
    }
  }

  // Horizontal rule
  if (/^(\s*)(-{3,}|\*{3,}|_{3,})\s*$/.test(text)) {
    if (!touched(lineFrom, lineTo)) {
      items.push({
        from: lineFrom,
        to: lineTo,
        deco: Decoration.replace({ widget: new HrWidget() }),
        priority: 2,
        isReplace: true,
      });
    }
    return true;
  }

  // Callout header or blockquote
  if (/^>\s*\[!([a-zA-Z0-9_-]+)\]/.test(text)) {
    items.push({
      from: lineFrom,
      to: lineFrom,
      deco: Decoration.line({ class: "cm-obs-callout" }),
      priority: 0,
    });
  } else if (/^>\s?/.test(text)) {
    items.push({
      from: lineFrom,
      to: lineFrom,
      deco: Decoration.line({ class: "cm-obs-quote" }),
      priority: 0,
    });
  }

  // Task checkbox
  const taskMatch = /^(\s*)([-*+]\s+)(\[[ xX]\])/.exec(text);
  if (taskMatch) {
    const markerStart = lineFrom + taskMatch[1].length;
    const boxStart = markerStart + taskMatch[2].length;
    const boxEnd = boxStart + 3;
    blocked.push([markerStart, boxEnd]);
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

  return false;
}

export function decorateInlineCodeAndMath(ctx: LineDecoContext): void {
  const { lineFrom, text, items, blocked, hidden, touched } = ctx;
  let m: RegExpExecArray | null;

  // 1. Inline code `...`
  const codeRe = /(`+)(?!`)(?:(?!\1)[^\n])+\1/g;
  while ((m = codeRe.exec(text)) !== null) {
    const tickLen = m[1].length;
    const start = lineFrom + m.index;
    const end = start + m[0].length;
    if (overlaps(blocked, start, end)) continue;
    blocked.push([start, end]);
    if (touched(start, end)) continue;
    items.push(
      { from: start, to: start + tickLen, deco: hidden, priority: 3, isReplace: true },
      { from: start + tickLen, to: end - tickLen, deco: Decoration.mark({ class: "cm-obs-code" }), priority: 4 },
      { from: end - tickLen, to: end, deco: hidden, priority: 3, isReplace: true }
    );
  }

  // 2. Display math $$...$$ (single-line live preview)
  const displayMathRe = /\$\$([^$\n]+?)\$\$/g;
  while ((m = displayMathRe.exec(text)) !== null) {
    const start = lineFrom + m.index;
    const end = start + m[0].length;
    if (overlaps(blocked, start, end)) continue;
    blocked.push([start, end]);
    if (touched(start, end)) continue;
    items.push({
      from: start,
      to: end,
      deco: Decoration.replace({ widget: new MathWidget(m[1], true, start) }),
      priority: 3,
      isReplace: true,
    });
  }

  // 3. Inline math $...$
  const inlineMathRe = /(?<!\\)\$(?!\s)((?:\\.|[^$\n])+?)(?<!\s)\$/g;
  while ((m = inlineMathRe.exec(text)) !== null) {
    const start = lineFrom + m.index;
    const end = start + m[0].length;
    if (overlaps(blocked, start, end)) continue;
    blocked.push([start, end]);
    if (touched(start, end)) continue;
    items.push({
      from: start,
      to: end,
      deco: Decoration.replace({
        widget: new MathWidget(m[0].slice(1, -1), false, start),
      }),
      priority: 3,
      isReplace: true,
    });
  }
}

export function decorateMediaAndLinks(ctx: LineDecoContext): void {
  const { lineFrom, text, items, blocked, touched } = ctx;
  let m: RegExpExecArray | null;

  // 4. Images ![alt](url) rendered inline
  const imgRe = /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  while ((m = imgRe.exec(text)) !== null) {
    const start = lineFrom + m.index;
    const end = start + m[0].length;
    if (overlaps(blocked, start, end)) continue;
    blocked.push([start, end]);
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
    const start = lineFrom + m.index;
    const end = start + m[0].length;
    if (overlaps(blocked, start, end)) continue;
    blocked.push([start, end]);
    if (touched(start, end)) continue;
    items.push({
      from: start,
      to: end,
      deco: Decoration.replace({ widget: new MarkdownLinkWidget(m[1], m[2], start) }),
      priority: 3,
      isReplace: true,
    });
  }
}

function buildWikilinkChip(
  inner: string,
  isEmbed: boolean,
  callbacksRef: React.MutableRefObject<LivePreviewCallbacks>
): InlineChipWidget | null {
  const unitM = /^unit:(\d+)(?:\|(.*))?$/i.exec(inner);
  if (unitM) {
    const unitNum = parseInt(unitM[1], 10);
    const label = (unitM[2] || `#${unitNum}`).trim();
    return new InlineChipWidget(`📍 ${label}`, "cm-obs-unitlink", "unit", { unitIndex: unitNum }, callbacksRef);
  }

  const docM = /^doc:([^|\s#]+)(?:#([^|]+))?(?:\|(.*))?$/i.exec(inner);
  if (docM) {
    const docId = docM[1].trim();
    const label = (docM[3] || docId).trim();
    return new InlineChipWidget(`📖 ${label}`, "cm-obs-doclink", "doc", { docId }, callbacksRef);
  }

  const pipeIdx = inner.indexOf("|");
  const targetPart = (pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner).trim();
  const alias = (pipeIdx >= 0 ? inner.slice(pipeIdx + 1) : "").trim();
  const hashIdx = targetPart.indexOf("#");
  const targetTitle = (hashIdx >= 0 ? targetPart.slice(0, hashIdx) : targetPart).trim();
  const heading = (hashIdx >= 0 ? targetPart.slice(hashIdx + 1) : "").trim();
  if (!targetTitle) return null;

  const callbacks = callbacksRef.current;
  const exists = callbacks.hasNoteTitle ? callbacks.hasNoteTitle(targetTitle) : true;
  const display =
    (isEmbed ? "📎 " : "") +
    (alias || (heading ? `${targetTitle} › ${heading}` : targetTitle));

  return new InlineChipWidget(
    display,
    exists ? "cm-obs-wikilink" : "cm-obs-wikilink-ghost",
    "wiki",
    { title: targetTitle, heading },
    callbacksRef
  );
}

export function decorateWikilinks(ctx: LineDecoContext): void {
  const { lineFrom, text, items, blocked, touched, callbacksRef } = ctx;
  const linkRe = /(!?)\[\[([^\[\]\n]+)\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = linkRe.exec(text)) !== null) {
    const start = lineFrom + m.index;
    const end = start + m[0].length;
    if (overlaps(blocked, start, end)) continue;
    blocked.push([start, end]);
    if (touched(start, end)) continue;

    const isEmbed = m[1] === "!";
    const inner = m[2].trim();
    if (isEmbed) {
      const attM = /^attachment:([^|\s#]+)(?:\|(.*))?$/i.exec(inner);
      if (attM) {
        const attId = attM[1].trim();
        const label = (attM[2] || attId).trim();
        items.push({
          from: start,
          to: end,
          deco: Decoration.replace({
            widget: new AttachmentEmbedWidget(attId, label, callbacksRef),
          }),
          priority: 3,
          isReplace: true,
        });
        continue;
      }
    }

    const widget = buildWikilinkChip(inner, isEmbed, callbacksRef);
    if (!widget) continue;
    items.push({
      from: start,
      to: end,
      deco: Decoration.replace({ widget }),
      priority: 3,
      isReplace: true,
    });
  }
}

export function decorateInlineTags(ctx: LineDecoContext): void {
  const { lineFrom, text, items, blocked, touched, callbacksRef } = ctx;
  const tagRe = /(^|[\s([{-])#([\p{L}\p{N}_-]+(?:\/[\p{L}\p{N}_-]+)*)/gu;
  let m: RegExpExecArray | null;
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

    const start = lineFrom + m.index + prefix.length;
    const end = start + 1 + tag.length;
    if (overlaps(blocked, start, end)) continue;
    blocked.push([start, end]);
    if (touched(start, end)) continue;
    items.push({
      from: start,
      to: end,
      deco: Decoration.replace({
        widget: new InlineChipWidget(`#${tag}`, "cm-obs-tag", "tag", { tag }, callbacksRef),
      }),
      priority: 5,
      isReplace: true,
    });
  }
}

interface EmphasisRule {
  re: RegExp;
  len: number;
  className: string;
  protectWhole?: boolean;
}

export function decorateEmphasis(ctx: LineDecoContext): void {
  const { lineFrom, text, items, blocked, markerRanges, hidden, touched } = ctx;
  const rules: EmphasisRule[] = [
    { re: /\*\*\*([^\n]+?)\*\*\*/g, len: 3, className: "cm-obs-bold cm-obs-italic", protectWhole: true },
    { re: /(?<![\w])___([^_\n]+?)___(?![\w])/g, len: 3, className: "cm-obs-bold cm-obs-italic", protectWhole: true },
    { re: /\*\*([^\n]+?)\*\*/g, len: 2, className: "cm-obs-bold" },
    { re: /(?<![\w])__([^_\n]+?)__(?![\w])/g, len: 2, className: "cm-obs-bold" },
    { re: /(?<!\*)\*([^*\n]+)\*(?!\*)/g, len: 1, className: "cm-obs-italic" },
    { re: /(?<![\w])_([^_\n]+)_(?![\w])/g, len: 1, className: "cm-obs-italic" },
    { re: /~~([^~\n]+?)~~/g, len: 2, className: "cm-obs-strike" },
    { re: /==([^=\n]+?)==/g, len: 2, className: "cm-obs-highlight" },
  ];

  for (const rule of rules) {
    let m: RegExpExecArray | null;
    while ((m = rule.re.exec(text)) !== null) {
      const start = lineFrom + m.index;
      const end = start + m[0].length;
      const openEnd = start + rule.len;
      const closeStart = end - rule.len;
      if (
        end - start <= rule.len * 2 ||
        overlaps(blocked, start, openEnd) ||
        overlaps(blocked, closeStart, end) ||
        overlaps(markerRanges, start, openEnd) ||
        overlaps(markerRanges, closeStart, end)
      ) {
        continue;
      }
      markerRanges.push([start, openEnd], [closeStart, end]);
      if (rule.protectWhole) blocked.push([start, end]);
      if (touched(start, end)) continue;
      items.push(
        { from: start, to: openEnd, deco: hidden, priority: 3, isReplace: true },
        { from: openEnd, to: closeStart, deco: Decoration.mark({ class: rule.className }), priority: 4 },
        { from: closeStart, to: end, deco: hidden, priority: 3, isReplace: true }
      );
    }
  }
}
