"use client";

import { useEffect } from "react";
import { isNodeEffectivelyLocked } from "./canvas-layers";
import { CANVAS_CLIPBOARD_MARKER } from "./useCanvasActions";
import type { CanvasController } from "./useCanvasController";

interface UseCanvasShortcutsOptions {
  shortcutsEnabled: boolean;
  ctrl: CanvasController;
  presenting?: boolean;
  onToggleFocusMode: () => void;
  onToggleSearch: () => void;
  onOpenCommandBar?: () => void;
  onOpenMetadataModal?: () => void;
  onEscape?: () => void;
  onUploadImageFile: (file: File, pos?: { x: number; y: number }) => void;
}

export function useCanvasShortcuts({
  shortcutsEnabled,
  ctrl,
  presenting = false,
  onToggleFocusMode,
  onToggleSearch,
  onOpenCommandBar,
  onOpenMetadataModal,
  onEscape,
  onUploadImageFile,
}: UseCanvasShortcutsOptions) {
  useEffect(() => {
    if (!shortcutsEnabled) {
      ctrl.setSpacePanning(false);
      return;
    }
    const isInputFocused = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      return (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        el.isContentEditable
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void ctrl.persist();
        return;
      }
      if (e.key === "F11") {
        e.preventDefault();
        onToggleFocusMode();
        return;
      }
      if (isInputFocused(e.target)) return;

      // While presenting, let CanvasPresentationBar own Space / Arrows / Escape
      if (presenting) return;

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === "z") {
        e.preventDefault();
        if (e.shiftKey) ctrl.handleRedo();
        else ctrl.handleUndo();
        return;
      }
      if (mod && key === "y") {
        e.preventDefault();
        ctrl.handleRedo();
        return;
      }
      if (mod && e.shiftKey && key === "d") {
        e.preventDefault();
        onOpenCommandBar?.();
        return;
      }
      if (mod && key === "m") {
        e.preventDefault();
        onOpenMetadataModal?.();
        return;
      }
      if (mod && key === "f") {
        e.preventDefault();
        onToggleSearch();
        return;
      }
      if (mod && key === "a") {
        e.preventDefault();
        ctrl.selectAllNodes();
        return;
      }
      if (mod && !e.shiftKey && key === "d") {
        e.preventDefault();
        ctrl.duplicateSelection();
        return;
      }
      if (mod && e.shiftKey && key === "c") {
        if (ctrl.copySelectedStyle()) {
          e.preventDefault();
        }
        return;
      }
      if (mod && e.shiftKey && key === "v") {
        if (ctrl.pasteCopiedStyle()) {
          e.preventDefault();
        }
        return;
      }
      if (mod && !e.shiftKey && key === "c") {
        if (ctrl.copySelection()) {
          e.preventDefault();
          navigator.clipboard?.writeText?.(CANVAS_CLIPBOARD_MARKER).catch(() => {});
        }
        return;
      }
      if (mod && key === "x") {
        if (ctrl.cutSelection()) {
          e.preventDefault();
          navigator.clipboard?.writeText?.(CANVAS_CLIPBOARD_MARKER).catch(() => {});
        }
        return;
      }
      if (mod && key === "g") {
        e.preventDefault();
        if (e.shiftKey) ctrl.ungroupSelectionLogical();
        else ctrl.groupSelectionLogical();
        return;
      }
      if (mod && e.shiftKey && key === "l") {
        e.preventDefault();
        const first = ctrl.data.nodes.find((n) => ctrl.selectedNodeIds.has(n.id));
        if (first) {
          ctrl.updateNodesByIds(
            ctrl.selectedNodeIds,
            { pwLocked: !first.pwLocked },
            true,
            true
          );
        }
        return;
      }
      if (mod && (e.key === "=" || e.key === "+")) {
        e.preventDefault();
        ctrl.zoomByStep(1.18);
        return;
      }
      if (mod && e.key === "-") {
        e.preventDefault();
        ctrl.zoomByStep(0.85);
        return;
      }
      if (mod && e.key === "0") {
        e.preventDefault();
        ctrl.resetZoom100();
        return;
      }
      if (mod && e.key === "]") {
        e.preventDefault();
        ctrl.reorderSelectedZ(e.shiftKey ? "front" : "forward");
        return;
      }
      if (mod && e.key === "[") {
        e.preventDefault();
        ctrl.reorderSelectedZ(e.shiftKey ? "back" : "backward");
        return;
      }
      if (!mod && e.shiftKey && (e.code === "Digit1" || e.key === "!" || e.key === "1")) {
        e.preventDefault();
        ctrl.fitView();
        return;
      }
      if (e.key === " ") {
        e.preventDefault();
        ctrl.setSpacePanning(true);
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        ctrl.deleteSelection();
        return;
      }
      if (e.key === "Escape") {
        onEscape?.();
        ctrl.clearCopiedStyle();
        ctrl.clearSelection();
        ctrl.setToolMode("select");
        return;
      }
      if (e.key === "Enter" && ctrl.selectedNodeIds.size === 1) {
        const onlyId = Array.from(ctrl.selectedNodeIds)[0];
        const node = ctrl.data.nodes.find((n) => n.id === onlyId);
        if (
          node &&
          node.type === "text" &&
          node.pwKind !== "freehand" &&
          node.pwKind !== "line" &&
          !isNodeEffectivelyLocked(node, ctrl.layerLookup.lockedLayerIds)
        ) {
          e.preventDefault();
          ctrl.setEditingNodeId(onlyId);
        }
        return;
      }
      if (!mod && !e.altKey) {
        if (key === "v") ctrl.setToolMode("select");
        else if (key === "h") ctrl.setToolMode("pan");
        else if (key === "s") ctrl.setToolMode("shape");
        else if (key === "p") ctrl.setToolMode("pen");
        else if (key === "l") ctrl.setToolMode("line");
        else if (key === "t") ctrl.addTextNodeAt();
        else if (e.key === "ArrowLeft") {
          e.preventDefault();
          ctrl.nudgeSelection(e.shiftKey ? -20 : -4, 0);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          ctrl.nudgeSelection(e.shiftKey ? 20 : 4, 0);
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          ctrl.nudgeSelection(0, e.shiftKey ? -20 : -4);
        } else if (e.key === "ArrowDown") {
          e.preventDefault();
          ctrl.nudgeSelection(0, e.shiftKey ? 20 : 4);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === " ") ctrl.setSpacePanning(false);
    };

    const onWindowBlur = () => {
      ctrl.setSpacePanning(false);
    };

    const onPaste = (e: ClipboardEvent) => {
      if (isInputFocused(e.target)) return;
      const items = e.clipboardData?.items;
      if (items) {
        for (const item of Array.from(items)) {
          if (item.type.startsWith("image/")) {
            const f = item.getAsFile();
            if (f) {
              e.preventDefault();
              onUploadImageFile(f);
              return;
            }
          }
        }
      }
      const txt = e.clipboardData?.getData("text/plain")?.trim();
      if (
        (!txt || txt === CANVAS_CLIPBOARD_MARKER) &&
        ctrl.hasInternalClipboard()
      ) {
        if (ctrl.pasteInternalClipboard(28)) {
          e.preventDefault();
          return;
        }
      }
      if (txt && txt !== CANVAS_CLIPBOARD_MARKER) {
        e.preventDefault();
        if (/^https?:\/\/\S+$/i.test(txt)) ctrl.addLinkNodeAt(txt);
        else ctrl.addTextNodeAt(undefined, txt);
        return;
      }
      if (ctrl.pasteInternalClipboard(28)) {
        e.preventDefault();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onWindowBlur);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onWindowBlur);
      window.removeEventListener("paste", onPaste);
    };
  }, [
    shortcutsEnabled,
    ctrl,
    presenting,
    onToggleFocusMode,
    onToggleSearch,
    onOpenCommandBar,
    onOpenMetadataModal,
    onEscape,
    onUploadImageFile,
  ]);
}
