import type { JsonCanvasData } from "@/contracts";
import { resolveCanvasColor } from "./canvas-colors";
import { DEFAULT_LAYER_ID, getCanvasLayers } from "./canvas-layers";
import { renderStencilToSvgXml } from "./shapes/stencil-renderer";
import { arrowToDrawio, encodeSvgBase64, escXml, shapeToDrawioStyle } from "./drawio-style";

function buildDiagramXmlPage(
  pageId: string,
  pageTitle: string,
  data: Pick<JsonCanvasData, "nodes" | "edges" | "pwLayers">
): string {
  const layers = getCanvasLayers(data);
  const layerIds = new Map(layers.map((layer, i) => [layer.id, String(i + 1)]));
  const layerCell = (id?: string) => layerIds.get(id || DEFAULT_LAYER_ID) ?? "1";
  const cells = [
    '<mxCell id="0" />',
    ...layers.map((layer) =>
      `<mxCell id="${layerCell(layer.id)}" parent="0" value="${escXml(layer.name)}" visible="${layer.visible ? 1 : 0}" style="locked=${layer.locked ? 1 : 0};opacity=${(layer.opacity ?? 1) * 100};" />`
    ),
  ];

  const idMap = new Map<string, string>();
  const absByNodeId = new Map<string, { x: number; y: number }>();
  let seq = layers.length + 1;

  // Assign cell IDs first so parent container references always resolve cleanly
  const exportableNodes = data.nodes;
  for (const n of exportableNodes) {
    idMap.set(n.id, String(seq++));
    absByNodeId.set(n.id, { x: n.x, y: n.y });
  }

  for (const n of exportableNodes) {
    const cid = idMap.get(n.id)!;
    const visibility = n.pwHidden ? ' visible="0"' : "";
    if ((n.pwKind === "line" || n.pwKind === "freehand") && n.pwPathPoints && n.pwPathPoints.length > 1) {
      const points = n.pwPathPoints.map((pt, i, all) => {
        const as = i === 0 ? ' as="sourcePoint"' : i === all.length - 1 ? ' as="targetPoint"' : "";
        return `<mxPoint x="${n.x + pt.x}" y="${n.y + pt.y}"${as} />`;
      });
      const style = [
        "edgeStyle=none", "pwKind=" + n.pwKind, "strokeWidth=" + (n.pwStyle?.strokeWidth ?? 2.5),
        "strokeColor=" + (n.pwStyle?.stroke || "#334155"),
        "startArrow=" + arrowToDrawio(n.pwStartArrow ?? "none"),
        "endArrow=" + arrowToDrawio(n.pwEndArrow ?? (n.pwKind === "line" ? "arrow" : "none")),
        "locked=" + Number(Boolean(n.pwLocked)),
      ].join(";");
      cells.push(`<mxCell id="${cid}" parent="${layerCell(n.pwLayerId)}" edge="1"${visibility} style="${escXml(style)}">` +
        `<mxGeometry relative="1" as="geometry">${points[0]}${points.at(-1)}<Array as="points">${points.slice(1, -1).join("")}</Array></mxGeometry></mxCell>`);
      continue;
    }
    const label = n.label || n.text || n.file || n.url || "";
    const resolved = resolveCanvasColor(n.color);
    const styleParts: string[] = [];
    if (n.pwCustomStencil) {
      const fillCol =
        n.pwStyle?.fill && !n.pwStyle.fill.startsWith("var(") ? n.pwStyle.fill : "#ffffff";
      const strokeCol =
        n.pwStyle?.stroke && !n.pwStyle.stroke.startsWith("var(") ? n.pwStyle.stroke : "#334155";
      const innerSvg = renderStencilToSvgXml({
        width: Math.round(n.width),
        height: Math.round(n.height),
        viewBox: n.pwCustomStencil.viewBox,
        primitives: n.pwCustomStencil.primitives,
        svgBody: n.pwCustomStencil.svgBody,
        colorMode: n.pwCustomStencil.colorMode,
        svgPath: n.pwCustomStencil.svgPath,
        keepAspect: n.pwCustomStencil.keepAspect,
        idPrefix: `dio_${cid}`,
        colors: { fill: fillCol, stroke: strokeCol, strokeWidth: n.pwStyle?.strokeWidth ?? 1.8 },
      });
      const b64 = encodeSvgBase64(
        innerSvg.replace(/^<svg\b/, '<svg xmlns="http://www.w3.org/2000/svg"')
      );
      if (b64) {
        styleParts.push(
          `shape=image;image=data:image/svg+xml;base64,${b64};imageAspect=${n.pwCustomStencil.keepAspect === false ? 0 : 1};verticalLabelPosition=bottom;verticalAlign=top;html=1;`
        );
      } else {
        styleParts.push("rounded=1;whiteSpace=wrap;html=1;");
      }
    } else {
      styleParts.push(
        n.type === "group"
          ? "swimlane;container=1;rounded=1;whiteSpace=wrap;html=1;"
          : shapeToDrawioStyle(n.pwShape)
      );
    }
    if (n.pwLocked) styleParts.push("locked=1;");
    const fill = n.pwStyle?.fill || (n.color ? resolved?.bg : undefined);
    const stroke = n.pwStyle?.stroke || (n.color ? resolved?.border : undefined);
    if (fill && !fill.startsWith("var(")) styleParts.push(`fillColor=${fill};`);
    if (stroke && !stroke.startsWith("var(")) styleParts.push(`strokeColor=${stroke};`);
    if (n.pwStyle?.textColor && !n.pwStyle.textColor.startsWith("var(")) {
      styleParts.push(`fontColor=${n.pwStyle.textColor};`);
    }
    if (n.pwStyle?.strokeWidth) styleParts.push(`strokeWidth=${n.pwStyle.strokeWidth};`);
    if (n.pwStyle?.strokeDash === "dashed") styleParts.push("dashed=1;");
    if (n.pwStyle?.strokeDash === "dotted") styleParts.push("dashed=1;dashPattern=1 4;");
    if (n.pwStyle?.fontSize) styleParts.push(`fontSize=${n.pwStyle.fontSize};`);
    if (n.pwStyle?.opacity !== undefined) {
      styleParts.push(`opacity=${Math.round(n.pwStyle.opacity * 100)};`);
    }
    if (n.pwStyle?.shadow) styleParts.push("shadow=1;");
    if (n.pwStyle?.doubleBorder) styleParts.push("double=1;");
    if (n.pwShapeParams?.cornerRadius !== undefined) {
      styleParts.push(`arcSize=${Math.round(Math.min(50, (n.pwShapeParams.cornerRadius / Math.max(20, Math.min(n.width, n.height))) * 100))};`);
    }
    if (n.pwRotation) styleParts.push(`rotation=${Math.round(n.pwRotation)};`);
    if (n.pwFlipX) styleParts.push("flipH=1;");
    if (n.pwFlipY) styleParts.push("flipV=1;");

    const fullLabel =
      n.pwTableRows && n.pwTableRows.length > 0
        ? `${label}\n${n.pwTableRows.join("\n")}`
        : label;

    const hasValidParent = Boolean(n.pwParentId && idMap.has(n.pwParentId) && n.pwParentId !== n.id);
    const parentCid = hasValidParent ? idMap.get(n.pwParentId!)! : layerCell(n.pwLayerId);
    const parentOrigin = hasValidParent ? absByNodeId.get(n.pwParentId!)! : { x: 0, y: 0 };

    const customDataEntries = n.pwData
      ? Object.entries(n.pwData).filter(([k]) => /^[a-zA-Z_][a-zA-Z0-9_-]*$/.test(k) && k !== "id" && k !== "label")
      : [];
    const geoXml = `<mxGeometry x="${Math.round(n.x - parentOrigin.x)}" y="${Math.round(n.y - parentOrigin.y)}" width="${Math.round(n.width)}" height="${Math.round(n.height)}" as="geometry" />`;

    if (customDataEntries.length > 0) {
      const extraAttrs = customDataEntries
        .map(([k, v]) => ` ${k}="${escXml(String(v))}"`)
        .join("");
      cells.push(
        `  <object id="${cid}" label="${escXml(fullLabel)}"${extraAttrs}>` +
          `<mxCell style="${escXml(styleParts.join(""))}" vertex="1"${visibility} parent="${parentCid}">${geoXml}</mxCell>` +
          `</object>`
      );
    } else {
      cells.push(
        `  <mxCell id="${cid}" value="${escXml(fullLabel)}" style="${escXml(styleParts.join(""))}" vertex="1"${visibility} parent="${parentCid}">${geoXml}</mxCell>`
      );
    }
  }

  for (const e of data.edges) {
    const src = idMap.get(e.fromNode);
    const tgt = idMap.get(e.toNode);
    if (!src || !tgt) continue;
    const cid = String(seq++);
    const parts = ["html=1;"];
    if (e.pwPathStyle === "orthogonal") {
      parts.push("edgeStyle=orthogonalEdgeStyle;");
      if (e.pwRounded !== false) parts.push("rounded=1;");
    } else if (e.pwPathStyle === "bezier") {
      parts.push("curved=1;");
    }
    if (e.pwLineStyle === "dashed") parts.push("dashed=1;");
    if (e.pwLineStyle === "dotted") parts.push("dashed=1;dashPattern=1 4;");
    if (e.pwStrokeWidth) parts.push(`strokeWidth=${e.pwStrokeWidth};`);
    if (e.pwFontSize) parts.push(`fontSize=${e.pwFontSize};`);
    const resolved = resolveCanvasColor(e.color);
    const edgeStroke = e.color?.startsWith("#") ? e.color : resolved?.border;
    if (edgeStroke && !edgeStroke.startsWith("var(")) {
      parts.push(`strokeColor=${edgeStroke};`);
    }
    if (e.pwFromArrow && e.pwFromArrow !== "none") {
      parts.push(`startArrow=${arrowToDrawio(e.pwFromArrow)};`);
    } else if (!e.pwFromArrow && e.fromEnd === "arrow") {
      parts.push("startArrow=classic;");
    }
    if (e.pwToArrow) {
      parts.push(`endArrow=${arrowToDrawio(e.pwToArrow)};`);
    } else if (e.toEnd === "none") {
      parts.push("endArrow=none;");
    }

    if (e.pwFromPort) {
      const fx = e.pwFromPort.side === "left" ? 0 : e.pwFromPort.side === "right" ? 1 : e.pwFromPort.offset ?? 0.5;
      const fy = e.pwFromPort.side === "top" ? 0 : e.pwFromPort.side === "bottom" ? 1 : e.pwFromPort.offset ?? 0.5;
      parts.push(`exitX=${fx.toFixed(2)};exitY=${fy.toFixed(2)};exitDx=0;exitDy=0;`);
    }
    if (e.pwToPort) {
      const tx = e.pwToPort.side === "left" ? 0 : e.pwToPort.side === "right" ? 1 : e.pwToPort.offset ?? 0.5;
      const ty = e.pwToPort.side === "top" ? 0 : e.pwToPort.side === "bottom" ? 1 : e.pwToPort.offset ?? 0.5;
      parts.push(`entryX=${tx.toFixed(2)};entryY=${ty.toFixed(2)};entryDx=0;entryDy=0;`);
    }

    const waypointsXml =
      e.pwWaypoints && e.pwWaypoints.length > 0
        ? `<Array as="points">${e.pwWaypoints.map((w) => `<mxPoint x="${Math.round(w.x)}" y="${Math.round(w.y)}" />`).join("")}</Array>`
        : "";

    cells.push(
      `  <mxCell id="${cid}" value="${escXml(e.label || "")}" style="${escXml(parts.join(""))}" edge="1" parent="${layerCell(e.pwLayerId)}" source="${src}" target="${tgt}">` +
        `<mxGeometry relative="1" as="geometry">${waypointsXml}</mxGeometry>` +
        `</mxCell>`
    );
  }

  return [
    `  <diagram id="${escXml(pageId)}" name="${escXml(pageTitle)}">`,
    `    <mxGraphModel dx="1200" dy="800" grid="1" gridSize="20" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="827">`,
    `      <root>`,
    ...cells.map((c) => `        ${c}`),
    `      </root>`,
    `    </mxGraphModel>`,
    `  </diagram>`,
  ].join("\n");
}

/**
 * Export Canvas (including all pages) to uncompressed draw.io / diagrams.net XML (.drawio).
 */
export function exportCanvasToDrawioXml(
  data: JsonCanvasData,
  diagramName = "PageWise Diagram"
): string {
  const diagrams: string[] = [
    buildDiagramXmlPage(
      data.pwPageMeta?.id || "page-1",
      data.pwPageMeta?.title || diagramName,
      data
    ),
  ];
  for (const p of data.pwPages || []) {
    diagrams.push(
      buildDiagramXmlPage(p.id, p.title, {
        nodes: p.nodes,
        edges: p.edges,
        pwLayers: p.layers,
      })
    );
  }
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<mxfile host="PageWise" modified="${new Date().toISOString()}" type="device">`,
    ...diagrams,
    `</mxfile>`,
  ].join("\n");
}
