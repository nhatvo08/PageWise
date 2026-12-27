import type { CanvasArrowHead, JsonCanvasData, JsonCanvasNode, NoteItem } from "@/contracts";
import { CANVAS_COLOR_PRESETS } from "./canvas-colors";
import { getEffectiveNodeHeight } from "./canvas-geometry";
import { buildStrokeSvgPath } from "./canvas-freehand";
import { getShapeStrokeDash } from "./canvas-shapes";
import { getReadableTextColorForFill } from "./canvas-style-presets";
import { adaptColorForTheme } from "./engine/adaptive-color";
import { resolveColorHex, escXml } from "./svg-format";
import {
  renderNodeShapeXml,
  renderNodeTextAndBadgeXml,
} from "./appendSvgNodesHelpers";

interface AppendSvgNodesArgs {
  visibleNodes: JsonCanvasNode[];
  textDefault: "#0f172a" | "#f1f5f9";
  isDark: boolean;
  registerMarker: (head: CanvasArrowHead, color: string) => string | undefined;
  nodeParts: string[];
  cardBg: "#1e293b" | "#ffffff";
  adaptive: boolean;
  cardStroke: "#334155" | "#cbd5e1";
  effectDefs: string[];
  data: JsonCanvasData;
  options: { isDark?: boolean; padding?: number; canvasTitle?: string } | undefined;
  noteMap: Map<string, NoteItem>;
}

function renderStrokeNodeXml(
  n: JsonCanvasNode,
  transformAttr: string,
  opacity: number,
  textDefault: string,
  isDark: boolean,
  registerMarker: (head: CanvasArrowHead, color: string) => string | undefined
): string {
  const stroke = resolveColorHex(n.pwStyle?.stroke, textDefault, isDark);
  const sw = n.pwStyle?.strokeWidth ?? 2.5;
  const d = buildStrokeSvgPath(n.pwPathPoints || [], n.pwKind === "freehand");
  const dash = getShapeStrokeDash(n.pwStyle?.strokeDash);
  const sId = n.pwKind === "line" ? registerMarker(n.pwStartArrow || "none", stroke) : undefined;
  const eId = n.pwKind === "line" ? registerMarker(n.pwEndArrow || "arrow", stroke) : undefined;

  return (
    `<g transform="${transformAttr}" opacity="${opacity}">` +
    `<path d="${d}" fill="none" stroke="${escXml(stroke)}" stroke-width="${sw}" ${dash ? `stroke-dasharray="${dash}"` : ""} stroke-linecap="round" stroke-linejoin="round" ${sId ? `marker-start="url(#${sId})"` : ""} ${eId ? `marker-end="url(#${eId})"` : ""} />` +
    `</g>`
  );
}

function resolveNodeVisualStyle(
  n: JsonCanvasNode,
  cardBg: string,
  cardStroke: string,
  textDefault: string,
  isDark: boolean,
  adaptive: boolean
) {
  const preset = n.color ? CANVAS_COLOR_PRESETS[n.color] : undefined;
  const rawFill = resolveColorHex(n.pwStyle?.fill, cardBg, isDark);
  const fill = adaptive ? adaptColorForTheme(rawFill, isDark, "fill") || cardBg : rawFill;
  const rawStroke = resolveColorHex(n.pwStyle?.stroke || preset?.border, cardStroke, isDark);
  const stroke = adaptive
    ? adaptColorForTheme(rawStroke, isDark, "stroke") || cardStroke
    : rawStroke;
  const rawTextColor = resolveColorHex(
    getReadableTextColorForFill(fill, n.pwStyle?.textColor),
    textDefault,
    isDark
  );
  const textColor = adaptive
    ? adaptColorForTheme(rawTextColor, isDark, "text") || textDefault
    : rawTextColor;

  return {
    fill,
    stroke,
    sw: n.pwStyle?.strokeWidth ?? 1.5,
    dash: getShapeStrokeDash(n.pwStyle?.strokeDash),
    shape: n.pwShape || "rounded",
    textColor,
    fontSize: n.pwStyle?.fontSize ?? 13,
    align: n.pwStyle?.textAlign ?? (n.pwShape ? "center" : "left"),
  } as const;
}

function registerNodeEffectDefs(
  n: JsonCanvasNode,
  fill: string,
  isDark: boolean,
  effectDefs: string[]
) {
  let effectiveFill = escXml(fill);
  const safeUid = n.id.replace(/[^a-zA-Z0-9]/g, "");

  if (n.pwStyle?.fillGradient) {
    const gid = `g_${safeUid}`;
    const g2 = resolveColorHex(n.pwStyle.fillGradient, fill, isDark);
    const gc =
      n.pwStyle.gradientDir === "horizontal"
        ? `x1="0%" y1="0%" x2="100%" y2="0%"`
        : n.pwStyle.gradientDir === "diagonal"
          ? `x1="0%" y1="0%" x2="100%" y2="100%"`
          : `x1="0%" y1="0%" x2="0%" y2="100%"`;
    effectDefs.push(
      `<linearGradient id="${gid}" ${gc}><stop offset="0%" stop-color="${escXml(fill)}" /><stop offset="100%" stop-color="${escXml(g2)}" /></linearGradient>`
    );
    effectiveFill = `url(#${gid})`;
  }

  const glassId = n.pwStyle?.glass ? `gl_${safeUid}` : null;
  if (glassId) {
    effectDefs.push(
      `<linearGradient id="${glassId}" x1="0%" y1="0%" x2="0%" y2="100%">` +
        `<stop offset="0%" stop-color="#ffffff" stop-opacity="0.45" />` +
        `<stop offset="48%" stop-color="#ffffff" stop-opacity="0.12" />` +
        `<stop offset="52%" stop-color="#ffffff" stop-opacity="0" />` +
        `<stop offset="100%" stop-color="#000000" stop-opacity="0.06" /></linearGradient>`
    );
  }

  const sketchId = n.pwStyle?.sketch ? `sk_${safeUid}` : null;
  if (sketchId) {
    effectDefs.push(
      `<filter id="${sketchId}" x="-6%" y="-6%" width="112%" height="112%">` +
        `<feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" result="noise" />` +
        `<feDisplacementMap in="SourceGraphic" in2="noise" scale="2.2" xChannelSelector="R" yChannelSelector="G" /></filter>`
    );
  }

  const shadowId = n.pwStyle?.shadow ? `sh_${safeUid}` : null;
  if (shadowId) {
    const sdx = n.pwStyle?.shadowOffsetX ?? 0;
    const sdy = n.pwStyle?.shadowOffsetY ?? 6;
    const sblur = Math.max(0, (n.pwStyle?.shadowBlur ?? 14) / 2);
    const scol = escXml(n.pwStyle?.shadowColor || "rgba(0,0,0,0.18)");
    effectDefs.push(
      `<filter id="${shadowId}" x="-20%" y="-20%" width="140%" height="140%">` +
        `<feDropShadow dx="${sdx}" dy="${sdy}" stdDeviation="${sblur}" flood-color="${scol}" /></filter>`
    );
  }

  return { effectiveFill, glassId, sketchId, shadowId };
}

export function appendSvgNodes({
  visibleNodes, textDefault, isDark, registerMarker, nodeParts, cardBg, adaptive, cardStroke,
  effectDefs, data, options, noteMap,
}: AppendSvgNodesArgs) {
  const sortedNodes = visibleNodes
    .filter((n) => n.type !== "group")
    .sort((a, b) => (a.pwZIndex ?? 0) - (b.pwZIndex ?? 0));

  for (const n of sortedNodes) {
    const h = getEffectiveNodeHeight(n);
    const opacity = n.pwStyle?.opacity ?? 1;
    const rot = n.pwRotation ?? 0;
    const transformAttr =
      Math.abs(rot) > 0.01
        ? `translate(${n.x}, ${n.y}) rotate(${rot} ${n.width / 2} ${h / 2})`
        : `translate(${n.x}, ${n.y})`;

    if (n.pwKind === "freehand" || n.pwKind === "line") {
      nodeParts.push(
        renderStrokeNodeXml(n, transformAttr, opacity, textDefault, isDark, registerMarker)
      );
      continue;
    }

    const visual = resolveNodeVisualStyle(n, cardBg, cardStroke, textDefault, isDark, adaptive);
    const effects = registerNodeEffectDefs(n, visual.fill, isDark, effectDefs);
    const inner: string[] = [];

    renderNodeShapeXml(n, h, cardBg, visual, effects, inner);
    renderNodeTextAndBadgeXml(n, h, visual, isDark, data, options, noteMap, inner);

    nodeParts.push(`<g transform="${transformAttr}" opacity="${opacity}">${inner.join("")}</g>`);
  }
}
