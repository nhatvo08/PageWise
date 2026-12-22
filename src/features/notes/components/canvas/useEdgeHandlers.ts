import { useMemo, type ComponentProps } from "react";
import type { CanvasEdgesLayer } from "./CanvasEdgesLayer";
import type { useStageEvents } from "./CanvasStageCard";

type Props = ComponentProps<typeof CanvasEdgesLayer>;
type EdgeHandlers = Pick<Props, Extract<keyof Props, `on${string}` | "clientToWorld">>;

// Panning within an overscan bucket must not rebuild the SVG element tree.
export function useEdgeHandlers(events: ReturnType<typeof useStageEvents>) {
  return useMemo<EdgeHandlers>(() => ({
    clientToWorld: (x, y) => events.current.g.clientToWorld(x, y),
    onSelectEdge: (edgeId) => {
      events.current.ctrl.setSelectedEdgeId(edgeId);
      events.current.ctrl.setSelectedNodeIds(new Set());
    },
    onStartEditEdgeLabel: (edgeId) => events.current.ctrl.setEditingEdgeId(edgeId),
    onCommitEdgeLabel: (edgeId, label) => {
      events.current.ctrl.updateEdgeById(edgeId, { label: label.trim() || undefined });
      events.current.ctrl.setEditingEdgeId(null);
    },
    onCancelEditEdgeLabel: () => events.current.ctrl.setEditingEdgeId(null),
    onStartReconnectEdge: (...args) => events.current.g.startReconnectEdge(...args),
    onStartDragWaypoint: (edge, idx) => events.current.g.startDragWaypoint(edge, idx),
    onStartDragSegment: (edge, pts, idx, orientation) =>
      events.current.g.startDragSegment(edge, pts, idx, orientation),
    onStartInsertWaypoint: (...args) => events.current.g.startInsertAndDragWaypoint(...args),
    onOpenEdgeContextMenu: (edge, e) => {
      const { boardRef, g, onOpenContextMenu } = events.current;
      const rect = boardRef.current?.getBoundingClientRect();
      const wp = g.clientToWorld(e.clientX, e.clientY);
      onOpenContextMenu({
        screenX: e.clientX - (rect?.left ?? 0),
        screenY: e.clientY - (rect?.top ?? 0),
        worldX: wp.x,
        worldY: wp.y,
        target: { kind: "edge", edge },
      });
    },
    onUpdateEdgeWaypoints: (edgeId, waypoints) =>
      events.current.ctrl.updateEdgeById(edgeId, { pwWaypoints: waypoints }),
  }), [events]);
}
