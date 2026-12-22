import { resolveShapeDefinition } from "@/core/shapes";
import type { CanvasArrowHead, JsonCanvasData, JsonCanvasNode, NoteItem } from "@/contracts";
import { renderStencilToSvgXml } from "./shapes/stencil-renderer";
import { CANVAS_COLOR_PRESETS } from "./canvas-colors";
import { getEffectiveNodeHeight } from "./canvas-geometry";
import { buildStrokeSvgPath } from "./canvas-freehand";
import { buildShapeDetailPaths, buildShapeSvgPath, getShapeStrokeDash } from "./canvas-shapes";
import { getReadableTextColorForFill } from "./canvas-style-presets";
import { adaptColorForTheme } from "./engine/adaptive-color";
import { resolvePlaceholders } from "./engine/placeholders";
import {
  resolveColorHex, escXml, getExportLabel, resolveFontFamilySvg, wrapTextLines,
} from "./svg-format";

interface AppendSvgNodesArgs {
  visibleNodes: JsonCanvasNode[];
  textDefault: '#0f172a' | '#f1f5f9';
  isDark: boolean;
  registerMarker: (head: CanvasArrowHead, color: string) => string | undefined;
  nodeParts: string[];
  cardBg: '#1e293b' | '#ffffff';
  adaptive: boolean;
  cardStroke: '#334155' | '#cbd5e1';
  effectDefs: string[];
  data: JsonCanvasData;
  options: { isDark?: boolean; padding?: number; canvasTitle?: string; } | undefined;
  noteMap: Map<string, NoteItem>;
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
}
