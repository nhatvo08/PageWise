"use client";

import { useMemo } from "react";
import type { JsonCanvasEdge, JsonCanvasNode } from "@/contracts";
import { pickAutoSides, resolveCanvasColor } from "./canvas-colors";
import { getEffectiveNodeHeight } from "./canvas-geometry";
import {
  buildRoutedEdgePath, getPortAnchorPoint, resolveEdgeArrowHead, resolveEdgePort,
} from "./canvas-routing";
import { getFloatingPerimeterPoint } from "./engine/perimeter";

interface UseRenderedEdgesArgs {
  visibleEdges: JsonCanvasEdge[];
  reconnectingId: string | undefined;
  nodeMap: Map<string, JsonCanvasNode>;
  nodes: JsonCanvasNode[];
  hiddenNodeIds: Set<string> | undefined;
  hiddenLayerIds: Set<string> | undefined;
  selectedEdgeId: string | null;
}

export function useRenderedEdges({
  visibleEdges, reconnectingId, nodeMap, nodes, hiddenNodeIds, hiddenLayerIds, selectedEdgeId,
}: UseRenderedEdgesArgs) {
  const renderedEdges = useMemo(() => {
    return visibleEdges
      .map((edge) => {
        if (reconnectingId === edge.id) return null;
        const from = nodeMap.get(edge.fromNode);
        const to = nodeMap.get(edge.toNode);
        if (!from || !to) return null;

        const auto = pickAutoSides(from, to);
        const fromPort = resolveEdgePort(edge.fromSide, edge.pwFromPort, auto.fromSide);
        const toPort = resolveEdgePort(edge.toSide, edge.pwToPort, auto.toSide);
        const toCenter = {
          x: to.x + to.width / 2,
          y: to.y + getEffectiveNodeHeight(to) / 2,
        };
        const fromCenter = {
          x: from.x + from.width / 2,
          y: from.y + getEffectiveNodeHeight(from) / 2,
        };
        const p1 = edge.pwFloatingFrom
          ? getFloatingPerimeterPoint(from, toCenter)
          : getPortAnchorPoint(from, fromPort.side, fromPort.offset, fromPort.rowIndex);
        const p2 = edge.pwFloatingTo
          ? getFloatingPerimeterPoint(to, fromCenter)
          : getPortAnchorPoint(to, toPort.side, toPort.offset, toPort.rowIndex);

        const obstacles = edge.pwAutoRoute
          ? nodes.filter(
              (n) =>
                n.id !== from.id &&
                n.id !== to.id &&
                n.type !== "group" &&
                !n.pwHidden &&
                !hiddenNodeIds?.has(n.id) &&
                !hiddenLayerIds?.has(n.pwLayerId || "layer_default")
            )
          : undefined;

        const routed = buildRoutedEdgePath(
          p1,
          fromPort.side,
          p2,
          toPort.side,
          edge.pwPathStyle || "bezier",
          {
            waypoints: edge.pwWaypoints,
            obstacles,
            autoRoute: edge.pwAutoRoute,
            rounded: edge.pwRounded,
            labelOffset: edge.pwLabelOffset,
          }
        );

        const selected = selectedEdgeId === edge.id;
        const resolved = resolveCanvasColor(edge.color);
        const strokeColor = selected
          ? "var(--accent)"
          : resolved?.border || "var(--text-muted)";

        const fromArrow = resolveEdgeArrowHead(edge, "from");
        const toArrow = resolveEdgeArrowHead(edge, "to");

        return {
          edge,
          p1,
          p2,
          d: routed.d,
          points: routed.points,
          midX: routed.midX,
          midY: routed.midY,
          selected,
          strokeColor,
          fromArrow,
          toArrow,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [
    visibleEdges,
    reconnectingId,
    nodeMap,
    nodes,
    hiddenLayerIds,
    hiddenNodeIds,
    selectedEdgeId,
  ]);

  return { renderedEdges };
}
