import type { ShapePrimitive } from "@/core/shapes";
import {
  compileMxLibraryXmlToPack,
  exportShapePackToMxLibraryXml,
  preInflateMxLibraryAsync,
  sanitizeAndOptimizeSvg,
} from "@/lib/shape-library";
import { compileDrawioStencilsXml } from "./drawio-stencil-compiler";
import { parseViewBox } from "./stencil-renderer";
import {
  MAX_PACK_SHAPES,
  SHAPE_PACK_FORMAT,
  SHAPE_PACK_VERSION,
  sanitizeShapeId,
  shapePackFileSchema,
  type ShapePackFile,
} from "./stencil-schema";

export interface ShapeImportResult {
  pack: ShapePackFile;
  warnings: string[];
  format: "pagewise-pack" | "svg" | "drawio-mxlibrary" | "drawio-stencils";
}

function getStyleProp(attrs: string, prop: string): string | undefined {
  const styleVal = getAttr(attrs, "style");
  if (!styleVal) return undefined;
  const re = new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, "i");
  return re.exec(styleVal)?.[1]?.trim();
}

function getAttr(attrs: string, name: string): string | undefined {
  const re = new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, "i");
  return re.exec(attrs)?.[1];
}

function toNum(v: string | undefined, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function scaleX(x: number, vb: { minX: number; width: number }): number {
  return Number((((x - vb.minX) / vb.width) * 100).toFixed(2));
}

function scaleY(y: number, vb: { minY: number; height: number }): number {
  return Number((((y - vb.minY) / vb.height) * 100).toFixed(2));
}

function scalePoints(
  pts: string,
  vb: { minX: number; minY: number; width: number; height: number }
): string {
  const nums = pts
    .trim()
    .split(/[\s,]+/)
    .map((n) => Number(n))
    .filter((n) => Number.isFinite(n));
  const out: string[] = [];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    out.push(`${scaleX(nums[i], vb)},${scaleY(nums[i + 1], vb)}`);
  }
  return out.join(" ");
}

interface SvgNormCtx {
  shouldNormalize: boolean;
  norm: { minX: number; minY: number; width: number; height: number };
}

interface SvgStyleBase {
  fill?: string;
  stroke?: string;
}

type SvgTagParser = (
  attrs: string,
  styleBase: SvgStyleBase,
  ctx: SvgNormCtx
) => ShapePrimitive | null;

function normX(v: number, ctx: SvgNormCtx): number {
  return ctx.shouldNormalize ? scaleX(v, ctx.norm) : v;
}

function normY(v: number, ctx: SvgNormCtx): number {
  return ctx.shouldNormalize ? scaleY(v, ctx.norm) : v;
}

function normW(v: number, ctx: SvgNormCtx): number {
  return ctx.shouldNormalize ? Number(((v / ctx.norm.width) * 100).toFixed(2)) : v;
}

function normH(v: number, ctx: SvgNormCtx): number {
  return ctx.shouldNormalize ? Number(((v / ctx.norm.height) * 100).toFixed(2)) : v;
}

const SVG_TAG_PARSERS: Record<string, SvgTagParser> = {
  path: (attrs, styleBase) => {
    const d = getAttr(attrs, "d")?.trim();
    return d ? { type: "path", d, ...styleBase } : null;
  },
  rect: (attrs, styleBase, ctx) => {
    const x = toNum(getAttr(attrs, "x"), 0);
    const y = toNum(getAttr(attrs, "y"), 0);
    const width = toNum(getAttr(attrs, "width"), 0);
    const height = toNum(getAttr(attrs, "height"), 0);
    if (width <= 0 || height <= 0) return null;
    const rx = getAttr(attrs, "rx");
    const ry = getAttr(attrs, "ry");
    return {
      type: "rect",
      x: normX(x, ctx),
      y: normY(y, ctx),
      width: normW(width, ctx),
      height: normH(height, ctx),
      ...(rx !== undefined ? { rx: normW(toNum(rx), ctx) } : {}),
      ...(ry !== undefined ? { ry: normH(toNum(ry), ctx) } : {}),
      ...styleBase,
    };
  },
  circle: (attrs, styleBase, ctx) => {
    const r = toNum(getAttr(attrs, "r"), 0);
    if (r <= 0) return null;
    return {
      type: "ellipse",
      cx: normX(toNum(getAttr(attrs, "cx"), 0), ctx),
      cy: normY(toNum(getAttr(attrs, "cy"), 0), ctx),
      rx: normW(r, ctx),
      ry: normH(r, ctx),
      ...styleBase,
    };
  },
  ellipse: (attrs, styleBase, ctx) => {
    const rx = toNum(getAttr(attrs, "rx"), 0);
    const ry = toNum(getAttr(attrs, "ry"), 0);
    if (rx <= 0 || ry <= 0) return null;
    return {
      type: "ellipse",
      cx: normX(toNum(getAttr(attrs, "cx"), 0), ctx),
      cy: normY(toNum(getAttr(attrs, "cy"), 0), ctx),
      rx: normW(rx, ctx),
      ry: normH(ry, ctx),
      ...styleBase,
    };
  },
  polygon: (attrs, styleBase, ctx) => {
    const pts = getAttr(attrs, "points")?.trim();
    if (!pts) return null;
    return {
      type: "polygon",
      points: ctx.shouldNormalize ? scalePoints(pts, ctx.norm) : pts,
      ...styleBase,
    };
  },
  polyline: (attrs, _styleBase, ctx) => {
    const pts = getAttr(attrs, "points")?.trim();
    if (!pts) return null;
    return {
      type: "polyline",
      points: ctx.shouldNormalize ? scalePoints(pts, ctx.norm) : pts,
      fill: "none",
      stroke: "$stroke",
    };
  },
  line: (attrs, _styleBase, ctx) => ({
    type: "line",
    x1: normX(toNum(getAttr(attrs, "x1")), ctx),
    y1: normY(toNum(getAttr(attrs, "y1")), ctx),
    x2: normX(toNum(getAttr(attrs, "x2")), ctx),
    y2: normY(toNum(getAttr(attrs, "y2")), ctx),
    fill: "none",
    stroke: "$stroke",
  }),
};

function parseSvgStyleBase(attrs: string): SvgStyleBase {
  const fillRaw = (getAttr(attrs, "fill") ?? getStyleProp(attrs, "fill"))?.trim();
  const strokeRaw = (getAttr(attrs, "stroke") ?? getStyleProp(attrs, "stroke"))?.trim();
  const fill = fillRaw === "none" ? "none" : fillRaw ? "$fill" : undefined;
  const stroke = strokeRaw === "none" ? "none" : "$stroke";
  return {
    ...(fill ? { fill } : {}),
    ...(stroke ? { stroke } : {}),
  };
}

/**
 * Parse inline SVG element tags (`path`, `rect`, `circle`, `ellipse`, `polygon`, `polyline`, `line`)
 * into safe declarative `ShapePrimitive[]`. When the source viewBox is non-100x100, geometric primitives
 * preserve the source viewBox (unless normalized) so paths stay mathematically exact.
 */
export function parseSvgToPrimitives(svgText: string): {
  viewBox: string;
  primitives: ShapePrimitive[];
} {
  const vbMatch = /viewBox\s*=\s*["']([^"']+)["']/i.exec(svgText);
  const wAttr = /<svg[^>]*\bwidth\s*=\s*["']([0-9.]+)/i.exec(svgText)?.[1];
  const hAttr = /<svg[^>]*\bheight\s*=\s*["']([0-9.]+)/i.exec(svgText)?.[1];
  const rawViewBox =
    vbMatch?.[1]?.trim() ||
    `0 0 ${toNum(wAttr, 100) || 100} ${toNum(hAttr, 100) || 100}`;
  const vb = parseViewBox(rawViewBox);
  const hasPath = /<path\b/i.test(svgText);
  const shouldNormalize =
    !hasPath && (vb.minX !== 0 || vb.minY !== 0 || vb.width !== 100 || vb.height !== 100);
  const ctx: SvgNormCtx = {
    shouldNormalize,
    norm: shouldNormalize ? vb : { minX: 0, minY: 0, width: 100, height: 100 },
  };

  const primitives: ShapePrimitive[] = [];
  const tagRe = /<(path|rect|circle|ellipse|polygon|polyline|line)\b([^>]*?)\/?>/gi;

  for (const m of svgText.matchAll(tagRe)) {
    const parser = SVG_TAG_PARSERS[m[1].toLowerCase()];
    if (!parser) continue;
    const attrs = m[2] || "";
    const prim = parser(attrs, parseSvgStyleBase(attrs), ctx);
    if (prim) primitives.push(prim);
  }

  return {
    viewBox: shouldNormalize ? "0 0 100 100" : rawViewBox,
    primitives,
  };
}

function makeFallbackName(fileName?: string): string {
  if (!fileName) return "Custom Shape";
  return fileName.replace(/\.(svg|xml|json)$/i, "").trim() || "Custom Shape";
}

/**
 * Parse any supported shape library file into a validated `ShapePackFile`:
 * 1. Native PageWise Shape Pack JSON (`format: "pagewise-shape-pack"`)
 * 2. Raw SVG file (`path`, `rect`, `circle`, `ellipse`, `polygon`, `polyline`, `line`)
 * 3. draw.io `<mxlibrary>[...]</mxlibrary>` or bare JSON array
 */
export function parseShapePackImport(
  rawText: string,
  fileName?: string
): { result: ShapeImportResult | null; error?: string } {
  const trimmed = rawText.trim();
  if (!trimmed) return { result: null, error: "File is empty." };

  const packIdBase = sanitizeShapeId(
    fileName?.replace(/\.(svg|xml|json)$/i, "") || `pack-${Date.now().toString(36)}`
  );

  // 1a. Official jgraph/drawio XML Stencils (<shapes><shape>...</shape></shapes> or <shape>...</shape>)
  if (
    !trimmed.includes("<mxlibrary") &&
    !trimmed.includes("<mxfile") &&
    (/<shapes\b/i.test(trimmed) || /<shape\b[^>]*>/i.test(trimmed))
  ) {
    const label = makeFallbackName(fileName);
    const compiled = compileDrawioStencilsXml(trimmed, {
      packId: `drawio-${packIdBase}`,
      packName: label,
      labelVi: label,
      labelEn: label,
    });
    if (!compiled.pack) {
      return { result: null, error: compiled.error || "Invalid draw.io stencil XML." };
    }
    return {
      result: {
        pack: compiled.pack,
        warnings: compiled.warnings,
        format: "drawio-stencils",
      },
    };
  }

  // 1b. Raw SVG — use dual-mode v2 sanitizer to preserve brand colors/gradients/transforms
  if (trimmed.startsWith("<svg") || (trimmed.includes("<svg ") && !trimmed.includes("<mxlibrary"))) {
    const sanitized = sanitizeAndOptimizeSvg(trimmed);
    const parsed = parseSvgToPrimitives(trimmed);
    if (!sanitized && parsed.primitives.length === 0) {
      return { result: null, error: "No supported vector primitives found in SVG." };
    }
    const label = makeFallbackName(fileName);
    const shapeId = `${packIdBase}:${sanitizeShapeId(label, "shape")}`;
    const candidate = {
      format: SHAPE_PACK_FORMAT,
      version: SHAPE_PACK_VERSION,
      id: `svg-${packIdBase}`,
      name: label,
      group: "custom",
      category: {
        id: `custom-${packIdBase}`,
        labelVi: label,
        labelEn: label,
        order: 300,
      },
      shapes: [
        {
          id: shapeId,
          labelVi: label,
          labelEn: label,
          defaultW: sanitized?.width ?? 120,
          defaultH: sanitized?.height ?? 120,
          keepAspect: true,
          viewBox: sanitized?.viewBox ?? parsed.viewBox,
          ...(sanitized
            ? { svgBody: sanitized.svgBody, colorMode: sanitized.colorMode }
            : { primitives: parsed.primitives }),
        },
      ],
    };
    const valid = shapePackFileSchema.safeParse(candidate);
    if (!valid.success) {
      return { result: null, error: valid.error.issues[0]?.message || "Invalid SVG primitives." };
    }
    return { result: { pack: valid.data, warnings: [], format: "svg" } };
  }

  // 2. Native PageWise Pack JSON OR draw.io <mxlibrary ...>
  const libMatch = /<mxlibrary\b[^>]*>([\s\S]*?)<\/mxlibrary>/i.exec(trimmed);
  const jsonText = libMatch ? libMatch[1].trim() : trimmed;
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(jsonText);
  } catch {
    return { result: null, error: "Invalid JSON or unsupported XML format." };
  }

  // 2a. Native PageWise pack object
  if (parsedJson && typeof parsedJson === "object" && !Array.isArray(parsedJson)) {
    const valid = shapePackFileSchema.safeParse(parsedJson);
    if (!valid.success) {
      const issue = valid.error.issues[0];
      const pathStr = issue?.path?.length ? `${issue.path.join(".")}: ` : "";
      return {
        result: null,
        error: `${pathStr}${issue?.message || "Invalid PageWise Shape Pack schema."}`,
      };
    }
    return { result: { pack: valid.data, warnings: [], format: "pagewise-pack" } };
  }

  // 2b. draw.io <mxlibrary> JSON array (v2 dual-mode with full SVG preservation)
  if (Array.isArray(parsedJson)) {
    const name = makeFallbackName(fileName);
    const compiled = compileMxLibraryXmlToPack(trimmed, {
      packId: `drawio-${packIdBase}`,
      name,
      labelVi: name,
      labelEn: name,
      categoryId: `custom-${packIdBase}`,
      group: "custom",
      maxShapes: MAX_PACK_SHAPES,
    });
    if (!compiled.pack) {
      return {
        result: null,
        error: compiled.error || "No valid SVG entries found in draw.io library.",
      };
    }
    const valid = shapePackFileSchema.safeParse(compiled.pack);
    if (!valid.success) {
      return {
        result: null,
        error: valid.error.issues[0]?.message || "Invalid library entries.",
      };
    }
    return {
      result: {
        pack: valid.data,
        warnings: compiled.warnings,
        format: "drawio-mxlibrary",
      },
    };
  }

  return { result: null, error: "Unsupported shape pack structure." };
}

/**
 * Async version of `parseShapePackImport` that automatically decompresses
 * deflate-raw + Base64 draw.io `<mxlibrary>` entries in the browser via `DecompressionStream`.
 */
export async function parseShapePackImportAsync(
  rawText: string,
  fileName?: string
): Promise<{ result: ShapeImportResult | null; error?: string }> {
  const prepared = rawText.includes("<mxlibrary")
    ? await preInflateMxLibraryAsync(rawText)
    : rawText;
  return parseShapePackImport(prepared, fileName);
}

export function serializeShapePackToJson(pack: ShapePackFile): string {
  return JSON.stringify(pack, null, 2);
}

export function serializeShapePackToMxLibrary(pack: ShapePackFile): string {
  return exportShapePackToMxLibraryXml(pack);
}
