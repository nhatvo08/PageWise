import type { CanvasPathPoint, JsonCanvasNode } from "@/contracts";

/**
 * Scale a freehand/line stroke node's relative `pwPathPoints` proportionally
 * whenever its bounding box `(width, height)` is resized.
 */
export function scaleStrokePoints(
  points: CanvasPathPoint[] | undefined,
  oldW: number,
  oldH: number,
  newW: number,
  newH: number
): CanvasPathPoint[] | undefined {
  if (!points || points.length === 0) return points;
  const sx = oldW > 0 ? newW / oldW : 1;
  const sy = oldH > 0 ? newH / oldH : 1;
  return points.map((p) => ({
    x: Number((p.x * sx).toFixed(1)),
    y: Number((p.y * sy).toFixed(1)),
  }));
}

/**
 * Insert a new waypoint cleanly into an edge's `pwWaypoints` array at `insertIdx`
 * (or append if unspecified).
 */
export function insertWaypointAt(
  waypoints: Array<{ x: number; y: number }> | undefined,
  point: { x: number; y: number },
  insertIdx?: number
): Array<{ x: number; y: number }> {
  const list = [...(waypoints ?? [])];
  const rounded = { x: Math.round(point.x), y: Math.round(point.y) };
  if (
    insertIdx === undefined ||
    insertIdx < 0 ||
    insertIdx > list.length
  ) {
    list.push(rounded);
    return list;
  }
  list.splice(insertIdx, 0, rounded);
  return list;
}

/**
 * Build a default rich interactive table node (`pwTableData`).
 */
export function createDefaultTableNode(
  id: string,
  center: { x: number; y: number },
  layerId: string,
  locale: "vi" | "en" = "vi"
): JsonCanvasNode {
  const vi = locale === "vi";
  return {
    id,
    type: "text",
    x: Math.round(center.x - 190),
    y: Math.round(center.y - 90),
    width: 380,
    height: 180,
    text: "",
    pwShape: "rect",
    pwKind: "shape",
    pwLayerId: layerId,
    pwStyle: {
      fill: "var(--bg-elevated)",
      stroke: "var(--border-strong)",
      strokeWidth: 1.5,
      textColor: "var(--text-primary)",
    },
    pwTableData: {
      headerRow: true,
      colWidths: [120, 130, 130],
      rows: [
        vi ? ["Cột 1", "Cột 2", "Cột 3"] : ["Col 1", "Col 2", "Col 3"],
        vi ? ["Mục A", "Giá trị 1", "Ghi chú"] : ["Item A", "Value 1", "Note"],
        vi ? ["Mục B", "Giá trị 2", "Ghi chú"] : ["Item B", "Value 2", "Note"],
      ],
    },
  };
}
