import type { JsonCanvasEdge, JsonCanvasNode } from "@/contracts";
import { computeNodesBounds } from "./canvas-geometry";
import { isNodeEffectivelyLocked } from "./canvas-layers";
import { makeCanvasId } from "./canvas-prefs";
import { cloneCustomStencil } from "./shapes/stencil-renderer";

export interface CanvasClipboardSnapshot {
  nodes: JsonCanvasNode[];
  edges: JsonCanvasEdge[];
}

export function cloneNodeDeep(n: JsonCanvasNode): JsonCanvasNode {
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

export function cloneEdgeDeep(e: JsonCanvasEdge): JsonCanvasEdge {
  return {
    ...e,
    pwFromPort: e.pwFromPort ? { ...e.pwFromPort } : undefined,
    pwToPort: e.pwToPort ? { ...e.pwToPort } : undefined,
    pwWaypoints: e.pwWaypoints?.map((wp) => ({ ...wp })),
    pwTags: e.pwTags ? [...e.pwTags] : undefined,
    pwData: e.pwData ? { ...e.pwData } : undefined,
  };
}

export function buildPastedClipboardItems(
  clip: CanvasClipboardSnapshot,
  offset: number,
  activeLayerId: string
): CanvasClipboardSnapshot {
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
  return { nodes: newNodes, edges: newEdges };
}

export function applyNodePatchByIds(
  nodes: JsonCanvasNode[],
  ids: Set<string>,
  patch: Partial<JsonCanvasNode>,
  lockedLayerIds: Set<string>,
  allowUnlock: boolean
): JsonCanvasNode[] {
  return nodes.map((n) => {
    if (!ids.has(n.id)) return n;
    if (
      !allowUnlock &&
      patch.pwLocked === undefined &&
      isNodeEffectivelyLocked(n, lockedLayerIds)
    ) {
      return n;
    }
    return { ...n, ...patch };
  });
}

export function buildGroupNodeForSelection(
  nodes: JsonCanvasNode[],
  selectedNodeIds: Set<string>,
  locale: "vi" | "en",
  activeLayerId: string
): JsonCanvasNode | null {
  const chosen = nodes.filter(
    (n) => selectedNodeIds.has(n.id) && n.type !== "group"
  );
  const bounds = computeNodesBounds(chosen);
  if (!bounds) return null;
  const pad = 32;
  const headerPad = 46;
  return {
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
}
