"use client";

import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import type { Node as PmNode } from "@tiptap/pm/model";
import {
  computeWordPagination,
  type WordBlockMeasure,
  type WordChildMeasure,
  type WordPageMetrics,
  type WordPaginationPlan,
  type WordSpacerKind,
} from "../word-pagination";

interface PaginationPluginState {
  decorations: DecorationSet;
  signature: string;
}

export const wordPaginationKey = new PluginKey<PaginationPluginState>("wordPagination");

function createSpacerDom(height: number, kind: WordSpacerKind = "block") {
  if (kind === "table-row") {
    const tr = document.createElement("tr");
    tr.setAttribute("data-pw-page-spacer", "table-row");
    tr.setAttribute("contenteditable", "false");
    const td = document.createElement("td");
    td.colSpan = 99;
    td.style.height = height + "px";
    td.style.padding = "0";
    td.style.border = "none";
    td.style.background = "transparent";
    tr.appendChild(td);
    return tr;
  }
  if (kind === "inline") {
    const span = document.createElement("span");
    span.setAttribute("data-pw-page-spacer", "inline");
    span.setAttribute("contenteditable", "false");
    span.style.display = "block";
    span.style.height = height + "px";
    return span;
  }
  const el = document.createElement("div");
  el.setAttribute("data-pw-page-spacer", "true");
  el.setAttribute("contenteditable", "false");
  el.style.height = height + "px";
  return el;
}

function sumSpacerHeights(container: HTMLElement): number {
  let total = 0;
  container.querySelectorAll<HTMLElement>("[data-pw-page-spacer]").forEach(el => {
    total += el.offsetHeight;
  });
  return total;
}

function spacerHeightBefore(container: HTMLElement, target: HTMLElement): number {
  let total = 0;
  const spacers = container.querySelectorAll<HTMLElement>("[data-pw-page-spacer]");
  for (const sp of spacers) {
    if (sp.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING) {
      total += sp.offsetHeight;
    }
  }
  return total;
}

function measureCodeBlockLines(
  dom: HTMLElement,
  node: PmNode,
  offset: number,
): WordChildMeasure[] | undefined {
  const text = node.textContent;
  const lines = text.split("\n");
  if (lines.length < 2) return undefined;
  const codeEl = dom.querySelector("code") ?? dom;
  const cs = getComputedStyle(codeEl);
  const preCs = getComputedStyle(dom);
  const padTop = parseFloat(preCs.paddingTop) || 0;
  const padBottom = parseFloat(preCs.paddingBottom) || 0;
  const naturalInnerHeight = Math.max(1, dom.offsetHeight - sumSpacerHeights(dom) - padTop - padBottom);
  const parsedLh = parseFloat(cs.lineHeight);
  const fallbackLh = Number.isFinite(parsedLh) && parsedLh > 0 ? parsedLh : naturalInnerHeight / lines.length;
  const avgLineH = Math.max(fallbackLh, naturalInnerHeight / lines.length);

  const children: WordChildMeasure[] = [];
  let charPos = 0;
  for (let i = 0; i < lines.length; i++) {
    // ProseMirror position right at the start of line i (after previous \n)
    const pmPos = offset + 1 + charPos;
    children.push({
      pos: pmPos,
      offsetTop: padTop + i * avgLineH,
      height: avgLineH,
      kind: "inline",
    });
    charPos += lines[i].length + 1;
  }
  return children;
}

function measureChildBlocks(
  view: EditorView,
  dom: HTMLElement,
  node: PmNode,
  offset: number,
  kind: WordSpacerKind,
): WordChildMeasure[] | undefined {
  const parentRect = dom.getBoundingClientRect();
  const children: WordChildMeasure[] = [];
  node.forEach((child, childOffset) => {
    const childPos = offset + 1 + childOffset;
    const childDom = view.nodeDOM(childPos);
    if (!(childDom instanceof HTMLElement)) return;
    const rect = childDom.getBoundingClientRect();
    const priorSpacers = spacerHeightBefore(dom, childDom);
    const childNaturalHeight = Math.max(1, childDom.offsetHeight - sumSpacerHeights(childDom));
    children.push({
      pos: childPos,
      offsetTop: Math.max(0, rect.top - parentRect.top - priorSpacers),
      height: childNaturalHeight,
      kind,
    });
  });
  return children.length > 1 ? children : undefined;
}

function measureTableRows(
  view: EditorView,
  dom: HTMLElement,
  node: PmNode,
  offset: number,
): WordChildMeasure[] | undefined {
  const tableEl = dom.tagName === "TABLE" ? dom : dom.querySelector("table");
  if (!tableEl) return undefined;
  const parentRect = dom.getBoundingClientRect();
  const children: WordChildMeasure[] = [];
  node.forEach((rowNode, rowOffset) => {
    const rowPos = offset + 1 + rowOffset;
    const rowDom = view.nodeDOM(rowPos);
    if (!(rowDom instanceof HTMLElement)) return;
    const rect = rowDom.getBoundingClientRect();
    const priorSpacers = spacerHeightBefore(dom, rowDom);
    children.push({
      pos: rowPos,
      offsetTop: Math.max(0, rect.top - parentRect.top - priorSpacers),
      height: Math.max(1, rowDom.offsetHeight),
      kind: "table-row",
    });
  });
  return children.length > 1 ? children : undefined;
}

function measureTopBlocks(view: EditorView, bodyHeight: number): WordBlockMeasure[] {
  const blocks: WordBlockMeasure[] = [];
  view.state.doc.forEach((node, offset) => {
    const dom = view.nodeDOM(offset);
    if (!(dom instanceof HTMLElement)) return;
    if (node.type.name === "pageBreak") {
      blocks.push({
        pos: offset,
        nodeSize: node.nodeSize,
        isPageBreak: true,
        height: 0,
        marginTop: 0,
        marginBottom: 0,
      });
      return;
    }
    const cs = getComputedStyle(dom);
    const naturalHeight = Math.max(1, dom.offsetHeight - sumSpacerHeights(dom));
    let children: WordChildMeasure[] | undefined;

    if (naturalHeight > Math.min(180, bodyHeight * 0.25)) {
      const name = node.type.name;
      if (name === "codeBlock") {
        children = measureCodeBlockLines(dom, node, offset);
      } else if (name === "table") {
        children = measureTableRows(view, dom, node, offset);
      } else if (
        name === "bulletList" ||
        name === "orderedList" ||
        name === "taskList" ||
        name === "blockquote" ||
        name === "wordCallout"
      ) {
        children = measureChildBlocks(view, dom, node, offset, "block");
      }
    }

    blocks.push({
      pos: offset,
      nodeSize: node.nodeSize,
      isPageBreak: false,
      height: naturalHeight,
      marginTop: parseFloat(cs.marginTop) || 0,
      marginBottom: parseFloat(cs.marginBottom) || 0,
      keepWithNext: node.type.name === "heading",
      children,
    });
  });
  return blocks;
}

function buildSignature(plan: WordPaginationPlan, metrics: WordPageMetrics, enabled: boolean) {
  if (!enabled) return "disabled";
  return [
    metrics.pageHeight,
    metrics.marginTop,
    metrics.marginBottom,
    metrics.gap,
    plan.pageCount,
    plan.spacers.map(s => `${s.pos}:${s.height}:${s.kind ?? "block"}`).join(","),
    plan.breaks.map(b => `${b.pos}:${b.height}`).join(","),
  ].join("|");
}

function buildDecorations(view: EditorView, plan: WordPaginationPlan) {
  const decos: Decoration[] = [];
  for (const spacer of plan.spacers) {
    const kind = spacer.kind ?? "block";
    decos.push(
      Decoration.widget(spacer.pos, () => createSpacerDom(spacer.height, kind), {
        side: -1,
        ignoreSelection: true,
        key: `pw-spacer-${kind}-${spacer.pos}-${spacer.height}`,
      }),
    );
  }
  for (const br of plan.breaks) {
    decos.push(
      Decoration.node(br.pos, br.pos + br.nodeSize, {
        style: `height: ${br.height}px; margin: 0;`,
      }),
    );
  }
  return DecorationSet.create(view.state.doc, decos);
}

export function refreshWordPagination(
  view: EditorView,
  metrics: WordPageMetrics,
  onPlan?: (plan: WordPaginationPlan) => void,
  enabled = true,
) {
  if (view.isDestroyed) return;
  const current = wordPaginationKey.getState(view.state);
  if (!enabled) {
    if (current?.signature === "disabled") return;
    const emptyPlan: WordPaginationPlan = { pageCount: 1, spacers: [], breaks: [], blockPages: [] };
    view.dispatch(
      view.state.tr
        .setMeta(wordPaginationKey, { decorations: DecorationSet.empty, signature: "disabled" })
        .setMeta("addToHistory", false),
    );
    onPlan?.(emptyPlan);
    return;
  }
  const bodyHeight = Math.max(40, metrics.pageHeight - metrics.marginTop - metrics.marginBottom);
  const blocks = measureTopBlocks(view, bodyHeight);
  const plan = computeWordPagination(blocks, metrics);
  const signature = buildSignature(plan, metrics, true);
  if (current?.signature === signature) return;
  const decorations = buildDecorations(view, plan);
  view.dispatch(
    view.state.tr
      .setMeta(wordPaginationKey, { decorations, signature })
      .setMeta("addToHistory", false),
  );
  onPlan?.(plan);
}

export interface WordPaginationOptions {
  getMetrics: () => WordPageMetrics;
  isEnabled?: () => boolean;
  onPlan: (plan: WordPaginationPlan) => void;
}

export const WordPagination = Extension.create<WordPaginationOptions>({
  name: "wordPagination",
  addProseMirrorPlugins() {
    const { getMetrics, isEnabled, onPlan } = this.options;
    return [
      new Plugin<PaginationPluginState>({
        key: wordPaginationKey,
        state: {
          init: () => ({ decorations: DecorationSet.empty, signature: "" }),
          apply(tr, value) {
            const meta = tr.getMeta(wordPaginationKey) as PaginationPluginState | undefined;
            if (meta) return meta;
            if (tr.docChanged) {
              return {
                decorations: value.decorations.map(tr.mapping, tr.doc),
                signature: value.signature,
              };
            }
            return value;
          },
        },
        props: {
          decorations(state) {
            return wordPaginationKey.getState(state)?.decorations ?? DecorationSet.empty;
          },
        },
        view(editorView) {
          let frame = 0;
          const schedule = () => {
            if (frame) cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
              frame = 0;
              refreshWordPagination(editorView, getMetrics(), onPlan, isEnabled ? isEnabled() : true);
            });
          };
          const onMediaLoad = () => schedule();
          editorView.dom.addEventListener("load", onMediaLoad, true);
          schedule();
          return {
            update(view, prevState) {
              if (!view.state.doc.eq(prevState.doc)) schedule();
            },
            destroy() {
              if (frame) cancelAnimationFrame(frame);
              editorView.dom.removeEventListener("load", onMediaLoad, true);
            },
          };
        },
      }),
    ];
  },
});
