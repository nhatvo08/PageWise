import { useCallback } from "react";
import type {
  CanvasShapeType, JsonCanvasData, JsonCanvasNode, JsonCanvasSide,
} from "@/contracts";
import { makeCanvasId } from "./canvas-prefs";
import type { ScratchpadItem } from "./canvas-scratchpad";
import type { CustomLibraryStencil } from "./engine/custom-stencils";
import { createDefaultTableNode } from "./engine/geometry-helpers";
import { useCanvasInsert } from "./useCanvasInsert";
import {
  buildCustomStencilNode,
  buildGroupNode,
  buildQuickClonePair,
  buildScratchpadNodes,
  buildShapeNode,
  buildStrokeNode,
  buildTextNode,
  type StrokeNodePayload,
} from "./useCanvasNodeCreatorsHelpers";

interface UseCanvasNodeCreatorsOptions {
  locale: "vi" | "en";
  activeLayerId: string;
  defaultEdgeStyle?: "bezier" | "straight" | "orthogonal";
  getViewportCenter: () => { x: number; y: number };
  mutateData: (
    updater: (prev: JsonCanvasData) => JsonCanvasData,
    opts?: { recordHistory?: boolean }
  ) => void;
  setSelectedNodeIds: (ids: Set<string>) => void;
  setSelectedEdgeId: (id: string | null) => void;
  setEditingNodeId: (id: string | null) => void;
}

export function useCanvasNodeCreators({
  locale,
  activeLayerId,
  defaultEdgeStyle = "orthogonal",
  getViewportCenter,
  mutateData,
  setSelectedNodeIds,
  setSelectedEdgeId,
  setEditingNodeId,
}: UseCanvasNodeCreatorsOptions) {
  const selectCreated = useCallback(
    (id: string, startEditing = false) => {
      setSelectedNodeIds(new Set([id]));
      setSelectedEdgeId(null);
      if (startEditing) setEditingNodeId(id);
    },
    [setSelectedNodeIds, setSelectedEdgeId, setEditingNodeId]
  );

  const addTextNodeAt = useCallback(
    (pos?: { x: number; y: number }, initialText = "") => {
      const node = buildTextNode(pos ?? getViewportCenter(), initialText, activeLayerId);
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      selectCreated(node.id, true);
      return node;
    },
    [activeLayerId, getViewportCenter, mutateData, selectCreated]
  );

  const addShapeNodeAt = useCallback(
    (
      shape: CanvasShapeType,
      pos?: { x: number; y: number },
      customSize?: { width: number; height: number }
    ) => {
      const { node, shouldEdit } = buildShapeNode(
        shape,
        pos ?? getViewportCenter(),
        customSize,
        activeLayerId
      );
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      selectCreated(node.id, shouldEdit);
      return node;
    },
    [activeLayerId, getViewportCenter, mutateData, selectCreated]
  );

  const addScratchpadItemAt = useCallback(
    (item: ScratchpadItem, pos?: { x: number; y: number }) => {
      const { nodes, isGroup } = buildScratchpadNodes(
        item,
        pos ?? getViewportCenter(),
        activeLayerId
      );
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, ...nodes] }));
      if (isGroup) {
        setSelectedNodeIds(new Set(nodes.map((n) => n.id)));
        setSelectedEdgeId(null);
      } else {
        selectCreated(nodes[0].id, false);
      }
      return nodes[0];
    },
    [activeLayerId, getViewportCenter, mutateData, selectCreated, setSelectedEdgeId, setSelectedNodeIds]
  );

  const addStrokeNode = useCallback(
    (payload: StrokeNodePayload) => {
      const node = buildStrokeNode(payload, activeLayerId);
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      selectCreated(node.id, false);
      return node;
    },
    [activeLayerId, mutateData, selectCreated]
  );

  const addGroupNodeAt = useCallback(
    (pos?: { x: number; y: number }) => {
      const node = buildGroupNode(pos ?? getViewportCenter(), activeLayerId, locale);
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      selectCreated(node.id, false);
      return node;
    },
    [activeLayerId, getViewportCenter, locale, mutateData, selectCreated]
  );

  const {
    addNoteNodeAt, addDocNodeAt, addHighlightNodeAt, addLinkNodeAt, addImageNodeAt,
  } = useCanvasInsert({ getViewportCenter, activeLayerId, mutateData, selectCreated });

  /**
   * Draw.io signature feature: clicking one of the 4 hover directional arrows
   * clones the shape in that direction and connects it with a clean orthogonal edge!
   */
  const quickCloneFromNode = useCallback(
    (source: JsonCanvasNode, side: JsonCanvasSide) => {
      const { newNode, newEdge } = buildQuickClonePair(
        source,
        side,
        activeLayerId,
        defaultEdgeStyle
      );
      mutateData((prev) => ({
        ...prev,
        nodes: [...prev.nodes, newNode],
        edges: [...prev.edges, newEdge],
      }));
      selectCreated(newNode.id, true);
      return newNode;
    },
    [activeLayerId, defaultEdgeStyle, mutateData, selectCreated]
  );

  const addCustomStencilAt = useCallback(
    (stencil: CustomLibraryStencil, pos?: { x: number; y: number }) => {
      const node = buildCustomStencilNode(
        stencil,
        pos ?? getViewportCenter(),
        activeLayerId
      );
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      selectCreated(node.id, false);
      return node;
    },
    [activeLayerId, getViewportCenter, mutateData, selectCreated]
  );

  const addTableNodeAt = useCallback(
    (pos?: { x: number; y: number }) => {
      const c = pos ?? getViewportCenter();
      const node = createDefaultTableNode(makeCanvasId("tbl"), c, activeLayerId, locale);
      mutateData((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
      selectCreated(node.id, false);
      return node;
    },
    [activeLayerId, getViewportCenter, locale, mutateData, selectCreated]
  );

  return {
    addTextNodeAt,
    addShapeNodeAt,
    addScratchpadItemAt,
    addCustomStencilAt,
    addTableNodeAt,
    addStrokeNode,
    addGroupNodeAt,
    addNoteNodeAt,
    addDocNodeAt,
    addHighlightNodeAt,
    addLinkNodeAt,
    addImageNodeAt,
    quickCloneFromNode,
  };
}
