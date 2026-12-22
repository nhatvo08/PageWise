import { useCallback } from "react";
import type { HighlightItem, JsonCanvasData, JsonCanvasNode, NoteItem } from "@/contracts";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import { makeCanvasId } from "./canvas-prefs";

interface UseCanvasInsertArgs {
  getViewportCenter: () => { x: number; y: number; };
  activeLayerId: string;
  mutateData: (updater: (prev: JsonCanvasData) => JsonCanvasData, opts?: { recordHistory?: boolean; }) => void;
  selectCreated: (id: string, startEditing?: boolean) => void;
}

export function useCanvasInsert({ getViewportCenter, activeLayerId, mutateData, selectCreated }: UseCanvasInsertArgs) {
  const addNoteNodeAt = useCallback(
    (note: NoteItem, pos?: { x: number; y: number }) => {
      const c = pos ?? getViewportCenter();
      const node: JsonCanvasNode = {
        id: makeCanvasId("note"),
        type: "file",
        x: Math.round(c.x - 160),
        y: Math.round(c.y - 120),
        width: 320,
        height: 240,
        file: `${note.title || "Note"}.md`,
        pwNoteId: note.id,
        pwLayerId: activeLayerId,
      };
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      selectCreated(node.id, false);
      return node;
    },
    [activeLayerId, getViewportCenter, mutateData, selectCreated]
  );

  const addDocNodeAt = useCallback(
    (doc: VaultDocSummary, pos?: { x: number; y: number }, unitIndex?: number) => {
      const c = pos ?? getViewportCenter();
      const node: JsonCanvasNode = {
        id: makeCanvasId("doc"),
        type: "file",
        x: Math.round(c.x - 150),
        y: Math.round(c.y - 80),
        width: 300,
        height: 155,
        file: doc.title,
        label: unitIndex ? `${doc.title} · #${unitIndex}` : doc.title,
        pwDocId: doc.id,
        pwUnitIndex: unitIndex,
        pwLayerId: activeLayerId,
      };
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      selectCreated(node.id, false);
      return node;
    },
    [activeLayerId, getViewportCenter, mutateData, selectCreated]
  );

  const addHighlightNodeAt = useCallback(
    (hl: HighlightItem, pos?: { x: number; y: number }) => {
      const c = pos ?? getViewportCenter();
      const snippet = hl.note?.trim()
        ? `> ${hl.selectedText}\n\n${hl.note}`
        : `> ${hl.selectedText}`;
      const node: JsonCanvasNode = {
        id: makeCanvasId("hl"),
        type: "text",
        x: Math.round(c.x - 155),
        y: Math.round(c.y - 95),
        width: 310,
        height: 190,
        text: snippet,
        label: hl.documentTitle
          ? `${hl.documentTitle}${hl.unitLabel ? ` · ${hl.unitLabel}` : ""}`
          : hl.unitLabel || undefined,
        pwHighlightId: hl.id,
        pwHighlightColor: hl.color,
        pwDocId: hl.documentId,
        pwUnitIndex: hl.unitIndex ?? undefined,
        pwLayerId: activeLayerId,
      };
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      selectCreated(node.id, false);
      return node;
    },
    [activeLayerId, getViewportCenter, mutateData, selectCreated]
  );

  const addLinkNodeAt = useCallback(
    (url: string, pos?: { x: number; y: number }) => {
      const trimmed = url.trim();
      if (!trimmed) return null;
      const safeUrl = /^https?:\/\//i.test(trimmed)
        ? trimmed
        : `https://${trimmed}`;
      const c = pos ?? getViewportCenter();
      const node: JsonCanvasNode = {
        id: makeCanvasId("lnk"),
        type: "link",
        x: Math.round(c.x - 150),
        y: Math.round(c.y - 70),
        width: 300,
        height: 136,
        url: safeUrl,
        pwLayerId: activeLayerId,
      };
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      selectCreated(node.id, false);
      return node;
    },
    [activeLayerId, getViewportCenter, mutateData, selectCreated]
  );

  const addImageNodeAt = useCallback(
    (assetUrl: string, fileName: string, pos?: { x: number; y: number }) => {
      const c = pos ?? getViewportCenter();
      const node: JsonCanvasNode = {
        id: makeCanvasId("img"),
        type: "file",
        x: Math.round(c.x - 160),
        y: Math.round(c.y - 115),
        width: 320,
        height: 230,
        file: fileName,
        label: fileName,
        pwAssetUrl: assetUrl,
        pwLayerId: activeLayerId,
      };
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      selectCreated(node.id, false);
      return node;
    },
    [activeLayerId, getViewportCenter, mutateData, selectCreated]
  );

  return {
    addNoteNodeAt, addDocNodeAt, addHighlightNodeAt, addLinkNodeAt, addImageNodeAt,
  };
}
