"use client";

import type { CanvasShapeType, HighlightItem, NoteItem } from "@/contracts";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import {
  findShapeDropTarget, replaceNodeShapeInData, splitEdgeWithNewShape, type DropHitTarget,
} from "./canvas-drop-helpers";
import { useCanvasStageGestures } from "./useCanvasStageGestures";
import type { useCanvasController } from "./useCanvasController";

interface UseCanvasDropArgs {
  setDropTarget: React.Dispatch<React.SetStateAction<DropHitTarget | null>>;
  g: ReturnType<typeof useCanvasStageGestures>;
  ctrl: ReturnType<typeof useCanvasController>;
  hiddenNodeIds: Set<string> | undefined;
  noteMap: Map<string, NoteItem>;
  documents: VaultDocSummary[];
  highlightMap: Map<string, HighlightItem>;
  onUploadImageFile: (file: File, pos: { x: number; y: number; }) => void;
}

export function useCanvasDrop({
  setDropTarget, g, ctrl, hiddenNodeIds, noteMap, documents, highlightMap, onUploadImageFile,
}: UseCanvasDropArgs) {
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDropTarget(null);
    const pos = g.clientToWorld(e.clientX, e.clientY);

    const shapeType = e.dataTransfer.getData("application/x-pw-shape") as CanvasShapeType;
    if (shapeType) {
      ctrl.setActiveShape(shapeType);
      const hit = findShapeDropTarget(ctrl.data, pos.x, pos.y, {
        hiddenLayerIds: ctrl.layerLookup.hiddenLayerIds,
        lockedLayerIds: ctrl.layerLookup.lockedLayerIds,
        hiddenNodeIds,
      });
      if (hit?.kind === "node") {
        ctrl.mutateData((prev) => replaceNodeShapeInData(prev, hit.id, shapeType));
        ctrl.setSelectedNodeIds(new Set([hit.id]));
        ctrl.setSelectedEdgeId(null);
        return;
      }
      if (hit?.kind === "edge") {
        let createdId: string | null = null;
        ctrl.mutateData((prev) => {
          const res = splitEdgeWithNewShape(
            prev,
            hit.id,
            shapeType,
            pos,
            ctrl.activeLayerId
          );
          if (!res) return prev;
          createdId = res.newNodeId;
          return res.data;
        });
        if (createdId) {
          ctrl.setSelectedNodeIds(new Set([createdId]));
          ctrl.setSelectedEdgeId(null);
        }
        return;
      }
      ctrl.addShapeNodeAt(shapeType, pos);
      return;
    }

    const noteId = e.dataTransfer.getData("application/x-pw-note");
    if (noteId) {
      const n = noteMap.get(noteId);
      if (n) ctrl.addNoteNodeAt(n, pos);
      return;
    }

    const docId = e.dataTransfer.getData("application/x-pw-doc");
    if (docId) {
      const doc = documents.find((d) => d.id === docId);
      if (doc) ctrl.addDocNodeAt(doc, pos);
      return;
    }

    const hlId = e.dataTransfer.getData("application/x-pw-highlight");
    if (hlId) {
      const hl = highlightMap.get(hlId);
      if (hl) ctrl.addHighlightNodeAt(hl, pos);
      return;
    }

    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      onUploadImageFile(file, pos);
      return;
    }

    const text = e.dataTransfer.getData("text/plain")?.trim();
    if (text) {
      if (/^https?:\/\/\S+$/i.test(text)) {
        ctrl.addLinkNodeAt(text, pos);
      } else {
        ctrl.addTextNodeAt(pos, text);
      }
    }
  };

  return { handleDrop };
}
