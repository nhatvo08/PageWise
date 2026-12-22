import { StateEffect, type Extension, type Text } from "@codemirror/state";
import { type DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import type React from "react";
import { getFencedCodeLines } from "./cm-markdown-utils";
import { type LivePreviewCallbacks } from "./cm-live-preview-widgets";
import { createMermaidLivePreviewExtension } from "./cm-mermaid-preview";
import { buildLiveDecorations } from "./live-decorations";

export type { LivePreviewCallbacks } from "./cm-live-preview-widgets";

export const refreshLivePreviewEffect = StateEffect.define<null>();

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
    // Composition can finish with a refresh effect and no further doc change.
    this.refreshFences(update.view);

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
