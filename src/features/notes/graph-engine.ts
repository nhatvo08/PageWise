import type { VaultGraphData, VaultGraphNode } from "@/contracts";

export interface SimNode extends VaultGraphNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  pinned?: boolean;
}

export interface SimEdge {
  source: SimNode;
  target: SimNode;
  type: "wikilink" | "embed" | "doc_ref" | "doc_attach" | "tag";
}

export interface GraphPhysicsOptions {
  repelStrength: number;
  linkDistance: number;
  centerStrength: number;
}

export class ForceGraphSimulation {
  nodes: SimNode[] = [];
  edges: SimEdge[] = [];
  alpha = 1;
  private nodeMap = new Map<string, SimNode>();
  private prevEdgeKeys = new Set<string>();

  constructor(
    data: VaultGraphData,
    private options: GraphPhysicsOptions = {
      repelStrength: 2400,
      linkDistance: 95,
      centerStrength: 0.035,
    }
  ) {
    this.setData(data);
  }

  setOptions(opts: Partial<GraphPhysicsOptions>) {
    this.options = { ...this.options, ...opts };
    this.alpha = Math.max(this.alpha, 0.5);
  }

  setData(data: VaultGraphData) {
    const prevMap = this.nodeMap;
    const prevSize = prevMap.size;
    this.nodeMap = new Map();
    const count = Math.max(1, data.nodes.length);

    // Map new nodes to already-positioned neighbors so warm updates glide in smoothly
    const neighborHint = new Map<string, { x: number; y: number }>();
    if (prevSize > 0) {
      for (const e of data.edges) {
        const prevS = prevMap.get(e.source);
        const prevT = prevMap.get(e.target);
        if (prevS && !prevT && !neighborHint.has(e.target)) {
          neighborHint.set(e.target, { x: prevS.x, y: prevS.y });
        } else if (prevT && !prevS && !neighborHint.has(e.source)) {
          neighborHint.set(e.source, { x: prevT.x, y: prevT.y });
        }
      }
    }

    let keptNodes = 0;
    let addedNodes = 0;

    this.nodes = data.nodes.map((n, idx) => {
      const prev = prevMap.get(n.id);
      if (prev) keptNodes += 1;
      else addedNodes += 1;

      const angle = (idx / count) * Math.PI * 2;
      const spread = Math.min(260, 45 + Math.sqrt(count) * 28);
      const radius =
        n.type === "document"
          ? 9 + Math.min(8, n.degree * 1.1)
          : n.type === "tag"
            ? 6 + Math.min(5, n.degree * 0.7)
            : n.type === "ghost"
              ? 6
              : 6.5 + Math.min(10, n.degree * 1.2);

      const hint = !prev ? neighborHint.get(n.id) : undefined;
      const spawnX = prev
        ? prev.x
        : hint
          ? hint.x + (Math.random() - 0.5) * 36
          : Math.cos(angle) * spread + (Math.random() - 0.5) * 16;
      const spawnY = prev
        ? prev.y
        : hint
          ? hint.y + (Math.random() - 0.5) * 36
          : Math.sin(angle) * spread + (Math.random() - 0.5) * 16;

      const simNode: SimNode = {
        ...n,
        x: spawnX,
        y: spawnY,
        vx: prev ? prev.vx * 0.35 : 0,
        vy: prev ? prev.vy * 0.35 : 0,
        radius,
      };
      this.nodeMap.set(n.id, simNode);
      return simNode;
    });

    this.edges = [];
    const nextEdgeKeys = new Set<string>();
    for (const e of data.edges) {
      const s = this.nodeMap.get(e.source);
      const t = this.nodeMap.get(e.target);
      if (s && t) {
        this.edges.push({ source: s, target: t, type: e.type });
        nextEdgeKeys.add(`${e.source}|${e.target}|${e.type}`);
      }
    }

    let edgesChanged = nextEdgeKeys.size !== this.prevEdgeKeys.size;
    if (!edgesChanged) {
      for (const k of nextEdgeKeys) {
        if (!this.prevEdgeKeys.has(k)) {
          edgesChanged = true;
          break;
        }
      }
    }
    this.prevEdgeKeys = nextEdgeKeys;

    const removedNodes = prevSize - keptNodes;
    if (prevSize === 0 || keptNodes === 0) {
      this.alpha = 1;
    } else if (addedNodes === 0 && removedNodes === 0 && !edgesChanged) {
      // Metadata-only refresh: settle softly without jumping
      this.alpha = Math.max(this.alpha, 0.06);
    } else {
      // Warm topology update: preserve layout and smoothly re-balance
      this.alpha = Math.max(this.alpha, 0.35);
    }
  }

  reheat(minAlpha = 0.45) {
    this.alpha = Math.max(this.alpha, minAlpha);
  }

  tick(): boolean {
    if (this.alpha < 0.004) return false;
    const { repelStrength, linkDistance, centerStrength } = this.options;
    const n = this.nodes.length;

    // 1. Pairwise repulsion (capped cleanly for smooth 60fps)
    for (let i = 0; i < n; i++) {
      const a = this.nodes[i];
      for (let j = i + 1; j < n; j++) {
        const b = this.nodes[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let distSq = dx * dx + dy * dy;
        if (distSq < 1) {
          dx = (Math.random() - 0.5) * 2;
          dy = (Math.random() - 0.5) * 2;
          distSq = dx * dx + dy * dy + 1;
        }
        const dist = Math.sqrt(distSq);
        const force = (repelStrength / (distSq + 120)) * this.alpha;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        if (!a.pinned) {
          a.vx -= fx;
          a.vy -= fy;
        }
        if (!b.pinned) {
          b.vx += fx;
          b.vy += fy;
        }
      }
    }

    // 2. Spring attraction along edges
    for (const e of this.edges) {
      const dx = e.target.x - e.source.x;
      const dy = e.target.y - e.source.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const desired =
        e.type === "tag" ? linkDistance * 0.85 : linkDistance;
      const diff = dist - desired;
      const strength = 0.06 * this.alpha;
      const fx = (dx / dist) * diff * strength;
      const fy = (dy / dist) * diff * strength;
      if (!e.source.pinned) {
        e.source.vx += fx;
        e.source.vy += fy;
      }
      if (!e.target.pinned) {
        e.target.vx -= fx;
        e.target.vy -= fy;
      }
    }

    // 3. Center gravity + velocity damping
    for (const node of this.nodes) {
      if (node.pinned) {
        node.vx = 0;
        node.vy = 0;
        continue;
      }
      node.vx -= node.x * centerStrength * this.alpha;
      node.vy -= node.y * centerStrength * this.alpha;
      node.vx *= 0.82;
      node.vy *= 0.82;

      const maxSpeed = 24;
      const speed = Math.sqrt(node.vx * node.vx + node.vy * node.vy);
      if (speed > maxSpeed) {
        node.vx = (node.vx / speed) * maxSpeed;
        node.vy = (node.vy / speed) * maxSpeed;
      }

      node.x += node.vx;
      node.y += node.vy;
    }

    this.alpha *= 0.985;
    return true;
  }

  hitTest(worldX: number, worldY: number, zoom = 1): SimNode | null {
    const pad = 5 / Math.max(0.2, zoom);
    for (let i = this.nodes.length - 1; i >= 0; i--) {
      const node = this.nodes[i];
      const dx = worldX - node.x;
      const dy = worldY - node.y;
      const r = node.radius + pad;
      if (dx * dx + dy * dy <= r * r) {
        return node;
      }
    }
    return null;
  }
}
