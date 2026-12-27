"use client";

import { useEffect } from "react";
import { isNodeEffectivelyLocked } from "./canvas-layers";
import type { CanvasToolMode } from "./canvas-prefs";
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

const TOOL_KEY_MAP: Record<string, CanvasToolMode> = {
  v: "select",
  h: "pan",
  s: "shape",
  p: "pen",
  l: "line",
};

const ARROW_NUDGE_DIR: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

function isInputFocused(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    el.isContentEditable
  );
}

function handleModEditShortcut(
  e: KeyboardEvent,
  key: string,
  ctrl: CanvasController
): boolean {
  if (key === "z") {
    e.preventDefault();
    if (e.shiftKey) ctrl.handleRedo();
    else ctrl.handleUndo();
    return true;
  }
  if (key === "y") {
    e.preventDefault();
    ctrl.handleRedo();
    return true;
  }
  if (key === "a") {
    e.preventDefault();
    ctrl.selectAllNodes();
    return true;
  }
  if (!e.shiftKey && key === "d") {
    e.preventDefault();
    ctrl.duplicateSelection();
    return true;
  }
  if (e.shiftKey && key === "c") {
    if (ctrl.copySelectedStyle()) e.preventDefault();
    return true;
  }
  if (e.shiftKey && key === "v") {
    if (ctrl.pasteCopiedStyle()) e.preventDefault();
    return true;
  }
  if (!e.shiftKey && key === "c") {
    if (ctrl.copySelection()) {
      e.preventDefault();
      navigator.clipboard?.writeText?.(CANVAS_CLIPBOARD_MARKER).catch(() => {});
    }
    return true;
  }
  if (key === "x") {
    if (ctrl.cutSelection()) {
      e.preventDefault();
      navigator.clipboard?.writeText?.(CANVAS_CLIPBOARD_MARKER).catch(() => {});
    }
    return true;
  }
  if (key === "g") {
    e.preventDefault();
    if (e.shiftKey) ctrl.ungroupSelectionLogical();
    else ctrl.groupSelectionLogical();
    return true;
  }
  if (e.shiftKey && key === "l") {
    e.preventDefault();
    const first = ctrl.data.nodes.find((n) => ctrl.selectedNodeIds.has(n.id));
    if (first) {
      ctrl.updateNodesByIds(ctrl.selectedNodeIds, { pwLocked: !first.pwLocked }, true, true);
    }
    return true;
  }
  return false;
}

function handleModViewShortcut(
  e: KeyboardEvent,
  key: string,
  ctx: Pick<
    UseCanvasShortcutsOptions,
    "ctrl" | "onOpenCommandBar" | "onOpenMetadataModal" | "onToggleSearch"
  >
): boolean {
  const { ctrl, onOpenCommandBar, onOpenMetadataModal, onToggleSearch } = ctx;
  if (e.shiftKey && key === "d") {
    e.preventDefault();
    onOpenCommandBar?.();
    return true;
  }
  if (key === "m") {
    e.preventDefault();
    onOpenMetadataModal?.();
    return true;
  }
  if (key === "f") {
    e.preventDefault();
    onToggleSearch();
    return true;
  }
  if (e.key === "=" || e.key === "+") {
    e.preventDefault();
    ctrl.zoomByStep(1.18);
    return true;
  }
  if (e.key === "-") {
    e.preventDefault();
    ctrl.zoomByStep(0.85);
    return true;
  }
  if (e.key === "0") {
    e.preventDefault();
    ctrl.resetZoom100();
    return true;
  }
  if (e.key === "]") {
    e.preventDefault();
    ctrl.reorderSelectedZ(e.shiftKey ? "front" : "forward");
    return true;
  }
  if (e.key === "[") {
    e.preventDefault();
    ctrl.reorderSelectedZ(e.shiftKey ? "back" : "backward");
    return true;
  }
  return false;
}

function handlePlainKeyDown(
  e: KeyboardEvent,
  key: string,
  mod: boolean,
  ctrl: CanvasController,
  onEscape?: () => void
) {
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
  if (mod || e.altKey) return;
  const nextTool = TOOL_KEY_MAP[key];
  if (nextTool) {
    ctrl.setToolMode(nextTool);
    return;
  }
  if (key === "t") {
    ctrl.addTextNodeAt();
    return;
  }
  const nudge = ARROW_NUDGE_DIR[e.key];
  if (nudge) {
    e.preventDefault();
    const step = e.shiftKey ? 20 : 4;
    ctrl.nudgeSelection(nudge[0] * step, nudge[1] * step);
  }
}

function handleCanvasKeyDown(
  e: KeyboardEvent,
  ctx: Omit<UseCanvasShortcutsOptions, "shortcutsEnabled" | "onUploadImageFile">
) {
  const { ctrl, presenting, onToggleFocusMode, onEscape } = ctx;
  const mod = e.ctrlKey || e.metaKey;
  const key = e.key.toLowerCase();

  if (mod && key === "s") {
    e.preventDefault();
    void ctrl.persist();
    return;
  }
  if (e.key === "F11") {
    e.preventDefault();
    onToggleFocusMode();
    return;
  }
  if (isInputFocused(e.target) || presenting) return;

  if (mod) {
    if (handleModEditShortcut(e, key, ctrl)) return;
    if (handleModViewShortcut(e, key, ctx)) return;
  }
  handlePlainKeyDown(e, key, mod, ctrl, onEscape);
}

function handleCanvasPaste(
  e: ClipboardEvent,
  ctrl: CanvasController,
  onUploadImageFile: (file: File, pos?: { x: number; y: number }) => void
) {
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
  if ((!txt || txt === CANVAS_CLIPBOARD_MARKER) && ctrl.hasInternalClipboard()) {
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
    const onKeyDown = (e: KeyboardEvent) =>
      handleCanvasKeyDown(e, {
        ctrl,
        presenting,
        onToggleFocusMode,
        onToggleSearch,
        onOpenCommandBar,
        onOpenMetadataModal,
        onEscape,
      });
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === " ") ctrl.setSpacePanning(false);
    };
    const onWindowBlur = () => {
      ctrl.setSpacePanning(false);
    };
    const onPaste = (e: ClipboardEvent) =>
      handleCanvasPaste(e, ctrl, onUploadImageFile);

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
