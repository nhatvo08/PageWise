"use client";

import { useCallback, useRef, useState } from "react";
import type {
  CanvasEdgePathStyle,
  CanvasPort,
  JsonCanvasEdge,
  JsonCanvasNode,
  JsonCanvasSide,
} from "@/contracts";
import { getEffectiveNodeHeight, pickClosestSideOnNode } from "./canvas-geometry";
import { isNodeEffectivelyVisible } from "./canvas-layers";
import { cloneCustomStencil } from "./shapes/stencil-renderer";
import { makeCanvasId } from "./canvas-prefs";
import type { DraftConnection, DraftHoverTarget } from "./CanvasEdgesLayer";
import { findNearestConnectionPort } from "./engine/constraints";
import { getCollapsedHiddenNodeIds } from "./engine/container";
import { getFloatingPerimeterPoint } from "./engine/perimeter";
import { isHiddenByTags } from "./engine/tags";
import type { CanvasController } from "./useCanvasController";

interface UseCanvasConnectionsOptions {
  ctrlRef: React.MutableRefObject<CanvasController>;
  clientToWorld: (clientX: number, clientY: number) => { x: number; y: number };
}

function pointInNode(
  node: JsonCanvasNode,
  wx: number,
  wy: number,
  pad = 12
): boolean {
  const h = getEffectiveNodeHeight(node);
  return (
    wx >= node.x - pad &&
    wx <= node.x + node.width + pad &&
    wy >= node.y - pad &&
    wy <= node.y + h + pad
  );
}

function resolveHoverTarget(
  nodes: JsonCanvasNode[],
  anchorNodeId: string,
  wx: number,
  wy: number,
  freeAlt: boolean,
  visibility?: {
    hiddenLayerIds?: Set<string>;
    hiddenTags?: Set<string>;
  }
): DraftHoverTarget | null {
  const hiddenLayers = visibility?.hiddenLayerIds ?? new Set<string>();
  const hiddenTags = visibility?.hiddenTags ?? new Set<string>();
  const collapsedHidden = getCollapsedHiddenNodeIds(nodes);
  // Check top-most visible non-group node first
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i];
    if (n.id === anchorNodeId || n.type === "group") continue;
    if (!isNodeEffectivelyVisible(n, hiddenLayers)) continue;
    if (collapsedHidden.has(n.id) || isHiddenByTags(n, hiddenTags)) continue;
    if (n.pwKind === "freehand" || n.pwKind === "line") continue;
    if (!pointInNode(n, wx, wy, 18)) continue;

    const nearest = findNearestConnectionPort(n, wx, wy, "12", {
      includeRows: true,
      freeAlt,
    });
    const innerPad = 14;
    const nh = getEffectiveNodeHeight(n);
    const isInsideInterior =
      !freeAlt &&
      wx > n.x + innerPad &&
      wx < n.x + n.width - innerPad &&
      wy > n.y + innerPad &&
      wy < n.y + nh - innerPad &&
      nearest.dist > 22;

    if (isInsideInterior) {
      const anchor = nodes.find((x) => x.id === anchorNodeId);
      const refPt = anchor
        ? {
            x: anchor.x + anchor.width / 2,
            y: anchor.y + getEffectiveNodeHeight(anchor) / 2,
          }
        : { x: wx, y: wy };
      const fp = getFloatingPerimeterPoint(n, refPt);
      const side = pickClosestSideOnNode(n, refPt.x, refPt.y);
      return {
        nodeId: n.id,
        mode: "floating",
        side,
        offset: 0.5,
        x: fp.x,
        y: fp.y,
      };
    }

    return {
      nodeId: n.id,
      mode: "port",
      side: nearest.side,
      offset: nearest.offset ?? 0.5,
      rowIndex: nearest.rowIndex,
      x: nearest.x,
      y: nearest.y,
    };
  }
  return null;
}

export function useCanvasConnections({
  ctrlRef,
  clientToWorld,
}: UseCanvasConnectionsOptions) {
  const [draftConn, setDraftConn] = useState<DraftConnection | null>(null);
  const draftConnRef = useRef<DraftConnection | null>(null);
  draftConnRef.current = draftConn;

  const getDefaultPathStyle = (): CanvasEdgePathStyle => {
    const c = ctrlRef.current;
    return c.data.pwDiagram?.defaultEdgeStyle ?? "orthogonal";
  };

  const updateDraftCursor = useCallback(
    (cursorX: number, cursorY: number, freeAlt = false) => {
      const c = ctrlRef.current;
      setDraftConn((prev) => {
        if (!prev) return null;
        const hoverTarget = resolveHoverTarget(
          c.data.nodes,
          prev.anchorNodeId,
          cursorX,
          cursorY,
          freeAlt,
          {
            hiddenLayerIds: c.layerLookup.hiddenLayerIds,
            hiddenTags: new Set(c.data.pwHiddenTags ?? []),
          }
        );
        return { ...prev, cursorX, cursorY, freeAlt, hoverTarget };
      });
    },
    [ctrlRef]
  );

  const finishDraftOnEmptyCanvas = useCallback(
    (dc: DraftConnection) => {
      const c = ctrlRef.current;
      // If hovering a snapped target node (even if pointerup hit stage), connect to it!
      if (dc.hoverTarget) {
        const targetNode = c.data.nodes.find((n) => n.id === dc.hoverTarget?.nodeId);
        if (targetNode) {
          completeConnectWithPort(
            c,
            dc,
            targetNode,
            dc.hoverTarget.mode === "floating"
              ? { floating: true, side: dc.hoverTarget.side }
              : {
                  floating: false,
                  port: {
                    side: dc.hoverTarget.side,
                    offset: dc.hoverTarget.offset,
                    rowIndex: dc.hoverTarget.rowIndex,
                  },
                }
          );
          setDraftConn(null);
          return;
        }
      }

      if (dc.mode === "create") {
        const src = c.data.nodes.find((n) => n.id === dc.anchorNodeId);
        const w = src?.pwCustomStencil ? src.width : 200;
        const h = src?.pwCustomStencil ? getEffectiveNodeHeight(src) : 100;
        const newNode: JsonCanvasNode = {
          id: makeCanvasId("node"),
          type: "text",
          x: Math.round(dc.cursorX - w / 2),
          y: Math.round(dc.cursorY - h / 2),
          width: w,
          height: h,
          text: "",
          pwShape: src?.pwShape && src.pwShape !== "plain_text" ? src.pwShape : "rounded",
          pwShapeParams: src?.pwShapeParams ? { ...src.pwShapeParams } : undefined,
          pwCustomStencil: cloneCustomStencil(src?.pwCustomStencil),
          pwStyle: src?.pwStyle ? { ...src.pwStyle } : undefined,
          pwKind: "shape",
          pwLayerId: c.activeLayerId,
        };
        const opposite: Record<JsonCanvasSide, JsonCanvasSide> = {
          top: "bottom",
          bottom: "top",
          left: "right",
          right: "left",
        };
        const fromPort: CanvasPort = {
          side: dc.anchorSide,
          offset: dc.anchorOffset ?? 0.5,
          rowIndex: dc.anchorRowIndex,
        };
        const newEdge: JsonCanvasEdge = {
          id: makeCanvasId("edge"),
          fromNode: dc.anchorNodeId,
          fromSide: dc.anchorSide,
          pwFromPort: fromPort,
          toNode: newNode.id,
          toSide: opposite[dc.anchorSide],
          pwToPort: { side: opposite[dc.anchorSide], offset: 0.5 },
          toEnd: "arrow",
          pwPathStyle: dc.pathStyle,
          pwRounded: true,
        };
        c.mutateData((prev) => ({
          ...prev,
          nodes: [...prev.nodes, newNode],
          edges: [...prev.edges, newEdge],
        }));
        c.setSelectedNodeIds(new Set([newNode.id]));
        c.setSelectedEdgeId(null);
        c.setEditingNodeId(newNode.id);
      }
      setDraftConn(null);
    },
    [ctrlRef]
  );

  const startConnect = useCallback(
    (
      nodeId: string,
      side: JsonCanvasSide,
      e: React.PointerEvent,
      offset = 0.5,
      rowIndex?: number
    ) => {
      const w = clientToWorld(e.clientX, e.clientY);
      setDraftConn({
        mode: "create",
        anchorNodeId: nodeId,
        anchorSide: side,
        anchorOffset: offset,
        anchorRowIndex: rowIndex,
        pathStyle: getDefaultPathStyle(),
        cursorX: w.x,
        cursorY: w.y,
        freeAlt: e.altKey,
        hoverTarget: null,
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clientToWorld]
  );

  const startReconnectEdge = useCallback(
    (edge: JsonCanvasEdge, end: "from" | "to", e: React.PointerEvent) => {
      const w = clientToWorld(e.clientX, e.clientY);
      const anchorPort = end === "from" ? edge.pwToPort : edge.pwFromPort;
      setDraftConn({
        mode: end === "from" ? "reconnect-from" : "reconnect-to",
        edgeId: edge.id,
        anchorNodeId: end === "from" ? edge.toNode : edge.fromNode,
        anchorSide:
          anchorPort?.side ||
          (end === "from" ? edge.toSide || "left" : edge.fromSide || "right"),
        anchorOffset: anchorPort?.offset ?? 0.5,
        anchorRowIndex: anchorPort?.rowIndex,
        pathStyle: edge.pwPathStyle || "orthogonal",
        cursorX: w.x,
        cursorY: w.y,
        freeAlt: e.altKey,
        hoverTarget: null,
      });
    },
    [clientToWorld]
  );

  const completeConnectOnNode = useCallback(
    (
      targetNode: JsonCanvasNode,
      side?: JsonCanvasSide,
      offset?: number,
      rowIndex?: number
    ) => {
      const dc = draftConnRef.current;
      if (!dc || dc.anchorNodeId === targetNode.id) {
        setDraftConn(null);
        return;
      }
      const c = ctrlRef.current;

      if (side) {
        completeConnectWithPort(c, dc, targetNode, {
          floating: false,
          port: {
            side,
            offset: offset ?? 0.5,
            rowIndex,
          },
        });
      } else if (dc.hoverTarget && dc.hoverTarget.nodeId === targetNode.id) {
        completeConnectWithPort(
          c,
          dc,
          targetNode,
          dc.hoverTarget.mode === "floating"
            ? { floating: true, side: dc.hoverTarget.side }
            : {
                floating: false,
                port: {
                  side: dc.hoverTarget.side,
                  offset: dc.hoverTarget.offset,
                  rowIndex: dc.hoverTarget.rowIndex,
                },
              }
        );
      } else {
        const nearest = findNearestConnectionPort(
          targetNode,
          dc.cursorX,
          dc.cursorY,
          "12",
          { includeRows: true, freeAlt: dc.freeAlt }
        );
        completeConnectWithPort(c, dc, targetNode, {
          floating: false,
          port: {
            side: nearest.side,
            offset: nearest.offset ?? 0.5,
            rowIndex: nearest.rowIndex,
          },
        });
      }
      setDraftConn(null);
    },
    [ctrlRef]
  );

  return {
    draftConn,
    draftConnRef,
    updateDraftCursor,
    finishDraftOnEmptyCanvas,
    startConnect,
    startReconnectEdge,
    completeConnectOnNode,
  };
}

function completeConnectWithPort(
  c: CanvasController,
  dc: DraftConnection,
  targetNode: JsonCanvasNode,
  resolution:
    | { floating: true; side: JsonCanvasSide }
    | { floating: false; port: CanvasPort }
) {
  const fromPort: CanvasPort = {
    side: dc.anchorSide,
    offset: dc.anchorOffset ?? 0.5,
    rowIndex: dc.anchorRowIndex,
  };

  if (dc.mode === "create") {
    const edge: JsonCanvasEdge = {
      id: makeCanvasId("edge"),
      fromNode: dc.anchorNodeId,
      fromSide: fromPort.side,
      pwFromPort: fromPort,
      toNode: targetNode.id,
      toSide: resolution.floating ? resolution.side : resolution.port.side,
      pwToPort: resolution.floating ? undefined : resolution.port,
      pwFloatingTo: resolution.floating ? true : undefined,
      toEnd: "arrow",
      pwPathStyle: dc.pathStyle,
      pwRounded: true,
    };
    c.mutateData((prev) => ({ ...prev, edges: [...prev.edges, edge] }));
    c.setSelectedEdgeId(edge.id);
    c.setSelectedNodeIds(new Set());
  } else if (dc.edgeId) {
    c.mutateData((prev) => ({
      ...prev,
      edges: prev.edges.map((ed) => {
        if (ed.id !== dc.edgeId) return ed;
        if (dc.mode === "reconnect-from") {
          return {
            ...ed,
            fromNode: targetNode.id,
            fromSide: resolution.floating ? resolution.side : resolution.port.side,
            pwFromPort: resolution.floating ? undefined : resolution.port,
            pwFloatingFrom: resolution.floating ? true : undefined,
            pwWaypoints: undefined,
          };
        }
        return {
          ...ed,
          toNode: targetNode.id,
          toSide: resolution.floating ? resolution.side : resolution.port.side,
          pwToPort: resolution.floating ? undefined : resolution.port,
          pwFloatingTo: resolution.floating ? true : undefined,
          pwWaypoints: undefined,
        };
      }),
    }));
  }
}
