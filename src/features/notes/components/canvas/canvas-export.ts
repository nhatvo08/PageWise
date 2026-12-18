import type { JsonCanvasData, JsonCanvasNode, NoteItem } from "@/contracts";
import { pickAutoSides, resolveCanvasColor } from "./canvas-colors";
import {
  buildEdgePath,
  computeNodesBounds,
  getEffectiveNodeHeight,
  getNodeAnchorPoint,
} from "./canvas-geometry";

function getNodeDisplayTitle(
  node: JsonCanvasNode,
  noteMap: Map<string, NoteItem>
): string {
  if (node.type === "group") return node.label || "Group";
  if (node.type === "file") {
    const linked = node.pwNoteId ? noteMap.get(node.pwNoteId) : undefined;
    return linked?.title || node.file || "Note";
  }
  if (node.type === "link") {
    return node.label || node.url || "Link";
  }
  const firstLine = (node.text || "")
    .split(/\r?\n/)
    .map((l) => l.replace(/^#+\s*/, "").trim())
    .find(Boolean);
  return firstLine ? firstLine.slice(0, 80) : "Card";
}

function getNodeBodyText(
  node: JsonCanvasNode,
  noteMap: Map<string, NoteItem>
): string {
  if (node.type === "file") {
    const linked = node.pwNoteId ? noteMap.get(node.pwNoteId) : undefined;
    if (linked) return linked.content;
    return node.file ? `[[${node.file.replace(/\.md$/i, "")}]]` : "";
  }
  if (node.type === "link") {
    const parts: string[] = [];
    if (node.url) parts.push(node.url);
    if (node.text) parts.push(node.text);
    return parts.join("\n\n");
  }
  return node.text || "";
}

/**
 * Generates a structured Markdown outline preserving groups and directional edges.
 */
export function canvasToMarkdownOutline(
  title: string,
  data: JsonCanvasData,
  noteMap: Map<string, NoteItem>
): string {
  const lines: string[] = [`# ${title || "Canvas"}`, ""];
  const groups = data.nodes
    .filter((n) => n.type === "group")
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const nonGroups = data.nodes
    .filter((n) => n.type !== "group")
    .sort((a, b) => a.y - b.y || a.x - b.x);
  const nodeMap = new Map(data.nodes.map((n) => [n.id, n]));

  const assigned = new Set<string>();

  const renderNodeBlock = (node: JsonCanvasNode, headingLevel: string) => {
    const displayTitle = getNodeDisplayTitle(node, noteMap);
    const body = getNodeBodyText(node, noteMap).trim();
    lines.push(`${headingLevel} ${displayTitle}`);
    if (body) {
      lines.push("", body);
    }
    const outgoing = data.edges.filter((e) => e.fromNode === node.id);
    if (outgoing.length > 0) {
      lines.push("");
      for (const edge of outgoing) {
        const target = nodeMap.get(edge.toNode);
        if (!target) continue;
        const targetTitle = getNodeDisplayTitle(target, noteMap);
        const rel = edge.label ? ` (${edge.label})` : "";
        lines.push(`- →${rel} **${targetTitle}**`);
      }
    }
    lines.push("");
  };

  for (const group of groups) {
    const members = nonGroups.filter((n) => {
      if (assigned.has(n.id)) return false;
      const cx = n.x + n.width / 2;
      const cy = n.y + getEffectiveNodeHeight(n) / 2;
      return (
        cx >= group.x &&
        cx <= group.x + group.width &&
        cy >= group.y &&
        cy <= group.y + group.height
      );
    });
    lines.push(`## ${group.label || "Group"}`, "");
    if (members.length === 0) {
      lines.push("_Empty group_", "");
      continue;
    }
    for (const m of members) {
      assigned.add(m.id);
      renderNodeBlock(m, "###");
    }
  }

  const standalone = nonGroups.filter((n) => !assigned.has(n.id));
  if (standalone.length > 0) {
    if (groups.length > 0) {
      lines.push("## Cards", "");
    }
    for (const n of standalone) {
      renderNodeBlock(n, groups.length > 0 ? "###" : "##");
    }
  }

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapTextLines(text: string, maxChars: number, maxLines: number): string[] {
  const rawLines = text.replace(/\r/g, "").split("\n");
  const out: string[] = [];
  for (const raw of rawLines) {
    const trimmed = raw.replace(/^#+\s*/, "").trim();
    if (!trimmed) {
      if (out.length > 0 && out[out.length - 1] !== "") out.push("");
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = "";
    for (const w of words) {
      if (!current) {
        current = w;
      } else if (current.length + 1 + w.length <= maxChars) {
        current += ` ${w}`;
      } else {
        out.push(current);
        current = w;
        if (out.length >= maxLines) break;
      }
    }
    if (out.length >= maxLines) break;
    if (current) out.push(current);
    if (out.length >= maxLines) break;
  }
  return out.slice(0, maxLines);
}

/**
 * Renders a self-contained SVG snapshot of the canvas without external libraries.
 */
export function canvasToSvgString(
  data: JsonCanvasData,
  noteMap: Map<string, NoteItem>,
  theme: {
    bg: string;
    cardBg: string;
    border: string;
    text: string;
    muted: string;
    accent: string;
  }
): { svg: string; width: number; height: number } {
  const bounds = computeNodesBounds(data.nodes) ?? {
    x: 0,
    y: 0,
    width: 800,
    height: 500,
  };
  const pad = 48;
  const width = Math.max(400, Math.ceil(bounds.width + pad * 2));
  const height = Math.max(300, Math.ceil(bounds.height + pad * 2));
  const ox = bounds.x - pad;
  const oy = bounds.y - pad;

  const nodeMap = new Map(data.nodes.map((n) => [n.id, n]));
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<defs><marker id="pw-exp-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="${escapeXml(theme.muted)}"/></marker></defs>`,
    `<rect x="0" y="0" width="${width}" height="${height}" fill="${escapeXml(theme.bg)}"/>`,
    `<g transform="translate(${-ox}, ${-oy})">`,
  ];

  // Groups first
  const orderedNodes = [
    ...data.nodes.filter((n) => n.type === "group"),
    ...data.nodes.filter((n) => n.type !== "group"),
  ];

  for (const node of orderedNodes) {
    if (node.type !== "group") continue;
    const c = resolveCanvasColor(node.color);
    const stroke = c?.border || theme.border;
    const fill = c?.bg || "rgba(128,128,128,0.06)";
    parts.push(
      `<rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" rx="12" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="2" stroke-dasharray="6 4"/>`,
      `<text x="${node.x + 14}" y="${node.y + 24}" fill="${escapeXml(stroke)}" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="700">${escapeXml(node.label || "Group")}</text>`
    );
  }

  // Edges
  for (const edge of data.edges) {
    const from = nodeMap.get(edge.fromNode);
    const to = nodeMap.get(edge.toNode);
    if (!from || !to) continue;
    const auto = pickAutoSides(from, to);
    const fromSide = edge.fromSide || auto.fromSide;
    const toSide = edge.toSide || auto.toSide;
    const p1 = getNodeAnchorPoint(from, fromSide);
    const p2 = getNodeAnchorPoint(to, toSide);
    const { d, midX, midY } = buildEdgePath(
      p1,
      fromSide,
      p2,
      toSide,
      edge.pwPathStyle || "bezier"
    );
    const c = resolveCanvasColor(edge.color);
    const stroke = c?.border || theme.muted;
    const dash =
      edge.pwLineStyle === "dashed"
        ? ' stroke-dasharray="8 5"'
        : edge.pwLineStyle === "dotted"
          ? ' stroke-dasharray="2 5"'
          : "";
    const markerEnd =
      edge.toEnd === "none" ? "" : ' marker-end="url(#pw-exp-arrow)"';
    const markerStart =
      edge.fromEnd === "arrow" ? ' marker-start="url(#pw-exp-arrow)"' : "";
    parts.push(
      `<path d="${d}" fill="none" stroke="${escapeXml(stroke)}" stroke-width="2"${dash}${markerStart}${markerEnd}/>`
    );
    if (edge.label) {
      const boxW = Math.max(52, edge.label.length * 7.6 + 18);
      parts.push(
        `<rect x="${midX - boxW / 2}" y="${midY - 12}" width="${boxW}" height="24" rx="6" fill="${escapeXml(theme.cardBg)}" stroke="${escapeXml(stroke)}" stroke-width="1"/>`,
        `<text x="${midX}" y="${midY + 4}" text-anchor="middle" fill="${escapeXml(theme.text)}" font-family="system-ui, -apple-system, sans-serif" font-size="11" font-weight="600">${escapeXml(edge.label)}</text>`
      );
    }
  }

  // Non-group cards
  for (const node of orderedNodes) {
    if (node.type === "group") continue;
    const h = getEffectiveNodeHeight(node);
    const c = resolveCanvasColor(node.color);
    const stroke = c?.border || theme.border;
    const fill = c?.bg ? theme.cardBg : theme.cardBg;
    const clipId = `clip-${node.id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const displayTitle = getNodeDisplayTitle(node, noteMap);
    const body = getNodeBodyText(node, noteMap);
    const charsPerLine = Math.max(18, Math.floor((node.width - 28) / 6.8));
    const maxLines = Math.max(1, Math.floor((h - 42) / 16));
    const bodyLines = node.pwCollapsed
      ? []
      : wrapTextLines(body, charsPerLine, maxLines);

    parts.push(
      `<clipPath id="${clipId}"><rect x="${node.x + 8}" y="${node.y + 8}" width="${Math.max(10, node.width - 16)}" height="${Math.max(10, h - 16)}"/></clipPath>`,
      `<rect x="${node.x}" y="${node.y}" width="${node.width}" height="${h}" rx="12" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="1.8"/>`
    );
    if (c?.bg) {
      parts.push(
        `<rect x="${node.x}" y="${node.y}" width="${node.width}" height="${h}" rx="12" fill="${escapeXml(c.bg)}"/>`
      );
    }
    parts.push(`<g clip-path="url(#${clipId})">`);
    if (node.type !== "text" || node.pwCollapsed) {
      parts.push(
        `<text x="${node.x + 14}" y="${node.y + 24}" fill="${escapeXml(stroke)}" font-family="system-ui, -apple-system, sans-serif" font-size="12" font-weight="700">${escapeXml(displayTitle)}</text>`
      );
    }
    const textStartY = node.type !== "text" ? node.y + 44 : node.y + 26;
    bodyLines.forEach((line, idx) => {
      parts.push(
        `<text x="${node.x + 14}" y="${textStartY + idx * 16}" fill="${escapeXml(theme.text)}" font-family="system-ui, -apple-system, sans-serif" font-size="11.5">${escapeXml(line)}</text>`
      );
    });
    parts.push("</g>");
  }

  parts.push("</g></svg>");
  return { svg: parts.join("\n"), width, height };
}

export function triggerBlobDownload(
  content: BlobPart,
  filename: string,
  mimeType: string
) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadCanvasPng(
  svgString: string,
  width: number,
  height: number,
  filename: string
): Promise<void> {
  const scale = 2;
  const svgBlob = new Blob([svgString], {
    type: "image/svg+xml;charset=utf-8",
  });
  const url = URL.createObjectURL(svgBlob);
  try {
    await new Promise<void>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = width * scale;
        canvas.height = height * scale;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas 2D context unavailable"));
          return;
        }
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0);
        canvas.toBlob((blob) => {
          if (!blob) {
            reject(new Error("Failed to encode PNG"));
            return;
          }
          triggerBlobDownload(blob, filename, "image/png");
          resolve();
        }, "image/png");
      };
      img.onerror = () => reject(new Error("Failed to render SVG to image"));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
