import type { JsonCanvasNode } from "@/contracts";
import { isStructuredTableShape } from "../canvas-shape-catalog";

/**
 * Compute snug bounding dimensions to fit a node's text or structured table rows.
 */
export function computeAutosizeNodeDimensions(node: JsonCanvasNode): {
  width: number;
  height: number;
} {
  const fontSize = node.pwStyle?.fontSize ?? 13;
  const charW = fontSize * 0.6;
  const lineH = fontSize * (node.pwStyle?.lineHeight ?? 1.42);

  if (isStructuredTableShape(node.pwShape)) {
    const titleLines = (node.text || "Entity").split(/\r?\n/);
    const rows = node.pwTableRows ?? [];
    const maxTitleLen = Math.max(8, ...titleLines.map((l) => l.length));
    const maxRowLen = rows.reduce((m, r) => Math.max(m, r.length), 0);
    const width = Math.max(
      170,
      Math.min(520, Math.ceil(Math.max(maxTitleLen * charW * 1.15, maxRowLen * (fontSize - 2) * 0.64) + 42))
    );
    const headerH = Math.max(32, titleLines.length * lineH + 14);
    const bodyH = rows.reduce(
      (sum, r) => sum + (r.trim() === "---" ? 10 : Math.max(20, fontSize + 7)),
      16
    );
    return { width, height: Math.max(96, Math.ceil(headerH + bodyH)) };
  }

  const rawText = (node.text || node.label || "").trim();
  if (!rawText) {
    return { width: Math.max(120, Math.min(200, node.width)), height: 64 };
  }

  const lines = rawText.split(/\r?\n/).map((l) => l.replace(/^#+\s*/, ""));
  const longest = lines.reduce((m, l) => Math.max(m, l.length), 0);

  // Shape padding factor for non-rectangular contours
  let padX = 36;
  let padY = 28;
  switch (node.pwShape) {
    case "diamond":
    case "erd_relationship":
    case "bpmn_gateway_xor":
    case "bpmn_gateway_and":
    case "bpmn_gateway_or":
      padX = 80;
      padY = 56;
      break;
    case "ellipse":
    case "uml_usecase":
    case "erd_attribute":
    case "cloud":
      padX = 56;
      padY = 40;
      break;
    case "triangle":
    case "merge":
      padX = 64;
      padY = 56;
      break;
    case "cylinder":
    case "cache":
    case "db_replica":
      padX = 36;
      padY = 52;
      break;
    case "parallelogram":
    case "hexagon":
    case "trapezoid":
      padX = 58;
      padY = 28;
      break;
    default:
      break;
  }

  const targetW = Math.max(96, Math.min(540, Math.ceil(longest * charW + padX)));
  const usableW = Math.max(48, targetW - padX);
  const charsPerLine = Math.max(8, Math.floor(usableW / charW));
  let wrappedLines = 0;
  for (const line of lines) {
    wrappedLines += Math.max(1, Math.ceil(line.length / charsPerLine));
  }
  const targetH = Math.max(
    node.pwShape === "plain_text" ? 36 : 52,
    Math.ceil(wrappedLines * lineH + padY)
  );
  return { width: targetW, height: targetH };
}
