import type { JsonCanvasData, JsonCanvasNode } from "@/contracts";
import { computeNodesBounds, getEffectiveNodeHeight } from "./canvas-geometry";

export type AlignMode =
  | "left"
  | "center-h"
  | "right"
  | "top"
  | "center-v"
  | "bottom";

export type CanvasTemplateId = "concept_map" | "comparison" | "cornell";

export function alignNodes(
  nodes: JsonCanvasNode[],
  selectedIds: Set<string>,
  mode: AlignMode
): JsonCanvasNode[] {
  const targets = nodes.filter((n) => selectedIds.has(n.id) && !n.pwLocked);
  if (targets.length < 2) return nodes;
  const bounds = computeNodesBounds(targets);
  if (!bounds) return nodes;

  const updates = new Map<string, { x: number; y: number }>();
  for (const n of targets) {
    const h = getEffectiveNodeHeight(n);
    let x = n.x;
    let y = n.y;
    switch (mode) {
      case "left":
        x = bounds.x;
        break;
      case "center-h":
        x = Math.round(bounds.x + bounds.width / 2 - n.width / 2);
        break;
      case "right":
        x = bounds.x + bounds.width - n.width;
        break;
      case "top":
        y = bounds.y;
        break;
      case "center-v":
        y = Math.round(bounds.y + bounds.height / 2 - h / 2);
        break;
      case "bottom":
        y = bounds.y + bounds.height - h;
        break;
    }
    updates.set(n.id, { x, y });
  }

  return nodes.map((n) => {
    const patch = updates.get(n.id);
    return patch ? { ...n, ...patch } : n;
  });
}

export function distributeNodes(
  nodes: JsonCanvasNode[],
  selectedIds: Set<string>,
  axis: "horizontal" | "vertical"
): JsonCanvasNode[] {
  const targets = nodes.filter((n) => selectedIds.has(n.id) && !n.pwLocked);
  if (targets.length < 3) return nodes;

  const sorted = [...targets].sort((a, b) =>
    axis === "horizontal" ? a.x - b.x : a.y - b.y
  );

  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const updates = new Map<string, { x: number; y: number }>();

  if (axis === "horizontal") {
    const totalWidths = sorted.reduce((acc, n) => acc + n.width, 0);
    const totalSpan = last.x + last.width - first.x;
    const gap = (totalSpan - totalWidths) / (sorted.length - 1);
    let cursor = first.x;
    for (const n of sorted) {
      updates.set(n.id, { x: Math.round(cursor), y: n.y });
      cursor += n.width + gap;
    }
  } else {
    const totalHeights = sorted.reduce(
      (acc, n) => acc + getEffectiveNodeHeight(n),
      0
    );
    const totalSpan = last.y + getEffectiveNodeHeight(last) - first.y;
    const gap = (totalSpan - totalHeights) / (sorted.length - 1);
    let cursor = first.y;
    for (const n of sorted) {
      updates.set(n.id, { x: n.x, y: Math.round(cursor) });
      cursor += getEffectiveNodeHeight(n) + gap;
    }
  }

  return nodes.map((n) => {
    const patch = updates.get(n.id);
    return patch ? { ...n, ...patch } : n;
  });
}

export function matchNodeWidth(
  nodes: JsonCanvasNode[],
  selectedIds: Set<string>
): JsonCanvasNode[] {
  const targets = nodes.filter((n) => selectedIds.has(n.id) && !n.pwLocked);
  if (targets.length < 2) return nodes;
  const maxWidth = Math.max(...targets.map((n) => n.width));
  return nodes.map((n) =>
    selectedIds.has(n.id) && !n.pwLocked ? { ...n, width: maxWidth } : n
  );
}

export function fitGroupToInnerNodes(
  nodes: JsonCanvasNode[],
  groupId: string,
  padding = 32
): JsonCanvasNode[] {
  const group = nodes.find((n) => n.id === groupId && n.type === "group");
  if (!group) return nodes;
  const inner = nodes.filter((n) => {
    if (n.id === group.id || n.type === "group") return false;
    const cx = n.x + n.width / 2;
    const cy = n.y + getEffectiveNodeHeight(n) / 2;
    return (
      cx >= group.x &&
      cx <= group.x + group.width &&
      cy >= group.y &&
      cy <= group.y + group.height
    );
  });
  const bounds = computeNodesBounds(inner);
  if (!bounds) return nodes;
  const headerPad = 46;
  return nodes.map((n) =>
    n.id === groupId
      ? {
          ...n,
          x: Math.round(bounds.x - padding),
          y: Math.round(bounds.y - headerPad),
          width: Math.round(bounds.width + padding * 2),
          height: Math.round(bounds.height + headerPad + padding),
        }
      : n
  );
}

export function layoutCleanGrid(
  data: JsonCanvasData,
  targetIds?: Set<string>
): JsonCanvasData {
  const allTargets = data.nodes.filter(
    (n) =>
      n.type !== "group" &&
      !n.pwLocked &&
      (!targetIds || targetIds.size === 0 || targetIds.has(n.id))
  );
  if (allTargets.length === 0) return data;

  const anchorBounds = computeNodesBounds(allTargets);
  const startX = anchorBounds ? Math.round(anchorBounds.x) : 80;
  const startY = anchorBounds ? Math.round(anchorBounds.y) : 80;

  const cols = Math.max(1, Math.min(4, Math.ceil(Math.sqrt(allTargets.length))));
  const gapX = 40;
  const gapY = 36;

  // Sort top-to-bottom, left-to-right to keep relative mental order
  const sorted = [...allTargets].sort(
    (a, b) => Math.round(a.y / 80) - Math.round(b.y / 80) || a.x - b.x
  );

  const colWidths: number[] = Array.from({ length: cols }, () => 0);
  const rowHeights: number[] = [];

  sorted.forEach((n, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    colWidths[col] = Math.max(colWidths[col], n.width);
    rowHeights[row] = Math.max(rowHeights[row] ?? 0, getEffectiveNodeHeight(n));
  });

  const updates = new Map<string, { x: number; y: number }>();
  sorted.forEach((n, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    let x = startX;
    for (let c = 0; c < col; c++) x += colWidths[c] + gapX;
    let y = startY;
    for (let r = 0; r < row; r++) y += rowHeights[r] + gapY;
    updates.set(n.id, { x: Math.round(x), y: Math.round(y) });
  });

  return {
    ...data,
    nodes: data.nodes.map((n) => {
      const u = updates.get(n.id);
      return u ? { ...n, ...u } : n;
    }),
  };
}

/**
 * Cycle-safe layered hierarchical tree layout (Top-to-Bottom or Left-to-Right).
 * Automatically updates edge anchor sides for clean directional flow.
 */
export function layoutHierarchicalTree(
  data: JsonCanvasData,
  direction: "TB" | "LR",
  targetIds?: Set<string>
): JsonCanvasData {
  const targets = data.nodes.filter(
    (n) =>
      n.type !== "group" &&
      !n.pwLocked &&
      (!targetIds || targetIds.size === 0 || targetIds.has(n.id))
  );
  if (targets.length === 0) return data;

  const targetSet = new Set(targets.map((n) => n.id));
  const nodeMap = new Map(targets.map((n) => [n.id, n]));
  const children = new Map<string, string[]>();
  const inDegree = new Map<string, number>();

  for (const n of targets) {
    children.set(n.id, []);
    inDegree.set(n.id, 0);
  }

  for (const e of data.edges) {
    if (
      targetSet.has(e.fromNode) &&
      targetSet.has(e.toNode) &&
      e.fromNode !== e.toNode
    ) {
      children.get(e.fromNode)!.push(e.toNode);
      inDegree.set(e.toNode, (inDegree.get(e.toNode) ?? 0) + 1);
    }
  }

  const roots = targets
    .filter((n) => (inDegree.get(n.id) ?? 0) === 0)
    .sort((a, b) => (direction === "TB" ? a.x - b.x : a.y - b.y));

  // Assign layers via BFS (handles cycles & disconnected components safely)
  const visited = new Set<string>();
  const layers = new Map<number, JsonCanvasNode[]>();

  const bfsFrom = (startIds: string[]) => {
    const queue: Array<{ id: string; depth: number }> = startIds.map((id) => ({
      id,
      depth: 0,
    }));
    while (queue.length > 0) {
      const item = queue.shift()!;
      if (visited.has(item.id)) continue;
      visited.add(item.id);
      const node = nodeMap.get(item.id);
      if (!node) continue;
      const bucket = layers.get(item.depth) ?? [];
      bucket.push(node);
      layers.set(item.depth, bucket);
      for (const nextId of children.get(item.id) ?? []) {
        if (!visited.has(nextId)) {
          queue.push({ id: nextId, depth: item.depth + 1 });
        }
      }
    }
  };

  if (roots.length > 0) {
    bfsFrom(roots.map((r) => r.id));
  }
  // Remaining nodes (pure cycles or unvisited components)
  for (const n of targets) {
    if (!visited.has(n.id)) {
      bfsFrom([n.id]);
    }
  }

  const bounds = computeNodesBounds(targets);
  const startX = bounds ? Math.round(bounds.x) : 80;
  const startY = bounds ? Math.round(bounds.y) : 80;
  const gapPrimary = direction === "TB" ? 88 : 110;
  const gapSecondary = 36;

  const sortedDepths = Array.from(layers.keys()).sort((a, b) => a - b);
  const updates = new Map<string, { x: number; y: number }>();

  if (direction === "TB") {
    const maxRowWidth = Math.max(
      ...sortedDepths.map((d) => {
        const row = layers.get(d)!;
        return (
          row.reduce((acc, n) => acc + n.width, 0) +
          Math.max(0, row.length - 1) * gapSecondary
        );
      })
    );

    let cursorY = startY;
    for (const d of sortedDepths) {
      const row = layers.get(d)!;
      const rowWidth =
        row.reduce((acc, n) => acc + n.width, 0) +
        Math.max(0, row.length - 1) * gapSecondary;
      let cursorX = startX + (maxRowWidth - rowWidth) / 2;
      let rowMaxH = 0;
      for (const n of row) {
        updates.set(n.id, { x: Math.round(cursorX), y: Math.round(cursorY) });
        cursorX += n.width + gapSecondary;
        rowMaxH = Math.max(rowMaxH, getEffectiveNodeHeight(n));
      }
      cursorY += rowMaxH + gapPrimary;
    }
  } else {
    const maxColHeight = Math.max(
      ...sortedDepths.map((d) => {
        const col = layers.get(d)!;
        return (
          col.reduce((acc, n) => acc + getEffectiveNodeHeight(n), 0) +
          Math.max(0, col.length - 1) * gapSecondary
        );
      })
    );

    let cursorX = startX;
    for (const d of sortedDepths) {
      const col = layers.get(d)!;
      const colHeight =
        col.reduce((acc, n) => acc + getEffectiveNodeHeight(n), 0) +
        Math.max(0, col.length - 1) * gapSecondary;
      let cursorY = startY + (maxColHeight - colHeight) / 2;
      let colMaxW = 0;
      for (const n of col) {
        updates.set(n.id, { x: Math.round(cursorX), y: Math.round(cursorY) });
        cursorY += getEffectiveNodeHeight(n) + gapSecondary;
        colMaxW = Math.max(colMaxW, n.width);
      }
      cursorX += colMaxW + gapPrimary;
    }
  }

  return {
    nodes: data.nodes.map((n) => {
      const u = updates.get(n.id);
      return u ? { ...n, ...u } : n;
    }),
    edges: data.edges.map((e) => {
      if (!targetSet.has(e.fromNode) || !targetSet.has(e.toNode)) return e;
      return {
        ...e,
        fromSide: direction === "TB" ? "bottom" : "right",
        toSide: direction === "TB" ? "top" : "left",
      };
    }),
  };
}

export function buildCanvasTemplate(
  templateId: CanvasTemplateId,
  locale: "vi" | "en",
  origin: { x: number; y: number } = { x: 80, y: 80 },
  makeId: (prefix: string) => string
): JsonCanvasData {
  const ox = Math.round(origin.x);
  const oy = Math.round(origin.y);
  const vi = locale === "vi";

  if (templateId === "concept_map") {
    const rootId = makeId("node");
    const b1 = makeId("node");
    const b2 = makeId("node");
    const b3 = makeId("node");
    return {
      nodes: [
        {
          id: rootId,
          type: "text",
          x: ox + 260,
          y: oy,
          width: 280,
          height: 120,
          color: "6",
          text: vi
            ? "## Chủ đề trung tâm\nViết khái niệm cốt lõi cần phân tích tại đây."
            : "## Central Concept\nDefine the core idea you are mapping here.",
        },
        {
          id: b1,
          type: "text",
          x: ox,
          y: oy + 220,
          width: 240,
          height: 150,
          color: "5",
          text: vi
            ? "### 1. Nguyên lý / Bản chất\n- Ý chính A\n- Ý chính B"
            : "### 1. Core Principles\n- Key idea A\n- Key idea B",
        },
        {
          id: b2,
          type: "text",
          x: ox + 280,
          y: oy + 220,
          width: 240,
          height: 150,
          color: "4",
          text: vi
            ? "### 2. Ví dụ thực tế\n- Trường hợp ứng dụng\n- Minh họa cụ thể"
            : "### 2. Concrete Examples\n- Real-world case\n- Worked example",
        },
        {
          id: b3,
          type: "text",
          x: ox + 560,
          y: oy + 220,
          width: 240,
          height: 150,
          color: "2",
          text: vi
            ? "### 3. Câu hỏi mở & Phản biện\n- Giới hạn là gì?\n- Khi nào không áp dụng?"
            : "### 3. Open Questions\n- What are the edge cases?\n- When does it fail?",
        },
      ],
      edges: [
        {
          id: makeId("edge"),
          fromNode: rootId,
          fromSide: "bottom",
          toNode: b1,
          toSide: "top",
          toEnd: "arrow",
          label: vi ? "nền tảng" : "founded on",
        },
        {
          id: makeId("edge"),
          fromNode: rootId,
          fromSide: "bottom",
          toNode: b2,
          toSide: "top",
          toEnd: "arrow",
          label: vi ? "minh họa" : "examples",
        },
        {
          id: makeId("edge"),
          fromNode: rootId,
          fromSide: "bottom",
          toNode: b3,
          toSide: "top",
          toEnd: "arrow",
          label: vi ? "phản biện" : "critique",
        },
      ],
    };
  }

  if (templateId === "comparison") {
    const gA = makeId("grp");
    const gB = makeId("grp");
    const nA = makeId("node");
    const nB = makeId("node");
    const synth = makeId("node");
    return {
      nodes: [
        {
          id: gA,
          type: "group",
          x: ox,
          y: oy,
          width: 320,
          height: 300,
          color: "5",
          label: vi ? "Phương án / Khái niệm A" : "Option / Concept A",
        },
        {
          id: gB,
          type: "group",
          x: ox + 380,
          y: oy,
          width: 320,
          height: 300,
          color: "2",
          label: vi ? "Phương án / Khái niệm B" : "Option / Concept B",
        },
        {
          id: nA,
          type: "text",
          x: ox + 24,
          y: oy + 56,
          width: 272,
          height: 216,
          text: vi
            ? "**Ưu điểm**\n- ...\n\n**Nhược điểm**\n- ..."
            : "**Strengths**\n- ...\n\n**Trade-offs**\n- ...",
        },
        {
          id: nB,
          type: "text",
          x: ox + 404,
          y: oy + 56,
          width: 272,
          height: 216,
          text: vi
            ? "**Ưu điểm**\n- ...\n\n**Nhược điểm**\n- ..."
            : "**Strengths**\n- ...\n\n**Trade-offs**\n- ...",
        },
        {
          id: synth,
          type: "text",
          x: ox + 170,
          y: oy + 360,
          width: 360,
          height: 130,
          color: "4",
          text: vi
            ? "### Kết luận & Khi nào chọn cái nào?\nSo sánh điểm giao thoa và tiêu chí ra quyết định."
            : "### Verdict & Decision Rule\nSynthesize when to prefer A vs B.",
        },
      ],
      edges: [
        {
          id: makeId("edge"),
          fromNode: nA,
          fromSide: "bottom",
          toNode: synth,
          toSide: "top",
          toEnd: "arrow",
        },
        {
          id: makeId("edge"),
          fromNode: nB,
          fromSide: "bottom",
          toNode: synth,
          toSide: "top",
          toEnd: "arrow",
        },
      ],
    };
  }

  // Cornell synthesis
  const gSources = makeId("grp");
  const nCue = makeId("node");
  const nNotes = makeId("node");
  const nSummary = makeId("node");
  return {
    nodes: [
      {
        id: gSources,
        type: "group",
        x: ox,
        y: oy,
        width: 720,
        height: 320,
        color: "3",
        label: vi ? "Vùng Ghi chép & Trích dẫn" : "Notes & Evidence",
      },
      {
        id: nCue,
        type: "text",
        x: ox + 24,
        y: oy + 56,
        width: 220,
        height: 236,
        color: "6",
        text: vi
          ? "### Câu hỏi gợi nhớ (Cues)\n- Câu hỏi 1?\n- Từ khóa quan trọng"
          : "### Cues & Questions\n- Key question 1?\n- Core terms",
      },
      {
        id: nNotes,
        type: "text",
        x: ox + 268,
        y: oy + 56,
        width: 428,
        height: 236,
        text: vi
          ? "### Nội dung chính\nKéo Highlight hoặc Note từ thanh bên trái vào đây để đối chiếu."
          : "### Main Notes\nDrag Highlights or Vault Notes from the sidebar here.",
      },
      {
        id: nSummary,
        type: "text",
        x: ox,
        y: oy + 364,
        width: 720,
        height: 130,
        color: "4",
        text: vi
          ? "### Tóm tắt bằng lời của mình (Summary)\nViết 3–4 câu tóm gọn điều quan trọng nhất bạn rút ra."
          : "### Summary in Your Own Words\nDistill the 3–4 most important takeaways.",
      },
    ],
    edges: [
      {
        id: makeId("edge"),
        fromNode: nCue,
        fromSide: "right",
        toNode: nNotes,
        toSide: "left",
        toEnd: "arrow",
      },
      {
        id: makeId("edge"),
        fromNode: nNotes,
        fromSide: "bottom",
        toNode: nSummary,
        toSide: "top",
        toEnd: "arrow",
        label: vi ? "đúc kết" : "distill",
      },
    ],
  };
}
