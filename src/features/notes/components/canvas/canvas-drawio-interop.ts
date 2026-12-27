import type {
  CanvasLayer, JsonCanvasData, JsonCanvasEdge, JsonCanvasNode,
} from "@/contracts";
import { parseStyleMap, parseXmlAttrs } from "./drawio-style";
import {
  parseDrawioEdgeCell,
  parseDrawioLayerCell,
  parseDrawioVertexCell,
  resolveDrawioCoordinates,
  unwrapDrawioUserObjects,
} from "./canvas-drawio-interopHelpers";

export { exportCanvasToDrawioXml } from "./drawio-export";

export interface DrawioImportResult {
  data: JsonCanvasData;
  warnings: string[];
}

function parseSingleDiagramXml(
  diagramXml: string,
  idPrefix: string
): { nodes: JsonCanvasNode[]; edges: JsonCanvasEdge[]; layers?: CanvasLayer[] } {
  const { normalizedXml, objectDataByOrigId } = unwrapDrawioUserObjects(diagramXml);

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

    if (attrs.parent === "0" && attrs.vertex !== "1" && attrs.edge !== "1") {
      const parsedLayer = parseDrawioLayerCell(attrs, origId, drawioLayers.length);
      layerOrigIds.set(origId, parsedLayer.layerId);
      drawioLayers.push(parsedLayer.layer);
      continue;
    }

    const styleStr = attrs.style || "";
    const styleMap = parseStyleMap(styleStr);

    if (attrs.vertex === "1") {
      const parsed = parseDrawioVertexCell(
        attrs, body, styleStr, styleMap, origId, idPrefix, objectDataByOrigId
      );
      origToNewId.set(origId, parsed.newId);
      rawVertices.push(parsed.entry);
    } else if (attrs.edge === "1") {
      const parsed = parseDrawioEdgeCell(attrs, body, styleStr, styleMap, origId, idPrefix);
      if (parsed?.kind === "vertex") {
        origToNewId.set(origId, parsed.newId);
        rawVertices.push(parsed.entry);
      } else if (parsed?.kind === "edge") {
        edgeParents.set(parsed.edge.id, parsed.parentId);
        edges.push(parsed.edge);
      }
    }
  }

  const resolved = resolveDrawioCoordinates(
    rawVertices, edges, layerOrigIds, edgeParents, origToNewId
  );

  return {
    nodes: resolved.nodes,
    edges: resolved.edges,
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
