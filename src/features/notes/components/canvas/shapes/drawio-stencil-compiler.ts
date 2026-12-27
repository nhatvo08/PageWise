import type { ShapeAnchor, ShapePrimitive } from "@/core/shapes";
import {
  MAX_PACK_SHAPES,
  MAX_SHAPE_PRIMITIVES,
  SHAPE_PACK_FORMAT,
  SHAPE_PACK_VERSION,
  sanitizeShapeId,
  shapePackFileSchema,
  type ShapePackFile,
  type ShapePackShapeEntry,
} from "./stencil-schema";

interface DrawState {
  fill: string;
  stroke: string;
  strokeWidth?: number;
  fillOpacity?: number;
  strokeOpacity?: number;
  dashed: boolean;
  dashPattern?: string;
  lineCap?: "butt" | "round" | "square";
  lineJoin?: "miter" | "round" | "bevel";
}

type PendingGeometry =
  | { type: "path"; d: string }
  | { type: "rect"; x: number; y: number; width: number; height: number; rx?: number }
  | { type: "ellipse"; cx: number; cy: number; rx: number; ry: number };

const SAFE_COLOR_LITERAL =
  /^(?:none|transparent|#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?)\([0-9.,%\s/+-]+\)|[a-zA-Z]{3,20})$/;

function parseAttrs(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([a-zA-Z0-9_:-]+)\s*=\s*["']([^"']*)["']/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    out[m[1].toLowerCase()] = m[2];
  }
  return out;
}

function num(v: string | undefined, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function fmt(n: number): string {
  return Number(n.toFixed(2)).toString();
}

function sanitizeStencilColor(raw: string | undefined, tokenFallback: "$fill" | "$stroke"): string {
  if (!raw) return tokenFallback;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "default" || trimmed === "inherit") return tokenFallback;
  if (trimmed === "none" || trimmed === "transparent") return "none";
  if (trimmed === "fillColor") return "$fill";
  if (trimmed === "strokeColor") return "$stroke";
  if (trimmed === "fontColor") return "$text";
  if (SAFE_COLOR_LITERAL.test(trimmed)) return trimmed;
  return tokenFallback;
}

function buildPathD(pathInnerXml: string): string {
  const cmds: string[] = [];
  const tokenRe = /<(move|line|quad|curve|arc|close)\b([^>]*?)\/?>/gi;
  for (const m of pathInnerXml.matchAll(tokenRe)) {
    const tag = m[1].toLowerCase();
    const a = parseAttrs(m[2] || "");
    if (tag === "move") {
      cmds.push(`M ${fmt(num(a.x))} ${fmt(num(a.y))}`);
    } else if (tag === "line") {
      cmds.push(`L ${fmt(num(a.x))} ${fmt(num(a.y))}`);
    } else if (tag === "quad") {
      cmds.push(`Q ${fmt(num(a.x1))} ${fmt(num(a.y1))} ${fmt(num(a.x2))} ${fmt(num(a.y2))}`);
    } else if (tag === "curve") {
      cmds.push(
        `C ${fmt(num(a.x1))} ${fmt(num(a.y1))} ${fmt(num(a.x2))} ${fmt(num(a.y2))} ${fmt(num(a.x3))} ${fmt(num(a.y3))}`
      );
    } else if (tag === "arc") {
      const rx = Math.abs(num(a.rx));
      const ry = Math.abs(num(a.ry));
      const rot = num(a["x-axis-rotation"]);
      const large = num(a["large-arc-flag"]) ? 1 : 0;
      const sweep = num(a["sweep-flag"]) ? 1 : 0;
      cmds.push(`A ${fmt(rx)} ${fmt(ry)} ${fmt(rot)} ${large} ${sweep} ${fmt(num(a.x))} ${fmt(num(a.y))}`);
    } else if (tag === "close") {
      cmds.push("Z");
    }
  }
  return cmds.join(" ");
}

function flushGeometry(
  geom: PendingGeometry | null,
  mode: "fillstroke" | "fill" | "stroke",
  state: DrawState,
  out: ShapePrimitive[]
): void {
  if (!geom || out.length >= MAX_SHAPE_PRIMITIVES) return;
  const fill = mode === "stroke" ? "none" : state.fill;
  const stroke = mode === "fill" ? "none" : state.stroke;
  const style = {
    fill,
    stroke,
    ...(state.strokeWidth !== undefined ? { strokeWidth: Math.min(40, Math.max(0, state.strokeWidth)) } : {}),
    ...(state.fillOpacity !== undefined ? { fillOpacity: Math.min(1, Math.max(0, state.fillOpacity)) } : {}),
    ...(state.strokeOpacity !== undefined ? { strokeOpacity: Math.min(1, Math.max(0, state.strokeOpacity)) } : {}),
    ...(state.dashed ? { strokeDash: state.dashPattern || "6 4" } : {}),
    ...(state.lineCap ? { strokeLinecap: state.lineCap } : {}),
    ...(state.lineJoin ? { strokeLinejoin: state.lineJoin } : {}),
  };

  if (geom.type === "path") {
    if (!geom.d.trim()) return;
    out.push({ type: "path", d: geom.d, ...style });
  } else if (geom.type === "rect") {
    out.push({
      type: "rect",
      x: geom.x,
      y: geom.y,
      width: geom.width,
      height: geom.height,
      ...(geom.rx !== undefined ? { rx: geom.rx } : {}),
      ...style,
    });
  } else if (geom.type === "ellipse") {
    out.push({
      type: "ellipse",
      cx: geom.cx,
      cy: geom.cy,
      rx: geom.rx,
      ry: geom.ry,
      ...style,
    });
  }
}

function parseDrawioConnections(shapeInnerXml: string): ShapeAnchor[] {
  const connMatch = /<connections\b[^>]*>([\s\S]*?)<\/connections>/i.exec(shapeInnerXml);
  if (!connMatch) return [];
  const anchors: ShapeAnchor[] = [];
  const cRe = /<constraint\b([^>]*?)\/?>/gi;
  for (const m of connMatch[1].matchAll(cRe)) {
    const a = parseAttrs(m[1] || "");
    const x = Math.max(0, Math.min(1, num(a.x, 0.5)));
    const y = Math.max(0, Math.min(1, num(a.y, 0.5)));
    anchors.push({
      ...(a.name ? { id: a.name.slice(0, 40) } : {}),
      x: Number(x.toFixed(3)),
      y: Number(y.toFixed(3)),
      perimeter: a.perimeter === "1" || a.perimeter === "true",
    });
    if (anchors.length >= 32) break;
  }
  return anchors;
}

interface StencilEvalContext {
  state: DrawState;
  stack: DrawState[];
  pending: PendingGeometry | null;
  primitives: ShapePrimitive[];
}

type DrawioCmdHandler = (ctx: StencilEvalContext, a: Record<string, string>) => void;

function makeFlushHandler(mode: "fillstroke" | "fill" | "stroke"): DrawioCmdHandler {
  return (ctx) => {
    flushGeometry(ctx.pending, mode, ctx.state, ctx.primitives);
  };
}

const DRAWIO_CMD_HANDLERS: Record<string, DrawioCmdHandler> = {
  save: (ctx) => {
    ctx.stack.push({ ...ctx.state });
  },
  restore: (ctx) => {
    if (ctx.stack.length > 0) ctx.state = ctx.stack.pop()!;
  },
  fillcolor: (ctx, a) => {
    ctx.state.fill = sanitizeStencilColor(a.color, "$fill");
  },
  strokecolor: (ctx, a) => {
    ctx.state.stroke = sanitizeStencilColor(a.color, "$stroke");
  },
  strokewidth: (ctx, a) => {
    ctx.state.strokeWidth = num(a.width, 1.5);
  },
  alpha: (ctx, a) => {
    const al = Math.max(0, Math.min(1, num(a.alpha, 1)));
    ctx.state.fillOpacity = al;
    ctx.state.strokeOpacity = al;
  },
  fillalpha: (ctx, a) => {
    ctx.state.fillOpacity = Math.max(0, Math.min(1, num(a.alpha, 1)));
  },
  strokealpha: (ctx, a) => {
    ctx.state.strokeOpacity = Math.max(0, Math.min(1, num(a.alpha, 1)));
  },
  dashed: (ctx, a) => {
    ctx.state.dashed = a.dashed === "1" || a.dashed === "true";
  },
  dashpattern: (ctx, a) => {
    const clean = (a.pattern || "").trim();
    if (/^[0-9.,\s]+$/.test(clean)) ctx.state.dashPattern = clean;
  },
  linecap: (ctx, a) => {
    if (a.cap === "butt" || a.cap === "round" || a.cap === "square") ctx.state.lineCap = a.cap;
  },
  linejoin: (ctx, a) => {
    if (a.join === "miter" || a.join === "round" || a.join === "bevel") ctx.state.lineJoin = a.join;
  },
  rect: (ctx, a) => {
    const rw = Math.max(0, num(a.w));
    const rh = Math.max(0, num(a.h));
    if (rw > 0 && rh > 0) {
      ctx.pending = { type: "rect", x: num(a.x), y: num(a.y), width: rw, height: rh };
    }
  },
  roundrect: (ctx, a) => {
    const rw = Math.max(0, num(a.w));
    const rh = Math.max(0, num(a.h));
    const arcPct = Math.max(0, Math.min(50, num(a.arcsize, 15)));
    const rx = Number(((Math.min(rw, rh) * arcPct) / 100).toFixed(2));
    if (rw > 0 && rh > 0) {
      ctx.pending = { type: "rect", x: num(a.x), y: num(a.y), width: rw, height: rh, rx };
    }
  },
  ellipse: (ctx, a) => {
    const rw = Math.max(0, num(a.w));
    const rh = Math.max(0, num(a.h));
    if (rw > 0 && rh > 0) {
      ctx.pending = {
        type: "ellipse",
        cx: Number((num(a.x) + rw / 2).toFixed(2)),
        cy: Number((num(a.y) + rh / 2).toFixed(2)),
        rx: Number((rw / 2).toFixed(2)),
        ry: Number((rh / 2).toFixed(2)),
      };
    }
  },
  fillstroke: makeFlushHandler("fillstroke"),
  fill: makeFlushHandler("fill"),
  stroke: makeFlushHandler("stroke"),
};

function extractDrawioSections(shapeInnerXml: string): string[] {
  const sections: string[] = [];
  const bgMatch = /<background\b[^>]*>([\s\S]*?)<\/background>/i.exec(shapeInnerXml);
  const fgMatch = /<foreground\b[^>]*>([\s\S]*?)<\/foreground>/i.exec(shapeInnerXml);
  if (bgMatch) sections.push(bgMatch[1]);
  if (fgMatch) sections.push(fgMatch[1]);
  if (sections.length === 0) sections.push(shapeInnerXml);
  return sections;
}

const DRAWIO_CMD_RE =
  /<path\b[^>]*>([\s\S]*?)<\/path>|<(save|restore|fillcolor|strokecolor|strokewidth|alpha|fillalpha|strokealpha|dashed|dashpattern|linecap|linejoin|rect|roundrect|ellipse|fillstroke|fill|stroke)\b([^>]*?)\/?>/gi;

/**
 * Compile a single Draw.io `<shape ...>...</shape>` XML element (official `jgraph/drawio`
 * `mxStencil` spec) into a normalized `ShapePackShapeEntry`.
 */
function compileDrawioShapeElement(
  shapeAttrsRaw: string,
  shapeInnerXml: string,
  packPrefix: string,
  index = 0
): ShapePackShapeEntry | null {
  const attrs = parseAttrs(shapeAttrsRaw);
  const rawName = (attrs.name || `Shape ${index + 1}`).trim();
  const w = Math.max(1, num(attrs.w, 100));
  const h = Math.max(1, num(attrs.h, 100));
  const aspectFixed = attrs.aspect?.toLowerCase() === "fixed";

  const ctx: StencilEvalContext = {
    state: { fill: "$fill", stroke: "$stroke", dashed: false },
    stack: [],
    pending: null,
    primitives: [],
  };

  for (const section of extractDrawioSections(shapeInnerXml)) {
    for (const m of section.matchAll(DRAWIO_CMD_RE)) {
      if (m[1] !== undefined) {
        const d = buildPathD(m[1]);
        if (d) ctx.pending = { type: "path", d };
        continue;
      }
      const handler = DRAWIO_CMD_HANDLERS[(m[2] || "").toLowerCase()];
      if (handler) handler(ctx, parseAttrs(m[3] || ""));
    }
  }

  // Fallback if a shape defined geometry in <background> without explicit paint op
  if (ctx.primitives.length === 0 && ctx.pending) {
    flushGeometry(ctx.pending, "fillstroke", ctx.state, ctx.primitives);
  }
  if (ctx.primitives.length === 0) return null;

  const anchors = parseDrawioConnections(shapeInnerXml);
  const scale = Math.max(w, h) > 0 ? Math.min(140 / Math.max(w, h), 1.6) : 1;
  const defaultW = Math.max(48, Math.min(220, Math.round(w * scale)));
  const defaultH = Math.max(48, Math.min(220, Math.round(h * scale)));
  const id = `${packPrefix}:${sanitizeShapeId(rawName, `s-${index}`)}`;

  return {
    id,
    labelVi: rawName.slice(0, 80),
    labelEn: rawName.slice(0, 80),
    defaultW,
    defaultH,
    keepAspect: aspectFixed,
    viewBox: `0 0 ${fmt(w)} ${fmt(h)}`,
    primitives: ctx.primitives,
    ...(anchors.length > 0 ? { anchors } : {}),
  };
}

/**
 * Compile an official `jgraph/drawio` XML stencil set (`<shapes><shape>...</shape></shapes>`)
 * into a validated PageWise `ShapePackFile`.
 */
export function compileDrawioStencilsXml(
  xml: string,
  options?: {
    packId?: string;
    packName?: string;
    labelVi?: string;
    labelEn?: string;
    order?: number;
  }
): { pack: ShapePackFile | null; warnings: string[]; error?: string } {
  const warnings: string[] = [];
  const shapesRootMatch = /<shapes\b([^>]*)>/i.exec(xml);
  const rootAttrs = shapesRootMatch ? parseAttrs(shapesRootMatch[1]) : {};
  const rawPackName =
    options?.packName ||
    rootAttrs.name?.replace(/^mxgraph\./i, "").replace(/[._]+/g, " ") ||
    "Draw.io Stencils";
  const packId = sanitizeShapeId(
    options?.packId || `drawio-${rootAttrs.name || rawPackName}`,
    `drawio-${Date.now().toString(36)}`
  );
  const prefix = sanitizeShapeId(rootAttrs.name || packId, "dio").slice(0, 32);

  const shapeRe = /<shape\b([^>]*)>([\s\S]*?)<\/shape>/gi;
  const shapes: ShapePackShapeEntry[] = [];
  const seenIds = new Set<string>();
  let idx = 0;

  for (const m of xml.matchAll(shapeRe)) {
    if (shapes.length >= MAX_PACK_SHAPES) {
      warnings.push(`Reached max ${MAX_PACK_SHAPES} shapes per pack.`);
      break;
    }
    const entry = compileDrawioShapeElement(m[1] || "", m[2] || "", prefix, idx);
    idx += 1;
    if (!entry) {
      warnings.push(`Skipped empty or unsupported shape #${idx}.`);
      continue;
    }
    let uniqueId = entry.id;
    let suffix = 1;
    while (seenIds.has(uniqueId)) {
      uniqueId = `${entry.id}-${suffix++}`;
    }
    seenIds.add(uniqueId);
    shapes.push({ ...entry, id: uniqueId });
  }

  if (shapes.length === 0) {
    return { pack: null, warnings, error: "No valid <shape> definitions found in draw.io stencil XML." };
  }

  const labelEn = (options?.labelEn || rawPackName).trim().slice(0, 60);
  const labelVi = (options?.labelVi || labelEn).trim().slice(0, 60);
  const candidate = {
    format: SHAPE_PACK_FORMAT,
    version: SHAPE_PACK_VERSION,
    id: packId,
    name: labelEn,
    description: `Compiled from jgraph/drawio stencil XML (${shapes.length} shapes)`,
    author: "jgraph/drawio",
    category: {
      id: `drawio_${sanitizeShapeId(packId, "pack")}`,
      labelVi,
      labelEn,
      order: options?.order ?? 260,
    },
    shapes,
  };

  const valid = shapePackFileSchema.safeParse(candidate);
  if (!valid.success) {
    return {
      pack: null,
      warnings,
      error: valid.error.issues[0]?.message || "Failed to validate compiled draw.io pack.",
    };
  }
  return { pack: valid.data, warnings };
}

/**
 * Decode a Draw.io inline `shape=stencil(<base64-deflate-raw>)` style string
 * into a compiled `ShapePackShapeEntry` (works in both browser and Node 18+).
 */
export async function decodeDrawioInlineStencilAsync(
  base64Payload: string,
  name = "Draw.io Stencil"
): Promise<ShapePackShapeEntry | null> {
  try {
    const clean = base64Payload.replace(/\s+/g, "");
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const stream = new DecompressionStream("deflate-raw");
    const writer = stream.writable.getWriter();
    void writer.write(bytes);
    void writer.close();
    const xml = await new Response(stream.readable).text();
    const m = /<shape\b([^>]*)>([\s\S]*?)<\/shape>/i.exec(xml);
    if (!m) return null;
    const entry = compileDrawioShapeElement(m[1] || "", m[2] || "", "inline", 0);
    return entry ? { ...entry, labelVi: name.slice(0, 80), labelEn: name.slice(0, 80) } : null;
  } catch {
    return null;
  }
}
