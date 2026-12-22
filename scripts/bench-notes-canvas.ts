// Run with npx tsx scripts/bench-notes-canvas.ts
import { performance } from "node:perf_hooks";
import type { JsonCanvasNode } from "../src/contracts";
import {
  getCollapsedHiddenNodeIds, getContainerDescendantIds, isContainerNode,
  cullNodesToViewport, cullEdgesToViewport, getPanViewport, getWorldViewport,
} from "../src/features/notes";

const nodes: JsonCanvasNode[] = Array.from({ length: 2000 }, (_, i) => ({
  type: i % 10 === 0 ? "group" : "text",
  id: String(i), x: (i % 50) * 190, y: Math.floor(i / 50) * 120, width: 160, height: 90,
  pwCollapsed: i % 10 === 0, pwParentId: i % 10 ? String(i - i % 10) : undefined,
}));
const edges = Array.from({ length: 6000 }, (_, i) => ({
  id: "e" + i, fromNode: String(i % 2000), toNode: String((i + 1 + 50 * Math.floor(i / 2000)) % 2000),
}));
const byId = new Map(nodes.map((n) => [n.id, n]));
function previousGroups() {
  const ids = new Set<string>();
  for (const n of nodes) {
    if (isContainerNode(n) && n.pwCollapsed) {
      for (const id of getContainerDescendantIds(nodes, n.id)) ids.add(id);
    }
  }
  return ids;
}

function pan(viewport: typeof getWorldViewport) {
  let last, count = 0;
  for (let i = 0; i < 120; i++) {
    const view = viewport({ x: -i * 6, y: -i * 3, zoom: 1 }, { width: 1280, height: 720 });
    if (last && view.x === last.x && view.y === last.y) continue;
    cullNodesToViewport(nodes, view);
    cullEdgesToViewport(edges, byId, view);
    count++;
    last = view;
  }
  return count;
}
function median(fn: () => number) {
  const result = fn();
  const times = Array.from({length: 11}, () => {
    const t = performance.now();
    fn();
    return performance.now() - t;
  }).sort((a, b) => a - b);
  return { count: result, medianMs: Number(times[5].toFixed(2)) };
}
console.table({
  oldGroupScan: median(() => previousGroups().size),
  newGroupScan: median(() => getCollapsedHiddenNodeIds(nodes).size),
  oldPanCulling: median(() => pan(getWorldViewport)),
  newPanCulling: median(() => pan(getPanViewport)),
});
