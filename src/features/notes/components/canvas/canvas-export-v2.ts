import { resolveShapeDefinition } from "@/core/shapes";
import type {
  CanvasArrowHead,
  JsonCanvasData,
  JsonCanvasNode,
  NoteItem,
} from "@/contracts";
import { renderStencilToSvgXml } from "./shapes/stencil-renderer";
import { CANVAS_COLOR_PRESETS, pickAutoSides } from "./canvas-colors";
import { computeNodesBounds, getEffectiveNodeHeight } from "./canvas-geometry";
import { buildStrokeSvgPath } from "./canvas-freehand";
import { getLayerLookup, isNodeEffectivelyVisible } from "./canvas-layers";
import {
  buildRoutedEdgePath,
  getArrowMarkerPath,
  getPortAnchorPoint,
  resolveEdgeArrowHead,
  resolveEdgePort,
} from "./canvas-routing";
import {
  buildShapeDetailPaths,
  buildShapeSvgPath,
  getShapeStrokeDash,
} from "./canvas-shapes";
import { getReadableTextColorForFill } from "./canvas-style-presets";
import { adaptColorForTheme } from "./engine/adaptive-color";
import { resolvePlaceholders } from "./engine/placeholders";
import { getFloatingPerimeterPoint } from "./engine/perimeter";
import { getCollapsedHiddenNodeIds } from "./engine/container";
import { isHiddenByTags } from "./engine/tags";
import {
  buildJumpAwareSvgPath,
  computeEdgeJumpCrossings,
} from "./engine/line-jumps";

function escXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function resolveColorHex(
  raw: string | undefined,
  fallback: string,
  isDark: boolean
): string {
  if (!raw || raw.trim() === "") return fallback;
  if (raw.startsWith("var(")) {
    if (raw.includes("accent-foreground")) return isDark ? "#0b0d11" : "#ffffff";
    if (raw.includes("accent-soft"))
      return isDark ? "rgba(141, 180, 255, 0.13)" : "rgba(37, 99, 235, 0.1)";
    if (raw.includes("accent")) return isDark ? "#8db4ff" : "#2563eb";
    if (raw.includes("success-soft"))
      return isDark ? "rgba(52, 211, 153, 0.14)" : "rgba(5, 150, 105, 0.12)";
    if (raw.includes("success")) return isDark ? "#34d399" : "#059669";
    if (raw.includes("danger-soft"))
      return isDark ? "rgba(248, 113, 113, 0.14)" : "#fef2f2";
    if (raw.includes("danger")) return isDark ? "#f87171" : "#dc2626";
    if (raw.includes("hl-yellow"))
      return isDark ? "rgba(202, 138, 4, 0.36)" : "rgba(254, 240, 138, 0.72)";
    if (raw.includes("hl-green"))
      return isDark ? "rgba(22, 163, 74, 0.34)" : "rgba(187, 247, 208, 0.72)";
    if (raw.includes("hl-blue"))
      return isDark ? "rgba(59, 130, 246, 0.36)" : "rgba(191, 219, 254, 0.72)";
    if (raw.includes("hl-pink"))
      return isDark ? "rgba(219, 39, 119, 0.34)" : "rgba(251, 207, 232, 0.72)";
    if (raw.includes("hl-purple"))
      return isDark ? "rgba(124, 58, 237, 0.36)" : "rgba(221, 214, 254, 0.72)";
    if (raw.includes("bg-elevated")) return isDark ? "#141821" : "#ffffff";
    if (raw.includes("border-strong")) return isDark ? "#2b3447" : "#cbd3e1";
    if (raw.includes("text-primary")) return isDark ? "#f2f4f8" : "#0f172a";
    if (raw.includes("text-secondary")) return isDark ? "#98a2b3" : "#475569";
    if (raw.includes("text-muted")) return isDark ? "#667085" : "#64748b";
    return fallback;
  }
  return raw;
}

function wrapTextLines(text: string, maxChars: number, maxLines: number): string[] {
  const clean = text.replace(/\r/g, "").trim();
  if (!clean) return [];
  const out: string[] = [];
  for (const para of clean.split("\n")) {
    const words = para.split(/\s+/);
    let line = "";
    for (const w of words) {
      if ((line + " " + w).trim().length > maxChars) {
        if (line) out.push(line);
        line = w;
        if (out.length >= maxLines) break;
      } else {
        line = (line + " " + w).trim();
      }
    }
    if (line && out.length < maxLines) out.push(line);
    if (out.length >= maxLines) break;
  }
  return out;
}

function getExportLabel(n: JsonCanvasNode, noteMap: Map<string, NoteItem>): string {
  if (n.type === "group") return n.label || "";
  if (n.type === "file") {
    if (n.pwNoteId) {
      const note = noteMap.get(n.pwNoteId);
      if (note) return `${note.title}\n${note.content.slice(0, 320)}`;
    }
    return n.label || n.file || "";
  }
  if (n.type === "link") return n.label || n.url || "";
  return n.text || "";
}

/**
 * Vector SVG export v2: supports all 57 shapes, detail overlays, rotation, flip,
 * freehand/line strokes (with CSS var resolution), UML/ERD arrows, waypoints,
 * table rows, proper z-ordering (groups -> edges -> nodes), and hidden layers.
 */
function resolveFontFamilySvg(family?: "sans" | "serif" | "mono" | "hand"): string {
  switch (family) {
    case "serif":
      return "Georgia, Cambria, serif";
    case "mono":
      return "ui-monospace, SFMono-Regular, Menlo, monospace";
    case "hand":
      return "'Segoe Print', 'Comic Sans MS', cursive";
    case "sans":
    default:
      return "system-ui, -apple-system, sans-serif";
  }
}

export function canvasToSvgStringV2(
  data: JsonCanvasData,
  noteMap: Map<string, NoteItem>,
  options?: { isDark?: boolean; padding?: number; canvasTitle?: string }
): string {
  const isDark = options?.isDark ?? false;
  const pad = options?.padding ?? 48;
  const { hiddenLayerIds } = getLayerLookup(data);
  const collapsedHidden = getCollapsedHiddenNodeIds(data.nodes);
  const hiddenTags = new Set(data.pwHiddenTags ?? []);

  const visibleNodes = data.nodes.filter(
    (n) =>
      isNodeEffectivelyVisible(n, hiddenLayerIds) &&
      !collapsedHidden.has(n.id) &&
      !isHiddenByTags(n, hiddenTags)
  );
  const bounds = computeNodesBounds(visibleNodes) || {
    x: 0,
    y: 0,
    width: 800,
    height: 600,
  };
  const vx = Math.round(bounds.x - pad);
  const vy = Math.round(bounds.y - pad);
  const vw = Math.max(400, Math.round(bounds.width + pad * 2));
  const vh = Math.max(300, Math.round(bounds.height + pad * 2));

  const bg = data.pwDiagram?.backgroundColor || (isDark ? "#0f172a" : "#f8fafc");
  const cardBg = isDark ? "#1e293b" : "#ffffff";
  const cardStroke = isDark ? "#334155" : "#cbd5e1";
  const textDefault = isDark ? "#f1f5f9" : "#0f172a";
  const edgeDefault = isDark ? "#94a3b8" : "#64748b";

  const nodeMap = new Map(visibleNodes.map((n) => [n.id, n]));
  const markerDefs: string[] = [];
  const effectDefs: string[] = [];
  const usedMarkers = new Set<string>();
  const adaptive = Boolean(data.pwAdaptiveColors ?? data.pwDiagram?.adaptiveColors);
  const defaultJump = data.pwDiagram?.lineJumps ?? "none";

  const registerMarker = (head: CanvasArrowHead, color: string): string | undefined => {
    if (head === "none") return undefined;
    const spec = getArrowMarkerPath(head);
    if (!spec) return undefined;
    const safeColor = color.replace(/[^a-zA-Z0-9]/g, "");
    const id = `m_${head}_${safeColor}`;
    if (!usedMarkers.has(id)) {
      usedMarkers.add(id);
      const fillVal = !spec.filled
        ? "none"
        : spec.fillColor === "surface"
          ? cardBg
          : color;
      markerDefs.push(
        `<marker id="${id}" viewBox="0 0 10 10" refX="${spec.refX}" refY="5" markerWidth="7.5" markerHeight="7.5" orient="auto-start-reverse">` +
          `<path d="${spec.d}" fill="${fillVal}" stroke="${color}" stroke-width="${spec.filled && spec.fillColor !== "surface" ? 0.8 : 1.5}" stroke-linecap="round" stroke-linejoin="round" />` +
          `</marker>`
      );
    }
    return id;
  };

  const groupParts: string[] = [];
  const edgeParts: string[] = [];
  const nodeParts: string[] = [];

  // 1. Groups first
  const sortedGroups = visibleNodes
    .filter((n) => n.type === "group")
    .sort((a, b) => (a.pwZIndex ?? 0) - (b.pwZIndex ?? 0));

  for (const n of sortedGroups) {
    const h = getEffectiveNodeHeight(n);
    const preset = n.color ? CANVAS_COLOR_PRESETS[n.color] : undefined;
    const stroke = resolveColorHex(n.pwStyle?.stroke || preset?.border, cardStroke, isDark);
    const fill = resolveColorHex(n.pwStyle?.fill || preset?.bg, "rgba(148,163,184,0.08)", isDark);
    groupParts.push(
      `<g transform="translate(${n.x}, ${n.y})">` +
        `<rect x="0" y="0" width="${n.width}" height="${h}" rx="14" fill="${escXml(fill)}" stroke="${escXml(stroke)}" stroke-width="1.5" stroke-dasharray="6 4" />` +
        `<text x="14" y="24" font-size="13" font-weight="700" fill="${escXml(textDefault)}" font-family="system-ui, sans-serif">${escXml(n.label || "")}</text>` +
        `</g>`
    );
  }

  // 2. Edges above groups, below foreground nodes (with floating perimeter & line jumps)
  const routedExportEdges = data.edges
    .filter(
      (e) =>
        !(e.pwLayerId && hiddenLayerIds.has(e.pwLayerId)) &&
        !isHiddenByTags(e, hiddenTags)
    )
    .map((e) => {
      const from = nodeMap.get(e.fromNode);
      const to = nodeMap.get(e.toNode);
      if (!from || !to) return null;
      const auto = pickAutoSides(from, to);
      const fp = resolveEdgePort(e.fromSide, e.pwFromPort, auto.fromSide);
      const tp = resolveEdgePort(e.toSide, e.pwToPort, auto.toSide);
      const p1 = e.pwFloatingFrom
        ? getFloatingPerimeterPoint(from, {
            x: to.x + to.width / 2,
            y: to.y + getEffectiveNodeHeight(to) / 2,
          })
        : getPortAnchorPoint(from, fp.side, fp.offset, fp.rowIndex);
      const p2 = e.pwFloatingTo
        ? getFloatingPerimeterPoint(to, {
            x: from.x + from.width / 2,
            y: from.y + getEffectiveNodeHeight(from) / 2,
          })
        : getPortAnchorPoint(to, tp.side, tp.offset, tp.rowIndex);
      const obstacles = e.pwAutoRoute
        ? visibleNodes.filter(
            (n) => n.id !== from.id && n.id !== to.id && n.type !== "group"
          )
        : undefined;
      const routed = buildRoutedEdgePath(p1, fp.side, p2, tp.side, e.pwPathStyle || "bezier", {
        waypoints: e.pwWaypoints,
        obstacles,
        autoRoute: e.pwAutoRoute,
        rounded: e.pwRounded,
        labelOffset: e.pwLabelOffset,
      });
      return { e, routed };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const exportJumpMap =
    defaultJump !== "none" ||
    routedExportEdges.some((x) => (x.e.pwJumpStyle ?? "none") !== "none")
      ? computeEdgeJumpCrossings(
          routedExportEdges.map((x) => ({ edgeId: x.e.id, points: x.routed.points }))
        )
      : new Map();

  for (const { e, routed } of routedExportEdges) {
    const js = e.pwJumpStyle ?? defaultJump;
    const edgeHits = js !== "none" ? exportJumpMap.get(e.id) : undefined;
    const pathD =
      js !== "none" && edgeHits && edgeHits.size > 0
        ? buildJumpAwareSvgPath(routed.points, edgeHits, js, 7)
        : routed.d;
    const preset = e.color ? CANVAS_COLOR_PRESETS[e.color] : undefined;
    const rawStroke = resolveColorHex(
      preset?.border || (e.color?.startsWith("#") ? e.color : undefined),
      edgeDefault,
      isDark
    );
    const stroke = adaptive
      ? adaptColorForTheme(rawStroke, isDark, "stroke") || edgeDefault
      : rawStroke;
    const dash = getShapeStrokeDash(e.pwLineStyle);
    const fromHead = resolveEdgeArrowHead(e, "from");
    const toHead = resolveEdgeArrowHead(e, "to");
    const startId = registerMarker(fromHead, stroke);
    const endId = registerMarker(toHead, stroke);

    edgeParts.push(
      `<path d="${pathD}" fill="none" stroke="${escXml(stroke)}" stroke-width="${e.pwStrokeWidth ?? 2}" ${dash ? `stroke-dasharray="${dash}"` : ""} stroke-linecap="round" stroke-linejoin="round" ${startId ? `marker-start="url(#${startId})"` : ""} ${endId ? `marker-end="url(#${endId})"` : ""} />`
    );
    if (e.label) {
      const lw = Math.max(44, e.label.length * 6.8 + 18);
      edgeParts.push(
        `<g transform="translate(${routed.midX}, ${routed.midY})">` +
          `<rect x="${-lw / 2}" y="-12" width="${lw}" height="24" rx="6" fill="${escXml(e.pwLabelBg || cardBg)}" stroke="${escXml(cardStroke)}" />` +
          `<text text-anchor="middle" dominant-baseline="central" font-size="${e.pwFontSize ?? 11}" fill="${escXml(textDefault)}" font-family="system-ui, sans-serif">${escXml(e.label)}</text>` +
          `</g>`
      );
    }
  }

  // 3. Foreground nodes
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
      const stroke = resolveColorHex(n.pwStyle?.stroke, textDefault, isDark);
      const sw = n.pwStyle?.strokeWidth ?? 2.5;
      const d = buildStrokeSvgPath(n.pwPathPoints || [], n.pwKind === "freehand");
      const dash = getShapeStrokeDash(n.pwStyle?.strokeDash);
      const sId = n.pwKind === "line" ? registerMarker(n.pwStartArrow || "none", stroke) : undefined;
      const eId = n.pwKind === "line" ? registerMarker(n.pwEndArrow || "arrow", stroke) : undefined;
      nodeParts.push(
        `<g transform="${transformAttr}" opacity="${opacity}">` +
          `<path d="${d}" fill="none" stroke="${escXml(stroke)}" stroke-width="${sw}" ${dash ? `stroke-dasharray="${dash}"` : ""} stroke-linecap="round" stroke-linejoin="round" ${sId ? `marker-start="url(#${sId})"` : ""} ${eId ? `marker-end="url(#${eId})"` : ""} />` +
          `</g>`
      );
      continue;
    }

    const preset = n.color ? CANVAS_COLOR_PRESETS[n.color] : undefined;
    const rawFill = resolveColorHex(n.pwStyle?.fill, cardBg, isDark);
    const fill = adaptive
      ? adaptColorForTheme(rawFill, isDark, "fill") || cardBg
      : rawFill;
    const rawStroke = resolveColorHex(n.pwStyle?.stroke || preset?.border, cardStroke, isDark);
    const stroke = adaptive
      ? adaptColorForTheme(rawStroke, isDark, "stroke") || cardStroke
      : rawStroke;
    const sw = n.pwStyle?.strokeWidth ?? 1.5;
    const dash = getShapeStrokeDash(n.pwStyle?.strokeDash);
    const shape = n.pwShape || "rounded";
    const rawTextColor = resolveColorHex(
      getReadableTextColorForFill(fill, n.pwStyle?.textColor),
      textDefault,
      isDark
    );
    const textColor = adaptive
      ? adaptColorForTheme(rawTextColor, isDark, "text") || textDefault
      : rawTextColor;
    const fontSize = n.pwStyle?.fontSize ?? 13;
    const align = n.pwStyle?.textAlign ?? (n.pwShape ? "center" : "left");

    // Gradient / Glass / Sketch SVG defs when requested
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

    const inner: string[] = [];
    if (n.pwAssetUrl) {
      inner.push(
        `<rect x="0" y="0" width="${n.width}" height="${h}" rx="12" fill="${escXml(cardBg)}" stroke="${escXml(stroke)}" stroke-width="${sw}" />` +
          `<image href="${escXml(n.pwAssetUrl)}" x="4" y="4" width="${Math.max(10, n.width - 8)}" height="${Math.max(10, h - 8)}" preserveAspectRatio="xMidYMid meet" />`
      );
    } else if (n.pwCustomStencil) {
      inner.push(
        renderStencilToSvgXml({
          width: n.width,
          height: h,
          viewBox: n.pwCustomStencil.viewBox,
          primitives: n.pwCustomStencil.primitives,
          svgBody: n.pwCustomStencil.svgBody,
          colorMode: n.pwCustomStencil.colorMode,
          svgPath: n.pwCustomStencil.svgPath,
          keepAspect: n.pwCustomStencil.keepAspect,
          flipX: n.pwFlipX,
          flipY: n.pwFlipY,
          idPrefix: `ex_${n.id.replace(/[^a-z0-9]/gi, "")}`,
          colors: {
            fill: effectiveFill,
            stroke,
            bg: cardBg,
            text: textColor,
            strokeWidth: sw,
            strokeDash: dash,
          },
        })
      );
    } else if (shape !== "plain_text") {
      const regDef = resolveShapeDefinition(shape);
      if ((regDef?.primitives && regDef.primitives.length > 0) || regDef?.svgBody) {
        inner.push(
          renderStencilToSvgXml({
            width: n.width,
            height: h,
            viewBox: regDef.viewBox,
            primitives: regDef.primitives,
            svgBody: regDef.svgBody,
            colorMode: regDef.colorMode,
            keepAspect: regDef.keepAspect,
            flipX: n.pwFlipX,
            flipY: n.pwFlipY,
            idPrefix: `ex_${n.id.replace(/[^a-z0-9]/gi, "")}`,
            colors: {
              fill: effectiveFill,
              stroke,
              bg: cardBg,
              text: textColor,
              strokeWidth: sw,
              strokeDash: dash,
            },
          })
        );
      } else {
        const d = regDef?.buildOutlinePath
          ? regDef.buildOutlinePath(
              n.width,
              h,
              n.pwStyle?.borderRadius ?? 12,
              n.pwShapeParams as Record<string, number | undefined> | undefined
            )
          : buildShapeSvgPath(
              shape,
              n.width,
              h,
              n.pwStyle?.borderRadius ?? 12,
              n.pwShapeParams
            );
        const flipTransform =
          n.pwFlipX || n.pwFlipY
            ? ` transform="translate(${n.pwFlipX ? n.width : 0}, ${n.pwFlipY ? h : 0}) scale(${n.pwFlipX ? -1 : 1}, ${n.pwFlipY ? -1 : 1})"`
            : "";
        const filterAttr = sketchId
          ? ` filter="url(#${sketchId})"`
          : shadowId
            ? ` filter="url(#${shadowId})"`
            : "";
        inner.push(
          `<g${flipTransform}${filterAttr}><path d="${d}" fill="${effectiveFill}" stroke="${escXml(stroke)}" stroke-width="${sw}" ${dash ? `stroke-dasharray="${dash}"` : ""} stroke-linejoin="round" />`
        );
        if (n.pwStyle?.doubleBorder && n.width > 20 && h > 20) {
          const innerD = regDef?.buildOutlinePath
            ? regDef.buildOutlinePath(
                n.width - 10,
                h - 10,
                Math.max(0, (n.pwStyle?.borderRadius ?? 12) - 4),
                n.pwShapeParams as Record<string, number | undefined> | undefined
              )
            : buildShapeSvgPath(
                shape,
                n.width - 10,
                h - 10,
                Math.max(0, (n.pwStyle?.borderRadius ?? 12) - 4),
                n.pwShapeParams
              );
          inner.push(
            `<path d="${innerD}" transform="translate(5, 5)" fill="none" stroke="${escXml(stroke)}" stroke-width="${Math.max(1, sw * 0.75)}" ${dash ? `stroke-dasharray="${dash}"` : ""} stroke-linejoin="round" />`
          );
        }
        if (glassId) {
          inner.push(`<path d="${d}" fill="url(#${glassId})" stroke="none" />`);
        }
        const details = regDef?.buildDetailPaths
          ? regDef.buildDetailPaths(
              n.width,
              h,
              n.pwShapeParams as Record<string, number | undefined> | undefined
            )
          : buildShapeDetailPaths(shape, n.width, h, n.pwShapeParams);
        for (const det of details) {
          inner.push(
            `<path d="${det.d}" fill="${escXml(det.fill || "none")}" stroke="${escXml(stroke)}" stroke-width="${Math.max(0.8, sw * (det.strokeWidthFactor ?? 1))}" ${det.dash ? `stroke-dasharray="${det.dash}"` : ""} />`
          );
        }
        inner.push(`</g>`);
      }
    }

    if (!n.pwAssetUrl) {
      const placeholderCtx = {
        pageTitle: data.pwPageMeta?.title || "Page 1",
        canvasTitle: options?.canvasTitle || "Canvas",
      };
      const rawText = resolvePlaceholders(
        getExportLabel(n, noteMap),
        n,
        placeholderCtx
      );
      const fontFamily = resolveFontFamilySvg(n.pwStyle?.fontFamily);
      const fontStyleAttr = n.pwStyle?.fontStyle === "italic" ? ` font-style="italic"` : "";
      const textDecAttr =
        n.pwStyle?.textDecoration && n.pwStyle.textDecoration !== "none"
          ? ` text-decoration="${n.pwStyle.textDecoration}"`
          : "";
      const maxChars = Math.max(12, Math.floor((n.width - 24) / (fontSize * 0.56)));
      const lines = wrapTextLines(rawText, maxChars, Math.max(2, Math.floor((h - 16) / (fontSize * 1.4))));
      const tx = align === "center" ? n.width / 2 : align === "right" ? n.width - 14 : 14;
      const anchor = align === "center" ? "middle" : align === "right" ? "end" : "start";

      if (n.pwTableData && n.pwTableData.rows.length > 0) {
        const tbl = n.pwTableData;
        const rowCount = tbl.rows.length;
        const colCount = Math.max(1, ...tbl.rows.map((r) => r.length));
        const padX = 8;
        const padY = 8;
        const innerW = Math.max(20, n.width - padX * 2);
        const innerH = Math.max(20, h - padY * 2);
        const rawWidths = Array.from(
          { length: colCount },
          (_, ci) => tbl.colWidths?.[ci] ?? innerW / colCount
        );
        const totalRawW = rawWidths.reduce((s, w) => s + w, 0) || 1;
        const colWidths = rawWidths.map((w) => (w / totalRawW) * innerW);
        const rowH = Math.max(18, Math.min(36, innerH / rowCount));
        const cellFont = Math.max(9.5, fontSize - 1.5);
        tbl.rows.forEach((row, ri) => {
          const ry = padY + ri * rowH;
          if (ry >= h - 4) return;
          const isHeader = Boolean(tbl.headerRow && ri === 0);
          let cx = padX;
          for (let ci = 0; ci < colCount; ci++) {
            const cw = colWidths[ci];
            const cellText = resolvePlaceholders(row[ci] ?? "", n, placeholderCtx);
            const bgFill = isHeader ? (isDark ? "#1e3a8a" : "#dbeafe") : "none";
            inner.push(
              `<rect x="${cx}" y="${ry}" width="${cw}" height="${rowH}" fill="${bgFill}" stroke="${escXml(stroke)}" stroke-width="0.9" />` +
                `<text x="${cx + 6}" y="${ry + rowH / 2}" dominant-baseline="central" font-size="${cellFont}" font-weight="${isHeader ? "700" : "400"}" fill="${escXml(textColor)}" font-family="${fontFamily}">${escXml(cellText.slice(0, 64))}</text>`
            );
            cx += cw;
          }
        });
      } else if (n.pwTableRows && n.pwTableRows.length > 0) {
        inner.push(
          `<text x="${n.width / 2}" y="22" text-anchor="middle" font-size="${fontSize}" font-weight="700" fill="${escXml(textColor)}" font-family="${fontFamily}">${escXml(rawText.split("\n")[0] || "")}</text>` +
            `<line x1="2" y1="32" x2="${n.width - 2}" y2="32" stroke="${escXml(stroke)}" stroke-width="1" />`
        );
        n.pwTableRows.forEach((row, idx) => {
          const ry = 48 + idx * 18;
          if (ry < h - 6) {
            if (row.trim() === "---") {
              inner.push(`<line x1="2" y1="${ry - 6}" x2="${n.width - 2}" y2="${ry - 6}" stroke="${escXml(stroke)}" stroke-width="0.8" />`);
            } else {
              inner.push(`<text x="10" y="${ry}" font-size="${Math.max(10, fontSize - 2)}" fill="${escXml(textColor)}" font-family="ui-monospace, monospace">${escXml(resolvePlaceholders(row, n, placeholderCtx))}</text>`);
            }
          }
        });
      } else if (
        (n.pwShape || n.pwCustomStencil) &&
        n.pwStyle?.labelPosition &&
        n.pwStyle.labelPosition !== "inside"
      ) {
        const pos = n.pwStyle.labelPosition;
        const lx =
          pos === "left" ? -10 : pos === "right" ? n.width + 10 : n.width / 2;
        const ly =
          pos === "top" ? -10 : pos === "bottom" ? h + fontSize + 6 : h / 2;
        const la =
          pos === "left" ? "end" : pos === "right" ? "start" : "middle";
        const firstLine = rawText.replace(/\n+/g, " ").trim();
        inner.push(
          `<text x="${lx}" y="${ly}" text-anchor="${la}" dominant-baseline="central" font-size="${fontSize}" font-weight="${n.pwStyle?.fontWeight === "bold" ? "700" : "600"}"${fontStyleAttr}${textDecAttr} fill="${escXml(textColor)}" font-family="${fontFamily}">${escXml(firstLine)}</text>`
        );
      } else {
        const lineH = fontSize * (n.pwStyle?.lineHeight ?? 1.38);
        const startY =
          (n.pwShape || n.pwCustomStencil) && n.pwStyle?.verticalAlign !== "top"
            ? n.pwStyle?.verticalAlign === "bottom"
              ? Math.max(22, h - lines.length * lineH)
              : Math.max(22, (h - lines.length * lineH) / 2 + fontSize)
            : 26;
        lines.forEach((line, idx) => {
          inner.push(
            `<text x="${tx}" y="${startY + idx * lineH}" text-anchor="${anchor}" font-size="${fontSize}" font-weight="${n.pwStyle?.fontWeight === "bold" ? "700" : "400"}"${fontStyleAttr}${textDecAttr} fill="${escXml(textColor)}" font-family="${fontFamily}">${escXml(line)}</text>`
          );
        });
      }

      if (n.pwStyle?.iconBadge) {
        const ip = n.pwStyle.iconPosition ?? "top-left";
        const ix = ip === "top-right" ? n.width - 8 : ip === "above" ? n.width / 2 : 12;
        const iy = ip === "above" ? -10 : 12;
        inner.push(
          `<text x="${ix}" y="${iy}" text-anchor="middle" dominant-baseline="central" font-size="14">${escXml(n.pwStyle.iconBadge)}</text>`
        );
      }
    }

    nodeParts.push(`<g transform="${transformAttr}" opacity="${opacity}">${inner.join("")}</g>`);
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx} ${vy} ${vw} ${vh}" width="${vw}" height="${vh}">`,
    `<defs>${markerDefs.join("")}${effectDefs.join("")}</defs>`,
    `<rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="${escXml(bg)}" />`,
    ...groupParts,
    ...edgeParts,
    ...nodeParts,
    `</svg>`,
  ].join("\n");
}

/**
 * Vector PDF export via hidden print iframe with safe `onafterprint` cleanup.
 */
export function printCanvasToPdf(
  svgInput: string | string[],
  title = "Canvas"
): void {
  if (typeof document === "undefined") return;
  const pages = Array.isArray(svgInput) ? svgInput : [svgInput];
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }

  const bodyHtml = pages
    .map(
      (svg, idx) =>
        `<div class="pw-print-page"${idx < pages.length - 1 ? ' style="page-break-after:always;break-after:page;"' : ""}>${svg}</div>`
    )
    .join("");

  doc.open();
  doc.write(`<!doctype html><html><head><title>${escXml(title)}</title><style>
    @page { size: landscape; margin: 10mm; }
    html, body { margin: 0; padding: 0; width: 100%; background: #fff; }
    .pw-print-page { width: 100%; height: 100vh; display: flex; align-items: center; justify-content: center; }
    svg { max-width: 100%; max-height: 100vh; width: auto; height: auto; }
  </style></head><body>${bodyHtml}</body></html>`);
  doc.close();

  const cleanup = () => {
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
  };
  if (iframe.contentWindow) {
    iframe.contentWindow.onafterprint = cleanup;
  }
  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
  }, 150);
  setTimeout(cleanup, 60_000);
}
