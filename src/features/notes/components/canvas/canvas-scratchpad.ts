import type {
  CanvasNodeStyle,
  CanvasShapeParams,
  CanvasShapeType,
  JsonCanvasNode,
} from "@/contracts";

export interface ScratchpadItem {
  id: string;
  label: string;
  shape: CanvasShapeType;
  width: number;
  height: number;
  text?: string;
  style?: CanvasNodeStyle;
  shapeParams?: CanvasShapeParams;
  tableRows?: string[];
  /** Optional multi-node composite custom block (offsets relative to origin) */
  groupNodes?: Array<Omit<JsonCanvasNode, "id">>;
  createdAt: number;
}

const SCRATCHPAD_STORAGE_KEY = "pw_canvas_scratchpad_v1";
const MAX_SCRATCHPAD_ITEMS = 40;

export function loadScratchpadItems(): ScratchpadItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SCRATCHPAD_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ScratchpadItem =>
        Boolean(item) &&
        typeof item.id === "string" &&
        typeof item.shape === "string" &&
        typeof item.width === "number" &&
        typeof item.height === "number"
    );
  } catch {
    return [];
  }
}

export function saveScratchpadItems(items: ScratchpadItem[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      SCRATCHPAD_STORAGE_KEY,
      JSON.stringify(items.slice(0, MAX_SCRATCHPAD_ITEMS))
    );
  } catch {
    // ignore quota errors
  }
}

export function createScratchpadFromNode(
  node: JsonCanvasNode,
  id: string
): ScratchpadItem {
  const rawLabel = (node.text || node.label || node.pwShape || "Shape")
    .split(/\r?\n/)[0]
    .replace(/^#+\s*/, "")
    .trim()
    .slice(0, 28);
  return {
    id,
    label: rawLabel || "Shape",
    shape: node.pwShape || "rounded",
    width: Math.max(60, Math.round(node.width)),
    height: Math.max(40, Math.round(node.height)),
    text: node.text,
    style: node.pwStyle ? { ...node.pwStyle } : undefined,
    shapeParams: node.pwShapeParams ? { ...node.pwShapeParams } : undefined,
    tableRows: node.pwTableRows ? [...node.pwTableRows] : undefined,
    createdAt: Date.now(),
  };
}

/**
 * Save multiple selected nodes as a reusable composite Custom Block in Scratchpad.
 */
export function createScratchpadFromSelection(
  nodes: JsonCanvasNode[],
  id: string
): ScratchpadItem | null {
  if (nodes.length === 0) return null;
  if (nodes.length === 1) return createScratchpadFromNode(nodes[0], id);
  const minX = Math.min(...nodes.map((n) => n.x));
  const minY = Math.min(...nodes.map((n) => n.y));
  const maxX = Math.max(...nodes.map((n) => n.x + n.width));
  const maxY = Math.max(...nodes.map((n) => n.y + n.height));
  const first = nodes[0];
  return {
    id,
    label: `Block (${nodes.length})`,
    shape: first.pwShape || "container",
    width: Math.max(80, Math.round(maxX - minX)),
    height: Math.max(60, Math.round(maxY - minY)),
    groupNodes: nodes.map((n) => {
      const { id: _ignore, ...rest } = n;
      void _ignore;
      return {
        ...rest,
        x: Math.round(n.x - minX),
        y: Math.round(n.y - minY),
        pwStyle: n.pwStyle ? { ...n.pwStyle } : undefined,
        pwShapeParams: n.pwShapeParams ? { ...n.pwShapeParams } : undefined,
        pwTableRows: n.pwTableRows ? [...n.pwTableRows] : undefined,
      };
    }),
    createdAt: Date.now(),
  };
}
