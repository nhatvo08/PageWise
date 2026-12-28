"use client";

import React, { useState, useEffect } from "react";
import { SelectionPopover } from "./SelectionPopover";
import { useQuickAiSettings } from "./useQuickAiSettings";
import { captureSelectionLocator } from "./highlight-locator";
import type { UnitOption } from "@/lib/learning/units";
import type { DocumentDetail, TextSelectionInfo } from "./types";
import type { DocumentViewerProps } from "./DocumentViewer";

export function isEditableElement(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName?.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return true;
  if (el.isContentEditable) return true;
  if (el.closest(".cm-editor")) return true;
  return false;
}

// Isolated selection listener so setting selection NEVER re-renders the heavy document viewer
export function SelectionController({
  documentId,
  containerRef,
  currentUnitRef,
  fileType,
  units,
  locale,
  onCreateHighlight,
  onQuickAiAction,
  onInstantCloze,
  onInstantConcept,
  onInstantInsertNote,
}: {
  documentId: string;
  containerRef: React.RefObject<HTMLDivElement | null>;
  currentUnitRef: React.RefObject<number>;
  fileType: DocumentDetail["fileType"];
  units: UnitOption[];
  locale: "vi" | "en";
  onCreateHighlight: DocumentViewerProps["onCreateHighlight"];
  onQuickAiAction: DocumentViewerProps["onQuickAiAction"];
  onInstantCloze?: DocumentViewerProps["onInstantCloze"];
  onInstantConcept?: DocumentViewerProps["onInstantConcept"];
  onInstantInsertNote?: DocumentViewerProps["onInstantInsertNote"];
}) {
  const [selection, setSelection] = useState<TextSelectionInfo | null>(null);
  const quickAiSettings = useQuickAiSettings();

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleMouseUp = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        setSelection((prev) => (prev ? null : prev));
        return;
      }
      const text = sel.toString().trim();
      if (text.length < 2) {
        setSelection((prev) => (prev ? null : prev));
        return;
      }

      const anchorNode = sel.anchorNode;
      if (!anchorNode || !container.contains(anchorNode)) return;

      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;

      let el: HTMLElement | null =
        anchorNode.nodeType === Node.ELEMENT_NODE
          ? (anchorNode as HTMLElement)
          : anchorNode.parentElement;
      let unitIndex = currentUnitRef.current;
      let unitLabel =
        fileType === "pdf"
          ? locale === "vi"
            ? `Trang ${unitIndex}`
            : `Page ${unitIndex}`
          : fileType === "pptx"
            ? `Slide ${unitIndex}`
            : locale === "vi"
              ? `Mục ${unitIndex}`
              : `Section ${unitIndex}`;

      let unitEl: HTMLElement | null = null;
      while (el && el !== container) {
        if (el.dataset.unitIndex) {
          unitEl = el;
          unitIndex = Number(el.dataset.unitIndex) || unitIndex;
          unitLabel = el.dataset.unitLabel || unitLabel;
          break;
        }
        el = el.parentElement;
      }

      const matchedUnit = units.find((u) => u.unitIndex === unitIndex);
      if (matchedUnit?.displayLabel) {
        unitLabel = matchedUnit.displayLabel;
      }

      const locator = captureSelectionLocator(range, unitEl, text);

      setSelection({
        text: text.slice(0, quickAiSettings.maxSelectedChars),
        unitIndex,
        unitLabel,
        rect: {
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
        },
        locator,
      });
    };

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-selection-popover="true"]')) return;
      setSelection((prev) => (prev ? null : prev));
    };

    const dismiss = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelection(null);
    };
    window.addEventListener("keydown", dismiss);
    container.addEventListener("mouseup", handleMouseUp);
    window.addEventListener("mousedown", handleMouseDown);
    return () => {
      window.removeEventListener("keydown", dismiss);
      container.removeEventListener("mouseup", handleMouseUp);
      window.removeEventListener("mousedown", handleMouseDown);
    };
  }, [
    containerRef,
    currentUnitRef,
    fileType,
    units,
    locale,
    quickAiSettings.maxSelectedChars,
  ]);

  return (
    <SelectionPopover
      documentId={documentId}
      selection={selection}
      visibleActions={quickAiSettings.visibleActions}
      onHighlight={(color, openNote) => {
        if (!selection) return;
        onCreateHighlight(selection, color, openNote);
        setSelection(null);
        window.getSelection()?.removeAllRanges();
      }}
      onQuickAi={(action) => {
        if (!selection) return;
        onQuickAiAction(selection, action);
        setSelection(null);
        window.getSelection()?.removeAllRanges();
      }}
      onInstantCloze={
        onInstantCloze
          ? () => {
              if (!selection) return;
              onInstantCloze(selection);
              setSelection(null);
              window.getSelection()?.removeAllRanges();
            }
          : undefined
      }
      onInstantConcept={
        onInstantConcept
          ? () => {
              if (!selection) return;
              onInstantConcept(selection);
              setSelection(null);
              window.getSelection()?.removeAllRanges();
            }
          : undefined
      }
      onInstantInsertNote={
        onInstantInsertNote
          ? () => {
              if (!selection) return;
              onInstantInsertNote(selection);
              setSelection(null);
              window.getSelection()?.removeAllRanges();
            }
          : undefined
      }
    />
  );
}
