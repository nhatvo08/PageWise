import {
  RangeSetBuilder,
  StateField,
  type EditorState,
  type Extension,
  type StateEffectType,
} from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  WidgetType,
} from "@codemirror/view";
import React from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ThemeMode } from "@/components/providers/AppProvider";
import { MermaidBlock } from "@/components/viewer/MermaidBlock";
import type { NoteCanvasItem } from "@/contracts";
import { getFencedCodeLines, reuseFenceLines } from "./cm-markdown-utils";
import type { Locale } from "@/lib/i18n/translations";

export interface MermaidFenceBlock {
  from: number;
  to: number;
  openLine: string;
  closeLine: string;
  code: string;
}

export function findMermaidFenceBlocks(
  doc: EditorState["doc"]
): MermaidFenceBlock[] {
  const blocks: MermaidFenceBlock[] = [];
  let fenceChar: "`" | "~" | null = null;
  let fenceLen = 0;
  let openFrom = 0;
  let openLineText = "";
  let isMermaid = false;
  let codeLines: string[] = [];

  for (const lineNum of getFencedCodeLines(doc)) {
    const line = doc.line(lineNum);
    const text = line.text;

    if (!fenceChar) {
      const openM = /^[ \t]*(`{3,}|~{3,})[ \t]*([^\s`~]*)(.*)$/.exec(text);
      if (openM) {
        const marker = openM[1];
        const ch = marker[0] as "`" | "~";
        if (!(ch === "`" && (openM[2] + openM[3]).includes("`"))) {
          fenceChar = ch;
          fenceLen = marker.length;
          openFrom = line.from;
          openLineText = text;
          isMermaid = (openM[2] || "").toLowerCase() === "mermaid";
          codeLines = [];
        }
      }
      continue;
    }

    const closeRe = new RegExp(`^[ \\t]*${fenceChar}{${fenceLen},}[ \\t]*$`);
    if (closeRe.test(text)) {
      if (isMermaid) {
        const code = codeLines.join("\n").trim();
        if (code) {
          blocks.push({
            from: openFrom,
            to: line.to,
            openLine: openLineText,
            closeLine: text,
            code,
          });
        }
      }
      fenceChar = null;
      fenceLen = 0;
      openLineText = "";
      isMermaid = false;
      codeLines = [];
    } else if (isMermaid) {
      codeLines.push(text);
    }
  }

  return blocks;
}

export interface MermaidPreviewConfig {
  theme?: ThemeMode;
  locale?: Locale;
  documentId?: string | null;
  noteTitle?: string;
  onOpenWikiLink?: (targetTitle: string, heading?: string) => void;
  onNavigateUnit?: (unitIndex: number) => void;
  onAskTutor?: (
    prompt: string,
    unitIndex: number,
    overrideScope?: "unit" | "book"
  ) => void;
  onCreateFlashcardFromText?: (
    front: string,
    back: string,
    unitIndex: number
  ) => void;
  onOpenCanvas?: (canvas: NoteCanvasItem) => void;
}

const widgetRoots = new WeakMap<HTMLElement, Root>();

function findClosestMermaidBlock(
  doc: EditorState["doc"],
  oldCode: string,
  oldFrom: number
): MermaidFenceBlock | undefined {
  return findMermaidFenceBlocks(doc)
    .filter((block) => block.code === oldCode)
    .sort(
      (a, b) => Math.abs(a.from - oldFrom) - Math.abs(b.from - oldFrom)
    )[0];
}

class MermaidPreviewWidget extends WidgetType {
  constructor(
    readonly block: MermaidFenceBlock,
    readonly theme: ThemeMode,
    readonly locale: Locale,
    readonly configRef: React.MutableRefObject<MermaidPreviewConfig>
  ) {
    super();
  }

  eq(other: MermaidPreviewWidget) {
    return (
      other.block.code === this.block.code &&
      other.block.from === this.block.from &&
      other.block.to === this.block.to &&
      other.theme === this.theme &&
      other.locale === this.locale
    );
  }

  toDOM(view: EditorView) {
    const host = document.createElement("div");
    host.className = "cm-obs-mermaid-react-host";

    const root = createRoot(host);
    widgetRoots.set(host, root);

    const cfg = this.configRef.current;

    const handleChangeCode = (nextCode: string) => {
      const clean = nextCode.trim();
      if (!clean) return;
      // AI edits complete asynchronously. Re-locate the block in the CURRENT
      // document instead of reusing stale offsets captured when the widget
      // was created.
      const currentBlock = findClosestMermaidBlock(
        view.state.doc,
        this.block.code,
        this.block.from
      );
      if (!currentBlock) return;
      const replacement = `${currentBlock.openLine}\n${clean}\n${currentBlock.closeLine}`;
      view.dispatch({
        changes: {
          from: currentBlock.from,
          to: currentBlock.to,
          insert: replacement,
        },
        selection: {
          anchor: currentBlock.from + replacement.length,
        },
      });
    };

    const handleEditSource = () => {
      const currentBlock =
        findClosestMermaidBlock(
          view.state.doc,
          this.block.code,
          this.block.from
        ) ?? this.block;
      const safePos = Math.max(
        0,
        Math.min(view.state.doc.length, currentBlock.from)
      );
      view.dispatch({
        selection: { anchor: safePos },
        scrollIntoView: true,
      });
      view.focus();
    };

    root.render(
      React.createElement(MermaidBlock, {
        code: this.block.code,
        themeOverride: this.theme,
        localeOverride: this.locale,
        documentId: this.configRef.current.documentId ?? cfg.documentId ?? null,
        noteTitle: this.configRef.current.noteTitle || cfg.noteTitle || "",
        noteContent: view.state.doc.toString(),
        onChangeCode: handleChangeCode,
        onEditSource: handleEditSource,
        onNavigateUnit: (unitIndex: number) =>
          this.configRef.current.onNavigateUnit?.(unitIndex),
        onOpenWikiLink: (title: string, heading?: string) =>
          this.configRef.current.onOpenWikiLink?.(title, heading),
        onAskTutor: (prompt, unitIndex, overrideScope) =>
          this.configRef.current.onAskTutor?.(prompt, unitIndex, overrideScope),
        onCreateFlashcard: (front, back, unitIndex) =>
          this.configRef.current.onCreateFlashcardFromText?.(
            front,
            back,
            unitIndex
          ),
        onOpenCanvas: (canvas) => this.configRef.current.onOpenCanvas?.(canvas),
      })
    );

    return host;
  }

  destroy(dom: HTMLElement) {
    const root = widgetRoots.get(dom);
    if (root) {
      widgetRoots.delete(dom);
      queueMicrotask(() => {
        try {
          root.unmount();
        } catch {
          // ignore unmount race
        }
      });
    }
  }

  ignoreEvent() {
    return true;
  }
}

export function createMermaidLivePreviewExtension(
  configRef: React.MutableRefObject<MermaidPreviewConfig>,
  refreshEffect: StateEffectType<null>
): Extension {
  const buildDecorations = (
    state: EditorState,
    blocks: MermaidFenceBlock[]
  ): DecorationSet => {
    if (blocks.length === 0) return Decoration.none;

    const theme: ThemeMode = configRef.current.theme || "light";
    const locale: Locale = configRef.current.locale || "vi";

    const builder = new RangeSetBuilder<Decoration>();
    for (const block of blocks) {
      const cursorInside = state.selection.ranges.some(
        (r) => r.from <= block.to && r.to >= block.from
      );
      if (cursorInside) continue;

      builder.add(
        block.from,
        block.to,
        Decoration.replace({
          widget: new MermaidPreviewWidget(block, theme, locale, configRef),
          block: true,
        })
      );
    }
    return builder.finish();
  };

  return StateField.define<{
    blocks: MermaidFenceBlock[];
    decorations: DecorationSet;
  }>({
    create(state) {
      const blocks = findMermaidFenceBlocks(state.doc);
      return { blocks, decorations: buildDecorations(state, blocks) };
    },
    update(prev, tr) {
      let blocks = prev.blocks;
      if (tr.docChanged) {
        blocks = reuseFenceLines(tr.startState.doc, tr.newDoc, tr.changes)
          ? prev.blocks.map((block) => ({
              ...block, from: tr.changes.mapPos(block.from), to: tr.changes.mapPos(block.to),
            }))
          : findMermaidFenceBlocks(tr.newDoc);
      }
      const forced = tr.effects.some((e) => e.is(refreshEffect));
      if (tr.docChanged || tr.selection !== undefined || forced) {
        return {
          blocks,
          decorations: buildDecorations(tr.state, blocks),
        };
      }
      return prev;
    },
    provide: (f) => EditorView.decorations.from(f, (value) => value.decorations),
  });
}
