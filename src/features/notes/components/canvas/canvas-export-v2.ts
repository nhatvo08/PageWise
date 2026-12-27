import type {
  CanvasArrowHead,
  JsonCanvasData,
  JsonCanvasEdge,
  JsonCanvasNode,
  NoteItem,
} from "@/contracts";
import { CANVAS_COLOR_PRESETS, pickAutoSides } from "./canvas-colors";
import { computeNodesBounds, getEffectiveNodeHeight } from "./canvas-geometry";
import { getLayerLookup, isNodeEffectivelyVisible } from "./canvas-layers";
import {
  buildRoutedEdgePath,
  getArrowMarkerPath,
  getPortAnchorPoint,
  resolveEdgeArrowHead,
  resolveEdgePort,
} from "./canvas-routing";
import { getShapeStrokeDash } from "./canvas-shapes";
import { adaptColorForTheme } from "./engine/adaptive-color";
import { getFloatingPerimeterPoint } from "./engine/perimeter";
import { getCollapsedHiddenNodeIds } from "./engine/container";
import { isHiddenByTags } from "./engine/tags";
import { buildJumpAwareSvgPath, computeEdgeJumpCrossings } from "./engine/line-jumps";
import { resolveColorHex, escXml } from "./svg-format";
import { appendSvgNodes } from "./appendSvgNodes";

type MarkerRegistrar = (head: CanvasArrowHead, color: string) => string | undefined;

function createMarkerRegistrar(cardBg: string, markerDefs: string[]): MarkerRegistrar {
  const usedMarkers = new Set<string>();
  return (head: CanvasArrowHead, color: string): string | undefined => {
    if (head === "none") return undefined;
    const spec = getArrowMarkerPath(head);
    if (!spec) return undefined;
    const safeColor = color.replace(/[^a-zA-Z0-9]/g, "");
    const id = `m_${head}_${safeColor}`;
    if (!usedMarkers.has(id)) {
      usedMarkers.add(id);
      const fillVal = !spec.filled ? "none" : spec.fillColor === "surface" ? cardBg : color;
      markerDefs.push(
        `<marker id="${id}" viewBox="0 0 10 10" refX="${spec.refX}" refY="5" markerWidth="7.5" markerHeight="7.5" orient="auto-start-reverse">` +
          `<path d="${spec.d}" fill="${fillVal}" stroke="${color}" stroke-width="${spec.filled && spec.fillColor !== "surface" ? 0.8 : 1.5}" stroke-linecap="round" stroke-linejoin="round" />` +
          `</marker>`
      );
    }
    return id;
  };
}

function renderSvgGroups(
  visibleNodes: JsonCanvasNode[],
  cardStroke: string,
  textDefault: string,
  isDark: boolean
): string[] {
  const sortedGroups = visibleNodes
    .filter((n) => n.type === "group")
    .sort((a, b) => (a.pwZIndex ?? 0) - (b.pwZIndex ?? 0));

  return sortedGroups.map((n) => {
    const h = getEffectiveNodeHeight(n);
    const preset = n.color ? CANVAS_COLOR_PRESETS[n.color] : undefined;
    const stroke = resolveColorHex(n.pwStyle?.stroke || preset?.border, cardStroke, isDark);
    const fill = resolveColorHex(n.pwStyle?.fill || preset?.bg, "rgba(148,163,184,0.08)", isDark);
    return (
      `<g transform="translate(${n.x}, ${n.y})">` +
      `<rect x="0" y="0" width="${n.width}" height="${h}" rx="14" fill="${escXml(fill)}" stroke="${escXml(stroke)}" stroke-width="1.5" stroke-dasharray="6 4" />` +
      `<text x="14" y="24" font-size="13" font-weight="700" fill="${escXml(textDefault)}" font-family="system-ui, sans-serif">${escXml(n.label || "")}</text>` +
      `</g>`
    );
  });
}

function routeExportEdges(
  edges: JsonCanvasEdge[],
  visibleNodes: JsonCanvasNode[],
  nodeMap: Map<string, JsonCanvasNode>,
  hiddenLayerIds: Set<string>,
  hiddenTags: Set<string>
) {
  return edges
    .filter(
      (e) =>
        !(e.pwLayerId && hiddenLayerIds.has(e.pwLayerId)) && !isHiddenByTags(e, hiddenTags)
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
        ? visibleNodes.filter((n) => n.id !== from.id && n.id !== to.id && n.type !== "group")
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
}

function renderSvgEdges(
  routedExportEdges: ReturnType<typeof routeExportEdges>,
  defaultJump: "none" | "arc" | "gap",
  edgeDefault: string,
  cardBg: string,
  cardStroke: string,
  textDefault: string,
  isDark: boolean,
  adaptive: boolean,
  registerMarker: MarkerRegistrar
): string[] {
  const edgeParts: string[] = [];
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
    const startId = registerMarker(resolveEdgeArrowHead(e, "from"), stroke);
    const endId = registerMarker(resolveEdgeArrowHead(e, "to"), stroke);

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

  return edgeParts;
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
  const bounds = computeNodesBounds(visibleNodes) || { x: 0, y: 0, width: 800, height: 600 };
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
  const adaptive = Boolean(data.pwAdaptiveColors ?? data.pwDiagram?.adaptiveColors);
  const defaultJump = data.pwDiagram?.lineJumps ?? "none";
  const registerMarker = createMarkerRegistrar(cardBg, markerDefs);

  const groupParts = renderSvgGroups(visibleNodes, cardStroke, textDefault, isDark);
  const routedExportEdges = routeExportEdges(
    data.edges, visibleNodes, nodeMap, hiddenLayerIds, hiddenTags
  );
  const edgeParts = renderSvgEdges(
    routedExportEdges, defaultJump, edgeDefault, cardBg, cardStroke,
    textDefault, isDark, adaptive, registerMarker
  );

  const nodeParts: string[] = [];
  appendSvgNodes({
    visibleNodes, textDefault, isDark, registerMarker, nodeParts, cardBg, adaptive,
    cardStroke, effectDefs, data, options, noteMap,
  });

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
