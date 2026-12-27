import { resolveShapeDefinition } from "@/core/shapes";
import type { JsonCanvasData, JsonCanvasNode, NoteItem } from "@/contracts";
import { renderStencilToSvgXml } from "./shapes/stencil-renderer";
import { buildShapeDetailPaths, buildShapeSvgPath } from "./canvas-shapes";
import { resolvePlaceholders } from "./engine/placeholders";
import {
  escXml, getExportLabel, resolveFontFamilySvg, wrapTextLines,
} from "./svg-format";

interface NodeVisualStyle {
  fill: string;
  stroke: string;
  sw: number;
  dash: string | undefined;
  shape: NonNullable<JsonCanvasNode["pwShape"]>;
  textColor: string;
  fontSize: number;
  align: "left" | "center" | "right";
}

interface NodeEffectIds {
  effectiveFill: string;
  glassId: string | null;
  sketchId: string | null;
  shadowId: string | null;
}

function renderVectorOutlineShape(
  n: JsonCanvasNode,
  h: number,
  regDef: ReturnType<typeof resolveShapeDefinition>,
  visual: NodeVisualStyle,
  effects: NodeEffectIds,
  inner: string[]
) {
  const { shape, stroke, sw, dash } = visual;
  const { effectiveFill, glassId, sketchId, shadowId } = effects;
  const borderRadius = n.pwStyle?.borderRadius ?? 12;
  const shapeParams = n.pwShapeParams as Record<string, number | undefined> | undefined;

  const d = regDef?.buildOutlinePath
    ? regDef.buildOutlinePath(n.width, h, borderRadius, shapeParams)
    : buildShapeSvgPath(shape, n.width, h, borderRadius, n.pwShapeParams);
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
    const innerRadius = Math.max(0, borderRadius - 4);
    const innerD = regDef?.buildOutlinePath
      ? regDef.buildOutlinePath(n.width - 10, h - 10, innerRadius, shapeParams)
      : buildShapeSvgPath(shape, n.width - 10, h - 10, innerRadius, n.pwShapeParams);
    inner.push(
      `<path d="${innerD}" transform="translate(5, 5)" fill="none" stroke="${escXml(stroke)}" stroke-width="${Math.max(1, sw * 0.75)}" ${dash ? `stroke-dasharray="${dash}"` : ""} stroke-linejoin="round" />`
    );
  }
  if (glassId) {
    inner.push(`<path d="${d}" fill="url(#${glassId})" stroke="none" />`);
  }

  const details = regDef?.buildDetailPaths
    ? regDef.buildDetailPaths(n.width, h, shapeParams)
    : buildShapeDetailPaths(shape, n.width, h, n.pwShapeParams);
  for (const det of details) {
    inner.push(
      `<path d="${det.d}" fill="${escXml(det.fill || "none")}" stroke="${escXml(stroke)}" stroke-width="${Math.max(0.8, sw * (det.strokeWidthFactor ?? 1))}" ${det.dash ? `stroke-dasharray="${det.dash}"` : ""} />`
    );
  }
  inner.push(`</g>`);
}

export function renderNodeShapeXml(
  n: JsonCanvasNode,
  h: number,
  cardBg: string,
  visual: NodeVisualStyle,
  effects: NodeEffectIds,
  inner: string[]
) {
  const { shape, stroke, sw, dash, textColor } = visual;
  const { effectiveFill } = effects;

  if (n.pwAssetUrl) {
    inner.push(
      `<rect x="0" y="0" width="${n.width}" height="${h}" rx="12" fill="${escXml(cardBg)}" stroke="${escXml(stroke)}" stroke-width="${sw}" />` +
        `<image href="${escXml(n.pwAssetUrl)}" x="4" y="4" width="${Math.max(10, n.width - 8)}" height="${Math.max(10, h - 8)}" preserveAspectRatio="xMidYMid meet" />`
    );
    return;
  }

  const stencilColors = {
    fill: effectiveFill,
    stroke,
    bg: cardBg,
    text: textColor,
    strokeWidth: sw,
    strokeDash: dash,
  };
  const idPrefix = `ex_${n.id.replace(/[^a-z0-9]/gi, "")}`;

  if (n.pwCustomStencil) {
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
        idPrefix,
        colors: stencilColors,
      })
    );
    return;
  }

  if (shape === "plain_text") return;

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
        idPrefix,
        colors: stencilColors,
      })
    );
    return;
  }

  renderVectorOutlineShape(n, h, regDef, visual, effects, inner);
}

function renderTableDataXml(
  n: JsonCanvasNode,
  h: number,
  visual: NodeVisualStyle,
  fontFamily: string,
  isDark: boolean,
  placeholderCtx: { pageTitle: string; canvasTitle: string },
  inner: string[]
) {
  const tbl = n.pwTableData!;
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
  const cellFont = Math.max(9.5, visual.fontSize - 1.5);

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
        `<rect x="${cx}" y="${ry}" width="${cw}" height="${rowH}" fill="${bgFill}" stroke="${escXml(visual.stroke)}" stroke-width="0.9" />` +
          `<text x="${cx + 6}" y="${ry + rowH / 2}" dominant-baseline="central" font-size="${cellFont}" font-weight="${isHeader ? "700" : "400"}" fill="${escXml(visual.textColor)}" font-family="${fontFamily}">${escXml(cellText.slice(0, 64))}</text>`
      );
      cx += cw;
    }
  });
}

function renderTableRowsXml(
  n: JsonCanvasNode,
  h: number,
  rawText: string,
  visual: NodeVisualStyle,
  fontFamily: string,
  placeholderCtx: { pageTitle: string; canvasTitle: string },
  inner: string[]
) {
  inner.push(
    `<text x="${n.width / 2}" y="22" text-anchor="middle" font-size="${visual.fontSize}" font-weight="700" fill="${escXml(visual.textColor)}" font-family="${fontFamily}">${escXml(rawText.split("\n")[0] || "")}</text>` +
      `<line x1="2" y1="32" x2="${n.width - 2}" y2="32" stroke="${escXml(visual.stroke)}" stroke-width="1" />`
  );
  n.pwTableRows!.forEach((row, idx) => {
    const ry = 48 + idx * 18;
    if (ry < h - 6) {
      if (row.trim() === "---") {
        inner.push(
          `<line x1="2" y1="${ry - 6}" x2="${n.width - 2}" y2="${ry - 6}" stroke="${escXml(visual.stroke)}" stroke-width="0.8" />`
        );
      } else {
        inner.push(
          `<text x="10" y="${ry}" font-size="${Math.max(10, visual.fontSize - 2)}" fill="${escXml(visual.textColor)}" font-family="ui-monospace, monospace">${escXml(resolvePlaceholders(row, n, placeholderCtx))}</text>`
        );
      }
    }
  });
}

function renderOutsideLabelXml(
  n: JsonCanvasNode,
  h: number,
  rawText: string,
  visual: NodeVisualStyle,
  fontFamily: string,
  fontStyleAttr: string,
  textDecAttr: string,
  inner: string[]
) {
  const pos = n.pwStyle!.labelPosition!;
  const lx = pos === "left" ? -10 : pos === "right" ? n.width + 10 : n.width / 2;
  const ly = pos === "top" ? -10 : pos === "bottom" ? h + visual.fontSize + 6 : h / 2;
  const la = pos === "left" ? "end" : pos === "right" ? "start" : "middle";
  const firstLine = rawText.replace(/\n+/g, " ").trim();
  const weight = n.pwStyle?.fontWeight === "bold" ? "700" : "600";
  inner.push(
    `<text x="${lx}" y="${ly}" text-anchor="${la}" dominant-baseline="central" font-size="${visual.fontSize}" font-weight="${weight}"${fontStyleAttr}${textDecAttr} fill="${escXml(visual.textColor)}" font-family="${fontFamily}">${escXml(firstLine)}</text>`
  );
}

function renderWrappedTextXml(
  n: JsonCanvasNode,
  h: number,
  rawText: string,
  visual: NodeVisualStyle,
  fontFamily: string,
  fontStyleAttr: string,
  textDecAttr: string,
  inner: string[]
) {
  const maxChars = Math.max(12, Math.floor((n.width - 24) / (visual.fontSize * 0.56)));
  const lines = wrapTextLines(
    rawText,
    maxChars,
    Math.max(2, Math.floor((h - 16) / (visual.fontSize * 1.4)))
  );
  const tx = visual.align === "center" ? n.width / 2 : visual.align === "right" ? n.width - 14 : 14;
  const anchor = visual.align === "center" ? "middle" : visual.align === "right" ? "end" : "start";
  const lineH = visual.fontSize * (n.pwStyle?.lineHeight ?? 1.38);
  const hasShape = Boolean(n.pwShape || n.pwCustomStencil);
  let startY = 26;
  if (hasShape && n.pwStyle?.verticalAlign !== "top") {
    startY =
      n.pwStyle?.verticalAlign === "bottom"
        ? Math.max(22, h - lines.length * lineH)
        : Math.max(22, (h - lines.length * lineH) / 2 + visual.fontSize);
  }
  const weight = n.pwStyle?.fontWeight === "bold" ? "700" : "400";
  lines.forEach((line, idx) => {
    inner.push(
      `<text x="${tx}" y="${startY + idx * lineH}" text-anchor="${anchor}" font-size="${visual.fontSize}" font-weight="${weight}"${fontStyleAttr}${textDecAttr} fill="${escXml(visual.textColor)}" font-family="${fontFamily}">${escXml(line)}</text>`
    );
  });
}

function renderIconBadgeXml(n: JsonCanvasNode, inner: string[]) {
  const badge = n.pwStyle?.iconBadge;
  if (!badge) return;
  const ip = n.pwStyle?.iconPosition ?? "top-left";
  const ix = ip === "top-right" ? n.width - 8 : ip === "above" ? n.width / 2 : 12;
  const iy = ip === "above" ? -10 : 12;
  inner.push(
    `<text x="${ix}" y="${iy}" text-anchor="middle" dominant-baseline="central" font-size="14">${escXml(badge)}</text>`
  );
}

export function renderNodeTextAndBadgeXml(
  n: JsonCanvasNode,
  h: number,
  visual: NodeVisualStyle,
  isDark: boolean,
  data: JsonCanvasData,
  options: { isDark?: boolean; padding?: number; canvasTitle?: string } | undefined,
  noteMap: Map<string, NoteItem>,
  inner: string[]
) {
  if (n.pwAssetUrl) return;

  const placeholderCtx = {
    pageTitle: data.pwPageMeta?.title || "Page 1",
    canvasTitle: options?.canvasTitle || "Canvas",
  };
  const rawText = resolvePlaceholders(getExportLabel(n, noteMap), n, placeholderCtx);
  const fontFamily = resolveFontFamilySvg(n.pwStyle?.fontFamily);
  const fontStyleAttr = n.pwStyle?.fontStyle === "italic" ? ` font-style="italic"` : "";
  const textDecAttr =
    n.pwStyle?.textDecoration && n.pwStyle.textDecoration !== "none"
      ? ` text-decoration="${n.pwStyle.textDecoration}"`
      : "";

  if (n.pwTableData && n.pwTableData.rows.length > 0) {
    renderTableDataXml(n, h, visual, fontFamily, isDark, placeholderCtx, inner);
  } else if (n.pwTableRows && n.pwTableRows.length > 0) {
    renderTableRowsXml(n, h, rawText, visual, fontFamily, placeholderCtx, inner);
  } else if (
    (n.pwShape || n.pwCustomStencil) &&
    n.pwStyle?.labelPosition &&
    n.pwStyle.labelPosition !== "inside"
  ) {
    renderOutsideLabelXml(n, h, rawText, visual, fontFamily, fontStyleAttr, textDecAttr, inner);
  } else {
    renderWrappedTextXml(n, h, rawText, visual, fontFamily, fontStyleAttr, textDecAttr, inner);
  }

  renderIconBadgeXml(n, inner);
}
