import type { MutableRefObject } from "react";
import katex from "katex";
import { WidgetType, type EditorView } from "@codemirror/view";
import type { ThemeMode } from "@/components/providers/AppProvider";
import type { NoteCanvasItem } from "@/contracts";
import type { Locale } from "@/lib/i18n/translations";

export interface LivePreviewCallbacks {
  hasNoteTitle?: (title: string) => boolean;
  onOpenWikiLink?: (targetTitle: string, heading?: string) => void;
  onOpenDocument?: (docId: string) => void;
  onNavigateUnit?: (unitIndex: number) => void;
  onClickTag?: (tag: string) => void;
  onInsertAttachmentMarkdown?: (markdown: string) => void;
  attachmentDefaultExpanded?: boolean;
  theme?: ThemeMode;
  locale?: Locale;
  documentId?: string | null;
  noteTitle?: string;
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

export class CheckboxWidget extends WidgetType {
  constructor(
    readonly checked: boolean,
    readonly pos: number
  ) {
    super();
  }

  eq(other: CheckboxWidget) {
    return other.checked === this.checked && other.pos === this.pos;
  }

  toDOM(view: EditorView) {
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = this.checked;
    input.className = "cm-obs-checkbox";
    input.addEventListener("mousedown", (e) => {
      e.preventDefault();
      let boxPos = this.pos;
      if (typeof view.posAtDOM === "function") {
        try {
          const domPos = view.posAtDOM(input);
          const line = view.state.doc.lineAt(domPos);
          const match = /^(\s*[-*+]\s+)(\[[ xX]\])/.exec(line.text);
          if (match) {
            boxPos = line.from + match[1].length;
          }
        } catch {
          // Fallback to stored pos if DOM mapping is unavailable
        }
      }
      if (boxPos < 0 || boxPos + 3 > view.state.doc.length) return;
      const currentSlice = view.state.sliceDoc(boxPos, boxPos + 3);
      if (!/^\[[ xX]\]$/.test(currentSlice)) return;
      const next = currentSlice.toLowerCase() === "[x]" ? "[ ]" : "[x]";
      view.dispatch({
        changes: { from: boxPos, to: boxPos + 3, insert: next },
      });
    });
    return input;
  }

  ignoreEvent() {
    return true;
  }
}

export class HrWidget extends WidgetType {
  toDOM() {
    const span = document.createElement("span");
    span.className = "cm-obs-hr";
    return span;
  }
}

export class ImageWidget extends WidgetType {
  constructor(
    readonly src: string,
    readonly alt: string
  ) {
    super();
  }

  eq(other: ImageWidget) {
    return other.src === this.src && other.alt === this.alt;
  }

  toDOM() {
    const wrap = document.createElement("span");
    wrap.className = "cm-obs-image-wrap";
    const img = document.createElement("img");
    img.src = this.src;
    img.alt = this.alt || "image";
    img.loading = "lazy";
    img.className = "cm-obs-image";
    wrap.appendChild(img);
    return wrap;
  }

  ignoreEvent() {
    return false;
  }
}

const mathCache = new Map<string, string>();

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderKatex(tex: string, displayMode: boolean): string {
  const key = `${displayMode ? "D" : "I"}:${tex}`;
  const cached = mathCache.get(key);
  if (cached !== undefined) return cached;

  let html: string;
  try {
    html = katex.renderToString(tex, {
      displayMode,
      throwOnError: false,
      strict: "ignore",
      trust: false,
    });
  } catch {
    html = `<span class="cm-obs-math-error">${escapeHtml(tex)}</span>`;
  }
  mathCache.set(key, html);
  if (mathCache.size > 300) {
    const oldest = mathCache.keys().next().value;
    if (oldest !== undefined) mathCache.delete(oldest);
  }
  return html;
}

export class MathWidget extends WidgetType {
  constructor(
    readonly tex: string,
    readonly displayMode: boolean,
    readonly from: number
  ) {
    super();
  }

  eq(other: MathWidget) {
    return (
      other.tex === this.tex &&
      other.displayMode === this.displayMode &&
      other.from === this.from
    );
  }

  toDOM(view: EditorView) {
    const host = document.createElement(this.displayMode ? "div" : "span");
    host.className = this.displayMode
      ? "cm-obs-math-display"
      : "cm-obs-math";
    host.innerHTML = renderKatex(this.tex, this.displayMode);
    host.title = this.displayMode ? `$$${this.tex}$$` : `$${this.tex}$`;
    host.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      let targetPos = this.from;
      if (typeof view.posAtDOM === "function") {
        try {
          targetPos = view.posAtDOM(host);
        } catch {
          // Fallback to stored offset
        }
      }
      const anchor = Math.max(0, Math.min(targetPos, view.state.doc.length));
      view.dispatch({ selection: { anchor } });
      view.focus();
    });
    return host;
  }

  ignoreEvent() {
    return true;
  }
}

export class MarkdownLinkWidget extends WidgetType {
  constructor(
    readonly text: string,
    readonly url: string,
    readonly from: number
  ) {
    super();
  }

  eq(other: MarkdownLinkWidget) {
    return (
      other.text === this.text &&
      other.url === this.url &&
      other.from === this.from
    );
  }

  toDOM() {
    const span = document.createElement("span");
    span.className = "cm-obs-markdown-link";
    span.textContent = this.text;
    span.title = `${this.text} (${this.url})`;
    span.setAttribute("role", "link");
    span.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!/^(https?:|mailto:)/i.test(this.url)) return;
      window.open(this.url, "_blank", "noopener,noreferrer");
    });
    return span;
  }

  ignoreEvent() {
    return true;
  }
}

export type ChipKind = "unit" | "doc" | "wiki" | "tag";

export interface ChipPayload {
  unitIndex?: number;
  docId?: string;
  title?: string;
  heading?: string;
  tag?: string;
}

export class InlineChipWidget extends WidgetType {
  constructor(
    readonly text: string,
    readonly className: string,
    readonly kind: ChipKind,
    readonly payload: ChipPayload,
    readonly callbacksRef: MutableRefObject<LivePreviewCallbacks>
  ) {
    super();
  }

  eq(other: InlineChipWidget) {
    return (
      other.text === this.text &&
      other.className === this.className &&
      other.kind === this.kind &&
      other.payload.unitIndex === this.payload.unitIndex &&
      other.payload.docId === this.payload.docId &&
      other.payload.title === this.payload.title &&
      other.payload.heading === this.payload.heading &&
      other.payload.tag === this.payload.tag
    );
  }

  toDOM() {
    const span = document.createElement("span");
    span.className = this.className;
    span.textContent = this.text;
    span.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const callbacks = this.callbacksRef.current;
      if (this.kind === "unit" && this.payload.unitIndex !== undefined) {
        callbacks.onNavigateUnit?.(this.payload.unitIndex);
      } else if (this.kind === "doc" && this.payload.docId) {
        callbacks.onOpenDocument?.(this.payload.docId);
      } else if (this.kind === "wiki" && this.payload.title) {
        callbacks.onOpenWikiLink?.(
          this.payload.title,
          this.payload.heading || undefined
        );
      } else if (this.kind === "tag" && this.payload.tag) {
        callbacks.onClickTag?.(this.payload.tag);
      }
    });
    return span;
  }

  ignoreEvent() {
    return true;
  }
}
