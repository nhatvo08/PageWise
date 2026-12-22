"use client";

import { useCallback, useRef, useState } from "react";
import type {
  CanvasNodeStyle,
  JsonCanvasData,
  JsonCanvasEdge,
  JsonCanvasNode,
} from "@/contracts";
import { computeNodesBounds } from "./canvas-geometry";
import { isNodeEffectivelyLocked } from "./canvas-layers";
import { makeCanvasId } from "./canvas-prefs";
import { cloneCustomStencil } from "./shapes/stencil-renderer";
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

function cloneNodeDeep(n: JsonCanvasNode): JsonCanvasNode {
  return {
    ...n,
    pwShapeParams: n.pwShapeParams ? { ...n.pwShapeParams } : undefined,
    pwStyle: n.pwStyle ? { ...n.pwStyle } : undefined,
    pwPathPoints: n.pwPathPoints?.map((pt) => ({ ...pt })),
    pwTableRows: n.pwTableRows ? [...n.pwTableRows] : undefined,
    pwTags: n.pwTags ? [...n.pwTags] : undefined,
    pwData: n.pwData ? { ...n.pwData } : undefined,
    pwTableData: n.pwTableData
      ? {
          ...n.pwTableData,
          rows: n.pwTableData.rows.map((r) => [...r]),
          colWidths: n.pwTableData.colWidths ? [...n.pwTableData.colWidths] : undefined,
        }
      : undefined,
    pwCustomStencil: cloneCustomStencil(n.pwCustomStencil),
  };
}

function cloneEdgeDeep(e: JsonCanvasEdge): JsonCanvasEdge {
  return {
    ...e,
    pwFromPort: e.pwFromPort ? { ...e.pwFromPort } : undefined,
    pwToPort: e.pwToPort ? { ...e.pwToPort } : undefined,
    pwWaypoints: e.pwWaypoints?.map((wp) => ({ ...wp })),
    pwTags: e.pwTags ? [...e.pwTags] : undefined,
    pwData: e.pwData ? { ...e.pwData } : undefined,
  };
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
  const [copiedStyle, setCopiedStyle] = useState<{
    style: CanvasNodeStyle;
    color?: string;
  } | null>(null);
  const clipboardRef = useRef<{
    nodes: JsonCanvasNode[];
    edges: JsonCanvasEdge[];
  } | null>(null);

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
          nodes: prev.nodes.map((n) => {
            if (!ids.has(n.id)) return n;
            if (
              !allowUnlock &&
              patch.pwLocked === undefined &&
              isNodeEffectivelyLocked(n, lockedLayerIds)
            ) {
              return n;
            }
            return { ...n, ...patch };
          }),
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
      const idMap = new Map<string, string>();
      const groupIdMap = new Map<string, string>();
      for (const n of clip.nodes) {
        idMap.set(n.id, makeCanvasId(n.type === "group" ? "grp" : "node"));
      }
      const newNodes = clip.nodes.map((n) => {
        const cloned = cloneNodeDeep(n);
        const newId = idMap.get(n.id)!;
        let nextGroupId = n.pwGroupId;
        if (n.pwGroupId) {
          if (!groupIdMap.has(n.pwGroupId)) {
            groupIdMap.set(n.pwGroupId, makeCanvasId("lgrp"));
          }
          nextGroupId = groupIdMap.get(n.pwGroupId);
        }
        const nextParentId =
          n.pwParentId && idMap.has(n.pwParentId)
            ? idMap.get(n.pwParentId)
            : undefined;
        return {
          ...cloned,
          id: newId,
          x: n.x + offset,
          y: n.y + offset,
          pwLocked: false,
          pwGroupId: nextGroupId,
          pwParentId: nextParentId,
          pwLayerId: activeLayerId,
        };
      });
      const newEdges = clip.edges
        .filter((e) => idMap.has(e.fromNode) && idMap.has(e.toNode))
        .map((e) => {
          const cloned = cloneEdgeDeep(e);
          return {
            ...cloned,
            id: makeCanvasId("edge"),
            fromNode: idMap.get(e.fromNode)!,
            toNode: idMap.get(e.toNode)!,
            pwWaypoints: cloned.pwWaypoints?.map((wp) => ({
              x: wp.x + offset,
              y: wp.y + offset,
            })),
          };
        });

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

  const groupSelection = useCallback(() => {
    const chosen = latestRef.current.data.nodes.filter(
      (n) => selectedNodeIds.has(n.id) && n.type !== "group"
    );
    const bounds = computeNodesBounds(chosen);
    if (!bounds) return;
    const pad = 32;
    const headerPad = 46;
    const grp: JsonCanvasNode = {
      id: makeCanvasId("grp"),
      type: "group",
      x: Math.round(bounds.x - pad),
      y: Math.round(bounds.y - headerPad),
      width: Math.round(bounds.width + pad * 2),
      height: Math.round(bounds.height + headerPad + pad),
      label: locale === "vi" ? "Nhóm" : "Group",
      color: "5",
      pwLayerId: activeLayerId,
    };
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
    copiedStyle,
    copySelectedStyle,
    pasteCopiedStyle,
    clearCopiedStyle,
    updateNodesByIds,
    updateEdgeById,
    deleteSelection,
    copySelection,
    cutSelection,
    hasInternalClipboard,
    pasteInternalClipboard,
    duplicateSelection,
    nudgeSelection,
    groupSelection,
    ...arrange,
  };
}
