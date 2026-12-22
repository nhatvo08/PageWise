import type { JsonCanvasData } from "@/contracts";

export const CANVAS_HISTORY_MAX_STEPS = 80;
export const CANVAS_HISTORY_MAX_BYTES = 20 * 1024 * 1024; // 20 MiB estimated budget

export interface HistoryEntry {
  data: JsonCanvasData;
  bytes: number;
}

/**
 * Fast structural byte estimate to avoid running full JSON.stringify
 * on large (2,000-node) canvases for every drag or edit snapshot.
 */
function estimateNodesEdgesBytes(
  nodes: JsonCanvasData["nodes"],
  edges: JsonCanvasData["edges"]
): number {
  let bytes = 0;
  for (const n of nodes) {
    bytes += 160;
    if (n.text) bytes += n.text.length * 2;
    if (n.label) bytes += n.label.length * 2;
    if (n.file) bytes += n.file.length;
    if (n.url) bytes += n.url.length;
    if (n.pwPathPoints) bytes += n.pwPathPoints.length * 24;
    if (n.pwTableRows) bytes += n.pwTableRows.length * 40;
  }
  for (const e of edges) {
    bytes += 120;
    if (e.label) bytes += e.label.length * 2;
    if (e.pwWaypoints) bytes += e.pwWaypoints.length * 24;
  }
  return bytes;
}

export function estimateCanvasBytes(data: JsonCanvasData): number {
  let bytes = 64 + estimateNodesEdgesBytes(data.nodes, data.edges);
  if (data.pwLayers) bytes += data.pwLayers.length * 100;
  if (data.pwPages) {
    for (const p of data.pwPages) {
      bytes += 128 + estimateNodesEdgesBytes(p.nodes, p.edges);
      if (p.layers) bytes += p.layers.length * 100;
    }
  }
  return bytes;
}

export function pushBoundedHistory(
  stack: HistoryEntry[],
  snapshot: JsonCanvasData,
  maxSteps = CANVAS_HISTORY_MAX_STEPS,
  maxBytes = CANVAS_HISTORY_MAX_BYTES
): HistoryEntry[] {
  const entry: HistoryEntry = {
    data: snapshot,
    bytes: estimateCanvasBytes(snapshot),
  };
  const next = [...stack, entry];
  if (next.length > maxSteps) {
    next.splice(0, next.length - maxSteps);
  }
  let total = 0;
  for (let i = next.length - 1; i >= 0; i--) {
    total += next[i].bytes;
    if (total > maxBytes && i < next.length - 1) {
      return next.slice(i + 1);
    }
  }
  return next;
}
