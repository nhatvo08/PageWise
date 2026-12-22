import type { ShapeDefinition, ShapePrimitive } from "@/core/shapes";
import type { CanvasCustomStencil } from "@/contracts";

/**
 * Namespace all internal SVG `id="..."`, `url(#...)`, and `href="#..."` references
 * inside a rich `svgBody` with a unique per-instance prefix so multiple icons on the
 * same Canvas or exported SVG never collide on `<defs>` gradients/clipPaths/masks.
 */
export function scopeSvgBodyIds(svgBody: string, prefix: string): string {
  if (!svgBody || !prefix) return svgBody;
  const ids = new Set<string>();
  const idDefRe = /\bid\s*=\s*["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = idDefRe.exec(svgBody)) !== null) {
    if (m[1]) ids.add(m[1]);
  }
  if (ids.size === 0) return svgBody;

  let out = svgBody;
  for (const id of ids) {
    const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const scoped = `${prefix}_${id}`;
    out = out
      .replace(new RegExp(`\\bid=(["'])${escaped}\\1`, "g"), `id=$1${scoped}$1`)
      .replace(new RegExp(`url\\(\\s*#${escaped}\\s*\\)`, "g"), `url(#${scoped})`)
      .replace(
        new RegExp(`((?:xlink:)?href=(["']))#${escaped}\\2`, "g"),
        `$1#${scoped}$2`
      );
  }
  return out;
}

/** Build a portable node snapshot for declarative/pack shapes (or undefined for built-ins). */
export function buildCustomStencilSnapshot(
  def?: ShapeDefinition
): CanvasCustomStencil | undefined {
  const hasPrimitives = Boolean(def?.primitives && def.primitives.length > 0);
  const hasSvgBody = Boolean(def?.svgBody && def.svgBody.length > 0);
  if (!def || (!hasPrimitives && !hasSvgBody)) return undefined;
  return {
    viewBox: def.viewBox || "0 0 100 100",
    name: def.labelEn,
    packId: def.packId,
    shapeId: def.id,
    primitives: hasPrimitives ? def.primitives!.map((p) => ({ ...p })) : undefined,
    svgBody: def.svgBody,
    colorMode: def.colorMode,
    anchors: def.anchors ? def.anchors.map((a) => ({ ...a })) : undefined,
    textBox: def.textBox ? { ...def.textBox } : undefined,
    keepAspect: def.keepAspect,
  };
}

/** Deep-clone a node's `pwCustomStencil` snapshot so duplicated nodes never alias nested arrays/objects. */
export function cloneCustomStencil(
  stencil?: CanvasCustomStencil
): CanvasCustomStencil | undefined {
  if (!stencil) return undefined;
  return {
    ...stencil,
    primitives: stencil.primitives ? stencil.primitives.map((p) => ({ ...p })) : undefined,
    anchors: stencil.anchors ? stencil.anchors.map((a) => ({ ...a })) : undefined,
    textBox: stencil.textBox ? { ...stencil.textBox } : undefined,
  };
}

export interface StencilColorContext {
  fill: string;
  stroke: string;
  bg?: string;
  text?: string;
  accent?: string;
  strokeWidth?: number;
  strokeDash?: string;
}

export interface ResolvedPrimitiveAttrs {
  fill: string;
  stroke: string;
  strokeWidth: number;
  strokeOpacity?: number;
  fillOpacity?: number;
  strokeDasharray?: string;
  strokeLinecap: "butt" | "round" | "square";
  strokeLinejoin: "miter" | "round" | "bevel";
}

function escAttr(v: string): string {
  return v
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Resolve semantic token (`$fill`, `$stroke`, `$bg`, `$text`, `$accent`) into a concrete color. */
export function resolveStencilColorToken(
  token: string | undefined,
  fallback: string,
  ctx: StencilColorContext
): string {
  if (!token) return fallback;
  switch (token) {
    case "$fill":
      return ctx.fill;
    case "$stroke":
      return ctx.stroke;
    case "$bg":
      return ctx.bg ?? "var(--bg-primary)";
    case "$text":
      return ctx.text ?? "var(--text-primary)";
    case "$accent":
      return ctx.accent ?? "var(--accent)";
    case "none":
      return "none";
    default:
      return token;
  }
}

export function resolvePrimitiveAttrs(
  prim: ShapePrimitive,
  ctx: StencilColorContext
): ResolvedPrimitiveAttrs {
  const defaultFill = prim.type === "line" || prim.type === "polyline" ? "none" : ctx.fill;
  const fill = resolveStencilColorToken(prim.fill, defaultFill, ctx);
  const stroke = resolveStencilColorToken(prim.stroke, ctx.stroke, ctx);
  const strokeWidth = prim.strokeWidth ?? ctx.strokeWidth ?? 1.8;
  return {
    fill,
    stroke,
    strokeWidth,
    strokeOpacity: prim.strokeOpacity,
    fillOpacity: prim.fillOpacity,
    strokeDasharray: prim.strokeDash ?? ctx.strokeDash,
    strokeLinecap: prim.strokeLinecap ?? "round",
    strokeLinejoin: prim.strokeLinejoin ?? "round",
  };
}

export function parseViewBox(viewBox?: string): {
  minX: number;
  minY: number;
  width: number;
  height: number;
} {
  if (!viewBox) return { minX: 0, minY: 0, width: 100, height: 100 };
  const parts = viewBox
    .trim()
    .split(/[\s,]+/)
    .map((n) => Number(n));
  if (
    parts.length === 4 &&
    parts.every((n) => Number.isFinite(n)) &&
    parts[2] > 0 &&
    parts[3] > 0
  ) {
    return { minX: parts[0], minY: parts[1], width: parts[2], height: parts[3] };
  }
  return { minX: 0, minY: 0, width: 100, height: 100 };
}

function attrsToXml(attrs: ResolvedPrimitiveAttrs): string {
  const parts = [
    `fill="${escAttr(attrs.fill)}"`,
    `stroke="${escAttr(attrs.stroke)}"`,
    `stroke-width="${attrs.strokeWidth}"`,
    `stroke-linecap="${attrs.strokeLinecap}"`,
    `stroke-linejoin="${attrs.strokeLinejoin}"`,
  ];
  if (attrs.strokeOpacity !== undefined) parts.push(`stroke-opacity="${attrs.strokeOpacity}"`);
  if (attrs.fillOpacity !== undefined) parts.push(`fill-opacity="${attrs.fillOpacity}"`);
  if (attrs.strokeDasharray) parts.push(`stroke-dasharray="${escAttr(attrs.strokeDasharray)}"`);
  return parts.join(" ");
}

/** Render one declarative primitive to safe SVG XML (used by SVG/PNG/PDF export). */
export function renderPrimitiveToSvgXml(
  prim: ShapePrimitive,
  ctx: StencilColorContext
): string {
  const a = attrsToXml(resolvePrimitiveAttrs(prim, ctx));
  switch (prim.type) {
    case "path":
      return `<path d="${escAttr(prim.d)}" ${a} />`;
    case "rect": {
      const rx = prim.rx !== undefined ? ` rx="${prim.rx}"` : "";
      const ry = prim.ry !== undefined ? ` ry="${prim.ry}"` : "";
      return `<rect x="${prim.x}" y="${prim.y}" width="${prim.width}" height="${prim.height}"${rx}${ry} ${a} />`;
    }
    case "ellipse":
      return `<ellipse cx="${prim.cx}" cy="${prim.cy}" rx="${prim.rx}" ry="${prim.ry}" ${a} />`;
    case "polygon":
      return `<polygon points="${escAttr(prim.points)}" ${a} />`;
    case "polyline":
      return `<polyline points="${escAttr(prim.points)}" ${a} />`;
    case "line":
      return `<line x1="${prim.x1}" y1="${prim.y1}" x2="${prim.x2}" y2="${prim.y2}" ${a} />`;
  }
}

/**
 * Render an array of declarative primitives (or legacy `svgPath`) into a self-contained
 * nested `<svg>` XML string so live preview and export stay 100% consistent.
 */
export function renderStencilToSvgXml(opts: {
  width: number;
  height: number;
  viewBox?: string;
  primitives?: readonly ShapePrimitive[];
  svgBody?: string;
  colorMode?: "preserve" | "tintable";
  svgPath?: string;
  keepAspect?: boolean;
  flipX?: boolean;
  flipY?: boolean;
  idPrefix?: string;
  colors: StencilColorContext;
}): string {
  const vb = escAttr(opts.viewBox || "0 0 100 100");
  const preserve = opts.keepAspect === false ? "none" : "xMidYMid meet";
  const flip =
    opts.flipX || opts.flipY
      ? ` transform="translate(${opts.flipX ? opts.width : 0}, ${opts.flipY ? opts.height : 0}) scale(${opts.flipX ? -1 : 1}, ${opts.flipY ? -1 : 1})"`
      : "";
  let body = "";
  if (opts.svgBody) {
    const scoped = opts.idPrefix ? scopeSvgBodyIds(opts.svgBody, opts.idPrefix) : opts.svgBody;
    if (opts.colorMode === "tintable") {
      body = `<g color="${escAttr(opts.colors.stroke)}" fill="${escAttr(opts.colors.stroke)}">${scoped}</g>`;
    } else {
      body = scoped;
    }
  } else if (opts.primitives && opts.primitives.length > 0) {
    body = opts.primitives.map((p) => renderPrimitiveToSvgXml(p, opts.colors)).join("");
  } else if (opts.svgPath) {
    body = `<path d="${escAttr(opts.svgPath)}" fill="${escAttr(opts.colors.fill)}" stroke="${escAttr(opts.colors.stroke)}" stroke-width="${opts.colors.strokeWidth ?? 1.8}" stroke-linecap="round" stroke-linejoin="round" />`;
  }
  return `<svg x="0" y="0" width="${opts.width}" height="${opts.height}" viewBox="${vb}" preserveAspectRatio="${preserve}"${flip}>${body}</svg>`;
}
