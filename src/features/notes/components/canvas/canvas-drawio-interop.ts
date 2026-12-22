import type {
  CanvasLayer, JsonCanvasData, JsonCanvasEdge, JsonCanvasNode,
} from "@/contracts";
import { normalizeStrokeToNode } from "./canvas-freehand";
import { DEFAULT_LAYER_ID } from "./canvas-layers";
import { parseSvgToPrimitives } from "./shapes/stencil-importers";
import {
  decodeBase64Safe, drawioArrowToHead, drawioStyleToShape, escXml,
  parseDrawioPort, parseStyleMap, parseXmlAttrs, safeNum,
} from "./drawio-style";

export { exportCanvasToDrawioXml } from "./drawio-export";

export interface DrawioImportResult {
  data: JsonCanvasData;
  warnings: string[];
}

function parseSingleDiagramXml(
  diagramXml: string,
  idPrefix: string
): { nodes: JsonCanvasNode[]; edges: JsonCanvasEdge[]; layers?: CanvasLayer[] } {
  const objectDataByOrigId = new Map<string, Record<string, string>>();
  // Unwrap <UserObject> / <object> by transferring id & label onto inner <mxCell> and preserving custom attrs
  const normalizedXml = diagramXml.replace(
    /<(?:UserObject|object)\b([^>]*)>([\s\S]*?)<\/(?:UserObject|object)>/gi,
    (_full, wrapperAttrsRaw: string, inner: string) => {
      const wa = parseXmlAttrs(wrapperAttrsRaw);
      const custom: Record<string, string> = {};
      for (const [k, v] of Object.entries(wa)) {
        if (k !== "id" && k !== "label" && k !== "placeholders") {
          custom[k] = v;
        }
      }
      if (wa.id && Object.keys(custom).length > 0) {
        objectDataByOrigId.set(wa.id, custom);
      }
      return inner.replace(/<mxCell\b([^>]*)/i, (_m, cellAttrs: string) => {
        const extraId = wa.id && !/\bid="/.test(cellAttrs) ? ` id="${escXml(wa.id)}"` : "";
        const extraVal = wa.label && !/\bvalue="/.test(cellAttrs) ? ` value="${escXml(wa.label)}"` : "";
        return `<mxCell${cellAttrs}${extraId}${extraVal}`;
      });
    }
  );

  const rawVertices: Array<{
    origId: string;
    parentId: string;
    node: JsonCanvasNode;
  }> = [];
  const edges: JsonCanvasEdge[] = [];
  const drawioLayers: CanvasLayer[] = [];
  const layerOrigIds = new Map<string, string>();
  const edgeParents = new Map<string, string>();
  const origToNewId = new Map<string, string>();
  const cellRe = /<mxCell\b([^>]*?)(?:\/>|>([\s\S]*?)<\/mxCell>)/g;
  let match: RegExpExecArray | null;

  while ((match = cellRe.exec(normalizedXml)) !== null) {
    const attrs = parseXmlAttrs(match[1]);
    const body = match[2] || "";
    const origId = attrs.id;
    if (!origId || origId === "0") continue;

    // Detect draw.io layer cells (direct children of root "0" with no vertex/edge flag)
    if (attrs.parent === "0" && attrs.vertex !== "1" && attrs.edge !== "1") {
      const layerId = origId === "1" ? DEFAULT_LAYER_ID :
        origId === "default" || origId.length > 114 ? "import_" + drawioLayers.length : "layer_" + origId;
      layerOrigIds.set(origId, layerId);
      const layerStyle = parseStyleMap(attrs.style || "");
      drawioLayers.push({
        id: layerId,
        name: (attrs.value || (origId === "1" ? "Background" : `Layer ${drawioLayers.length + 1}`)).trim(),
        visible: attrs.visible !== "0",
        locked: layerStyle.locked === "1",
        opacity: Math.min(1, Math.max(0.05, safeNum(layerStyle.opacity, 100) / 100)),
        order: drawioLayers.length,
      });
      continue;
    }

    const styleStr = attrs.style || "";
    const styleMap = parseStyleMap(styleStr);

    if (attrs.vertex === "1") {
      const geoMatch = /<mxGeometry\b([^>]*?)\/?>/.exec(body);
      const geo = geoMatch ? parseXmlAttrs(geoMatch[1]) : {};
      const x = safeNum(geo.x, 0);
      const y = safeNum(geo.y, 0);
      const width = Math.max(1, safeNum(geo.width, 180));
      const height = Math.max(1, safeNum(geo.height, 80));
      const cleanText = (attrs.value || "")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<[^>]+>/g, "")
        .trim();

      const newId = `${idPrefix}_n_${origId}`;
      origToNewId.set(origId, newId);

      const pwStyle: JsonCanvasNode["pwStyle"] = {};
      if (styleMap.fillColor && styleMap.fillColor !== "none" && styleMap.fillColor !== "default") {
        pwStyle.fill = styleMap.fillColor;
      }
      if (styleMap.strokeColor && styleMap.strokeColor !== "none" && styleMap.strokeColor !== "default") {
        pwStyle.stroke = styleMap.strokeColor;
      }
      if (styleMap.fontColor && styleMap.fontColor !== "default") {
        pwStyle.textColor = styleMap.fontColor;
      }
      if (styleMap.strokeWidth) pwStyle.strokeWidth = safeNum(styleMap.strokeWidth, 1.5);
      if (styleMap.dashed === "1") {
        pwStyle.strokeDash = styleMap.dashPattern?.startsWith("1 ") ? "dotted" : "dashed";
      }
      if (styleMap.fontSize) pwStyle.fontSize = safeNum(styleMap.fontSize, 13);
      if (styleMap.shadow === "1") pwStyle.shadow = true;
      if (styleMap.double === "1") pwStyle.doubleBorder = true;
      if (styleMap.opacity) {
        pwStyle.opacity = Math.max(0.05, Math.min(1, safeNum(styleMap.opacity, 100) / 100));
      }

      const isContainer = /container=1/i.test(styleStr);
      // Extract embedded SVG data URI (`image=data:image/svg+xml;base64,...`) into native pwCustomStencil
      let pwCustomStencil: JsonCanvasNode["pwCustomStencil"];
      const svgB64Match = /image=data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)/i.exec(styleStr);
      if (!isContainer && svgB64Match) {
        const parsedSvg = parseSvgToPrimitives(decodeBase64Safe(svgB64Match[1]));
        if (parsedSvg.primitives.length > 0) {
          pwCustomStencil = {
            viewBox: parsedSvg.viewBox,
            name: cleanText || "Draw.io SVG",
            primitives: parsedSvg.primitives,
            keepAspect: styleMap.imageAspect !== "0",
          };
        }
      }
      // Capture inline `shape=stencil(<base64>)` for async inflation in codec-drawio.ts
      const inlineStencilMatch = /shape=stencil\(([^)]+)\)/i.exec(styleStr);
      const customMeta = objectDataByOrigId.get(origId);
      const pwData: Record<string, string> | undefined =
        customMeta || inlineStencilMatch
          ? {
              ...(customMeta || {}),
              ...(inlineStencilMatch ? { _drawioStencilB64: inlineStencilMatch[1] } : {}),
            }
          : undefined;

      const node: JsonCanvasNode = {
        id: newId,
        type: isContainer ? "group" : "text",
        x,
        y,
        width,
        height,
        ...(isContainer ? { label: cleanText } : { text: cleanText }),
        pwShape: isContainer ? undefined : drawioStyleToShape(styleStr),
        pwCustomStencil,
        pwData,
        pwLocked: styleMap.locked === "1" || undefined,
        pwHidden: attrs.visible === "0" || undefined,
        pwStyle: Object.keys(pwStyle).length > 0 ? pwStyle : undefined,
        pwRotation: styleMap.rotation ? safeNum(styleMap.rotation, 0) : undefined,
        pwFlipX: styleMap.flipH === "1" ? true : undefined,
        pwFlipY: styleMap.flipV === "1" ? true : undefined,
      };
      rawVertices.push({ origId, parentId: attrs.parent || "1", node });
    } else if (attrs.edge === "1") {
      let start, end;
      const waypoints: Array<{ x: number; y: number }> = [];
      const ptRe = /<mxPoint\b([^>]*?)\/>/g;
      let pm: RegExpExecArray | null;
      while ((pm = ptRe.exec(body)) !== null) {
        const pa = parseXmlAttrs(pm[1]);
        const point = { x: safeNum(pa.x, 0), y: safeNum(pa.y, 0) };
        if (pa.as === "sourcePoint") start = point;
        else if (pa.as === "targetPoint") end = point;
        else if (!pa.as) waypoints.push(point);
      }
      const cleanLabel = (attrs.value || "").replace(/<[^>]+>/g, "").trim();
      const fromPort =
        styleMap.exitX !== undefined && styleMap.exitY !== undefined
          ? parseDrawioPort(safeNum(styleMap.exitX, 0.5), safeNum(styleMap.exitY, 0.5))
          : undefined;
      const toPort =
        styleMap.entryX !== undefined && styleMap.entryY !== undefined
          ? parseDrawioPort(safeNum(styleMap.entryX, 0.5), safeNum(styleMap.entryY, 0.5))
          : undefined;
      const pwFromArrow = drawioArrowToHead(styleMap.startArrow);
      const pwToArrow = drawioArrowToHead(styleMap.endArrow);
      if (!attrs.source || !attrs.target) {
        if (start && end) {
          const id = `${idPrefix}_n_${origId}`;
          const node = normalizeStrokeToNode({
            id, kind: waypoints.length || styleMap.pwKind === "freehand" ? "freehand" : "line",
            worldPoints: [start, ...waypoints, end], stroke: styleMap.strokeColor,
            strokeWidth: safeNum(styleMap.strokeWidth, 2.5), startArrow: pwFromArrow, endArrow: pwToArrow,
          });
          if (node) {
            origToNewId.set(origId, id);
            node.pwLocked = styleMap.locked === "1";
            node.pwHidden = attrs.visible === "0";
            rawVertices.push({ origId, parentId: attrs.parent || "1", node });
          }
        }
        continue;
      }
      const edgeId = `${idPrefix}_e_${origId}`;
      edgeParents.set(edgeId, attrs.parent || "1");
      edges.push({
        id: edgeId,
        fromNode: attrs.source,
        toNode: attrs.target,
        fromSide: fromPort?.side,
        toSide: toPort?.side,
        pwFromPort: fromPort,
        pwToPort: toPort,
        pwFromArrow,
        pwToArrow,
        fromEnd: pwFromArrow && pwFromArrow !== "none" ? "arrow" : undefined,
        toEnd: pwToArrow === "none" ? "none" : "arrow",
        color:
          styleMap.strokeColor && styleMap.strokeColor !== "none" && styleMap.strokeColor !== "default"
            ? styleMap.strokeColor
            : undefined,
        pwStrokeWidth: styleMap.strokeWidth ? safeNum(styleMap.strokeWidth, 2) : undefined,
        pwFontSize: styleMap.fontSize ? safeNum(styleMap.fontSize, 11) : undefined,
        label: cleanLabel || undefined,
        pwPathStyle: /orthogonalEdgeStyle/i.test(styleStr)
          ? "orthogonal"
          : /curved=1/i.test(styleStr)
            ? "bezier"
            : "straight",
        pwLineStyle:
          styleMap.dashed === "1"
            ? styleMap.dashPattern?.startsWith("1 ")
              ? "dotted"
              : "dashed"
            : "solid",
        pwRounded: styleMap.rounded === "1",
        pwWaypoints: waypoints.length > 0 ? waypoints : undefined,
      });
    }
  }

  // Resolve parent-relative vertex coordinates and preserve pwParentId
  const vertexByOrig = new Map(rawVertices.map((v) => [v.origId, v]));
  // Resolve after parsing: mxCells can precede their parent or layer.
  const origin = (parentId: string) => {
    let x = 0, y = 0;
    const seen = new Set<string>();
    while (!seen.has(parentId)) {
      const parent = vertexByOrig.get(parentId);
      if (!parent) break;
      seen.add(parentId);
      x += parent.node.x;
      y += parent.node.y;
      parentId = parent.parentId;
    }
    return { x, y, layer: layerOrigIds.get(parentId) };
  };

  const nodes: JsonCanvasNode[] = rawVertices.map((v) => {
    const off = origin(v.parentId);
    const mappedParentId = origToNewId.get(v.parentId);
    return {
      ...v.node,
      pwLayerId: off.layer,
      x: Math.round(v.node.x + off.x),
      y: Math.round(v.node.y + off.y),
      ...(mappedParentId ? { pwParentId: mappedParentId } : {}),
    };
  });

  const remappedEdges: JsonCanvasEdge[] = edges
    .map((e) => {
      const off = origin(edgeParents.get(e.id)!);
      return {
        ...e,
        pwLayerId: off.layer,
        pwWaypoints: e.pwWaypoints?.map((p) => ({ x: p.x + off.x, y: p.y + off.y })),
        fromNode: origToNewId.get(e.fromNode) || "",
        toNode: origToNewId.get(e.toNode) || "",
      };
    })
    .filter((e) => e.fromNode && e.toNode);

  return {
    nodes,
    edges: remappedEdges,
    layers: drawioLayers.length > 0 ? drawioLayers : undefined,
  };
}

/**
 * Import uncompressed draw.io XML (.drawio) into JsonCanvasData.
 * Supports multi-page `<diagram>` documents, `<UserObject>`/`<object>` wrappers,
 * parent-relative coordinates + `pwParentId`, styles, edge colors/arrows, rotation,
 * flip, waypoints, and unique ID generation to prevent collisions.
 */
export function importDrawioXmlToCanvas(
  xml: string,
  idPrefix = `dio_${Date.now().toString(36)}`
): DrawioImportResult {
  const warnings: string[] = [];
  if (!xml.includes("<mxCell") && !xml.includes("<mxGraphModel")) {
    throw new Error(
      "Compressed draw.io XML detected. In draw.io, disable 'Compressed' in Extras -> Configuration before saving."
    );
  }

  const diagramRe = /<diagram\b([^>]*)>([\s\S]*?)<\/diagram>/gi;
  const diagramMatches = Array.from(xml.matchAll(diagramRe)).filter(
    (m) => m[2].includes("<mxCell") || m[2].includes("<mxGraphModel")
  );

  if (diagramMatches.length <= 1) {
    const body = diagramMatches[0]?.[2] ?? xml;
    const first = parseSingleDiagramXml(body, idPrefix);
    const metaAttrs = diagramMatches[0] ? parseXmlAttrs(diagramMatches[0][1]) : {};
    return {
      data: {
        nodes: first.nodes,
        edges: first.edges,
        ...(first.layers ? { pwLayers: first.layers } : {}),
        ...(metaAttrs.name
          ? { pwPageMeta: { id: "page_1", title: metaAttrs.name } }
          : {}),
      },
      warnings,
    };
  }

  const firstAttrs = parseXmlAttrs(diagramMatches[0][1]);
  const firstParsed = parseSingleDiagramXml(diagramMatches[0][2], `${idPrefix}_p1`);
  const secondaryPages = diagramMatches.slice(1).map((m, idx) => {
    const attrs = parseXmlAttrs(m[1]);
    const parsed = parseSingleDiagramXml(m[2], `${idPrefix}_p${idx + 2}`);
    return {
      id: `${idPrefix}_page_${idx + 2}`,
      title: attrs.name || `Page ${idx + 2}`,
      nodes: parsed.nodes,
      edges: parsed.edges,
      layers: parsed.layers,
    };
  });

  return {
    data: {
      nodes: firstParsed.nodes,
      edges: firstParsed.edges,
      pwLayers: firstParsed.layers,
      pwPageMeta: { id: "page_1", title: firstAttrs.name || "Page 1" },
      pwPages: secondaryPages,
      pwActivePageId: "page_1",
    },
    warnings,
  };
}
