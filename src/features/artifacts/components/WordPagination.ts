"use client";

import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import {
  computeWordPagination,
  type WordBlockMeasure,
  type WordPageMetrics,
  type WordPaginationPlan,
} from "../word-pagination";

interface PaginationPluginState {
  decorations: DecorationSet;
  signature: string;
}

export const wordPaginationKey = new PluginKey<PaginationPluginState>("wordPagination");

function createSpacerDom(height: number) {
  const el = document.createElement("div");
  el.setAttribute("data-pw-page-spacer", "true");
  el.setAttribute("contenteditable", "false");
  el.style.height = height + "px";
  return el;
}

function measureTopBlocks(view: EditorView): WordBlockMeasure[] {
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
    blocks.push({
      pos: offset,
      nodeSize: node.nodeSize,
      isPageBreak: false,
      height: dom.offsetHeight,
      marginTop: parseFloat(cs.marginTop) || 0,
      marginBottom: parseFloat(cs.marginBottom) || 0,
      keepWithNext: node.type.name === "heading",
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
    plan.spacers.map(s => s.pos + ":" + s.height).join(","),
    plan.breaks.map(b => b.pos + ":" + b.height).join(","),
  ].join("|");
}

function buildDecorations(view: EditorView, plan: WordPaginationPlan) {
  const decos: Decoration[] = [];
  for (const spacer of plan.spacers) {
    decos.push(
      Decoration.widget(spacer.pos, () => createSpacerDom(spacer.height), {
        side: -1,
        ignoreSelection: true,
        key: "pw-spacer-" + spacer.pos + "-" + spacer.height,
      }),
    );
  }
  for (const br of plan.breaks) {
    decos.push(
      Decoration.node(br.pos, br.pos + br.nodeSize, {
        style: "height: " + br.height + "px; margin: 0;",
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
  const blocks = measureTopBlocks(view);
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
