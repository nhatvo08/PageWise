import React from "react";
import { createRoot, type Root } from "react-dom/client";
import { WidgetType } from "@codemirror/view";
import type { MutableRefObject } from "react";
import { NoteAttachmentEmbedCard } from "@/components/shared/NoteAttachmentEmbed";
import type { LivePreviewCallbacks } from "./cm-live-preview-widgets";

export class AttachmentEmbedWidget extends WidgetType {
  private root: Root | null = null;

  constructor(
    readonly attachmentId: string,
    readonly label: string,
    readonly callbacksRef: MutableRefObject<LivePreviewCallbacks>
  ) {
    super();
  }

  eq(other: AttachmentEmbedWidget) {
    return (
      other.attachmentId === this.attachmentId &&
      other.label === this.label &&
      other.callbacksRef.current.locale === this.callbacksRef.current.locale
    );
  }

  toDOM() {
    const host = document.createElement("div");
    host.className = "cm-obs-attachment-embed my-1.5";
    const cb = this.callbacksRef.current;
    const root = createRoot(host);
    this.root = root;
    root.render(
      React.createElement(NoteAttachmentEmbedCard, {
        attachmentId: this.attachmentId,
        fallbackLabel: this.label,
        locale: cb.locale || "vi",
        defaultExpanded: cb.attachmentDefaultExpanded ?? false,
        onOpenDocument: cb.onOpenDocument,
        onInsertMarkdown: cb.onInsertAttachmentMarkdown,
      })
    );
    return host;
  }

  destroy(dom: HTMLElement) {
    const r = this.root;
    this.root = null;
    if (r) {
      queueMicrotask(() => {
        try {
          r.unmount();
        } catch {
          // ignore unmount race
        }
      });
    }
    dom.innerHTML = "";
  }

  ignoreEvent() {
    return true;
  }
}
