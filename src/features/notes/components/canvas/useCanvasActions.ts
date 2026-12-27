"use client";

import { useCallback, useRef, useState } from "react";
import type {
  CanvasNodeStyle,
  JsonCanvasData,
  JsonCanvasEdge,
  JsonCanvasNode,
} from "@/contracts";
import { isNodeEffectivelyLocked } from "./canvas-layers";
import {
  applyNodePatchByIds,
  buildGroupNodeForSelection,
  buildPastedClipboardItems,
  cloneEdgeDeep,
  cloneNodeDeep,
  type CanvasClipboardSnapshot,
} from "./useCanvasActionsHelpers";
import { useCanvasArrangeActions } from "./useCanvasArrangeActions";

interface UseCanvasActionsOptions {
  locale: "vi" | "en";
  activeLayerId: string;
  lockedLayerIds: Set<string>;
  selectedNodeIds: Set<string>;
  selectedEdgeId: string | null;
  latestRef: React.MutableRefObject<{
    id: string;
    title: string;
    data: JsonCanvasData;
  }>;
  mutateData: (
    updater: (prev: JsonCanvasData) => JsonCanvasData,
    opts?: { recordHistory?: boolean; scheduleSave?: boolean }
  ) => void;
  setSelectedNodeIds: React.Dispatch<React.SetStateAction<Set<string>>>;
  setSelectedEdgeId: (id: string | null) => void;
  setEditingNodeId: (id: string | null) => void;
  setEditingEdgeId: (id: string | null) => void;
  getViewportCenter: () => { x: number; y: number };
  fitView: (targetNodes?: JsonCanvasNode[]) => void;
}

function useCanvasClipboardActions(params: {
  activeLayerId: string;
  selectedNodeIds: Set<string>;
  latestRef: UseCanvasActionsOptions["latestRef"];
  mutateData: UseCanvasActionsOptions["mutateData"];
  setSelectedNodeIds: UseCanvasActionsOptions["setSelectedNodeIds"];
  setSelectedEdgeId: UseCanvasActionsOptions["setSelectedEdgeId"];
  deleteSelection: () => void;
}) {
  const {
    activeLayerId,
    selectedNodeIds,
    latestRef,
    mutateData,
    setSelectedNodeIds,
    setSelectedEdgeId,
    deleteSelection,
  } = params;
  const clipboardRef = useRef<CanvasClipboardSnapshot | null>(null);

  const copySelection = useCallback(() => {
    if (selectedNodeIds.size === 0) return false;
    const cur = latestRef.current.data;
    const copiedNodes = cur.nodes.filter((n) => selectedNodeIds.has(n.id));
    if (copiedNodes.length === 0) return false;
    const copiedEdges = cur.edges.filter(
      (e) => selectedNodeIds.has(e.fromNode) && selectedNodeIds.has(e.toNode)
    );
    clipboardRef.current = {
      nodes: copiedNodes.map(cloneNodeDeep),
      edges: copiedEdges.map(cloneEdgeDeep),
    };
    return true;
  }, [selectedNodeIds, latestRef]);

  const cutSelection = useCallback(() => {
    if (!copySelection()) return false;
    deleteSelection();
    return true;
  }, [copySelection, deleteSelection]);

  const hasInternalClipboard = useCallback(
    () => Boolean(clipboardRef.current && clipboardRef.current.nodes.length > 0),
    []
  );

  const pasteInternalClipboard = useCallback(
    (offset = 28) => {
      const clip = clipboardRef.current;
      if (!clip || clip.nodes.length === 0) return false;
      const { nodes: newNodes, edges: newEdges } = buildPastedClipboardItems(
        clip,
        offset,
        activeLayerId
      );
      mutateData((prev) => ({
        ...prev,
        nodes: [...prev.nodes, ...newNodes],
        edges: [...prev.edges, ...newEdges],
      }));
      setSelectedNodeIds(new Set(newNodes.map((n) => n.id)));
      setSelectedEdgeId(null);
      clipboardRef.current = { nodes: newNodes, edges: newEdges };
      return true;
    },
    [activeLayerId, mutateData, setSelectedNodeIds, setSelectedEdgeId]
  );

  const duplicateSelection = useCallback(() => {
    if (copySelection()) pasteInternalClipboard(28);
  }, [copySelection, pasteInternalClipboard]);

  return {
    copySelection,
    cutSelection,
    hasInternalClipboard,
    pasteInternalClipboard,
    duplicateSelection,
  };
}

function useCanvasStyleClipboard(params: {
  selectedNodeIds: Set<string>;
  lockedLayerIds: Set<string>;
  latestRef: UseCanvasActionsOptions["latestRef"];
  mutateData: UseCanvasActionsOptions["mutateData"];
}) {
  const { selectedNodeIds, lockedLayerIds, latestRef, mutateData } = params;
  const [copiedStyle, setCopiedStyle] = useState<{
    style: CanvasNodeStyle;
    color?: string;
  } | null>(null);

  const copySelectedStyle = useCallback(() => {
    const first = latestRef.current.data.nodes.find((n) =>
      selectedNodeIds.has(n.id)
    );
    if (!first) return false;
    setCopiedStyle({
      style: { ...(first.pwStyle ?? {}) },
      color: first.color,
    });
    return true;
  }, [selectedNodeIds, latestRef]);

  const pasteCopiedStyle = useCallback(() => {
    if (!copiedStyle || selectedNodeIds.size === 0) return false;
    mutateData((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) =>
        selectedNodeIds.has(n.id) && !isNodeEffectivelyLocked(n, lockedLayerIds)
          ? {
              ...n,
              color: copiedStyle.color,
              pwStyle: { ...copiedStyle.style },
            }
          : n
      ),
    }));
    return true;
  }, [copiedStyle, selectedNodeIds, lockedLayerIds, mutateData]);

  const clearCopiedStyle = useCallback(() => {
    setCopiedStyle(null);
  }, []);

  return { copiedStyle, copySelectedStyle, pasteCopiedStyle, clearCopiedStyle };
}

export const CANVAS_CLIPBOARD_MARKER = "__pw_canvas_clip__";

export function useCanvasActions({
  locale,
  activeLayerId,
  lockedLayerIds,
  selectedNodeIds,
  selectedEdgeId,
  latestRef,
  mutateData,
  setSelectedNodeIds,
  setSelectedEdgeId,
  setEditingNodeId,
  setEditingEdgeId,
  getViewportCenter,
  fitView,
}: UseCanvasActionsOptions) {
  const updateNodesByIds = useCallback(
    (
      ids: Set<string>,
      patch: Partial<JsonCanvasNode>,
      recordHistory = true,
      allowUnlock = false
    ) => {
      mutateData(
        (prev) => ({
          ...prev,
          nodes: applyNodePatchByIds(prev.nodes, ids, patch, lockedLayerIds, allowUnlock),
        }),
        { recordHistory }
      );
    },
    [mutateData, lockedLayerIds]
  );

  const updateEdgeById = useCallback(
    (edgeId: string, patch: Partial<JsonCanvasEdge>) => {
      mutateData((prev) => ({
        ...prev,
        edges: prev.edges.map((e) => (e.id === edgeId ? { ...e, ...patch } : e)),
      }));
    },
    [mutateData]
  );

  const deleteSelection = useCallback(() => {
    if (selectedNodeIds.size > 0) {
      const removable = new Set(
        latestRef.current.data.nodes
          .filter(
            (n) =>
              selectedNodeIds.has(n.id) &&
              !isNodeEffectivelyLocked(n, lockedLayerIds)
          )
          .map((n) => n.id)
      );
      if (removable.size === 0) return;
      mutateData((prev) => ({
        ...prev,
        nodes: prev.nodes.filter((n) => !removable.has(n.id)),
        edges: prev.edges.filter(
          (ed) => !removable.has(ed.fromNode) && !removable.has(ed.toNode)
        ),
      }));
      setSelectedNodeIds((prev) => {
        const next = new Set(prev);
        for (const id of removable) next.delete(id);
        return next;
      });
      setEditingNodeId(null);
    } else if (selectedEdgeId) {
      const targetEdge = selectedEdgeId;
      mutateData((prev) => ({
        ...prev,
        edges: prev.edges.filter((ed) => ed.id !== targetEdge),
      }));
      setSelectedEdgeId(null);
      setEditingEdgeId(null);
    }
  }, [
    selectedNodeIds,
    selectedEdgeId,
    latestRef,
    lockedLayerIds,
    mutateData,
    setSelectedNodeIds,
    setSelectedEdgeId,
    setEditingNodeId,
    setEditingEdgeId,
  ]);

  const clipboard = useCanvasClipboardActions({
    activeLayerId,
    selectedNodeIds,
    latestRef,
    mutateData,
    setSelectedNodeIds,
    setSelectedEdgeId,
    deleteSelection,
  });

  const styleClipboard = useCanvasStyleClipboard({
    selectedNodeIds,
    lockedLayerIds,
    latestRef,
    mutateData,
  });

  const nudgeSelection = useCallback(
    (dx: number, dy: number) => {
      if (selectedNodeIds.size === 0) return;
      mutateData((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) =>
          selectedNodeIds.has(n.id) && !isNodeEffectivelyLocked(n, lockedLayerIds)
            ? { ...n, x: n.x + dx, y: n.y + dy }
            : n
        ),
      }));
    },
    [selectedNodeIds, lockedLayerIds, mutateData]
  );

  const groupSelection = useCallback(() => {
    const grp = buildGroupNodeForSelection(
      latestRef.current.data.nodes,
      selectedNodeIds,
      locale,
      activeLayerId
    );
    if (!grp) return;
    mutateData((prev) => ({ ...prev, nodes: [grp, ...prev.nodes] }));
    setSelectedNodeIds(new Set([grp.id]));
  }, [activeLayerId, selectedNodeIds, locale, latestRef, mutateData, setSelectedNodeIds]);

  const arrange = useCanvasArrangeActions({
    locale,
    activeLayerId,
    lockedLayerIds,
    selectedNodeIds,
    mutateData,
    setSelectedNodeIds,
    setSelectedEdgeId,
    getViewportCenter,
    fitView,
  });

  return {
    ...styleClipboard,
    updateNodesByIds,
    updateEdgeById,
    deleteSelection,
    ...clipboard,
    nudgeSelection,
    groupSelection,
    ...arrange,
  };
}
