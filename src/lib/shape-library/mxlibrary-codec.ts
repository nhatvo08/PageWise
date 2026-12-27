import {
  SHAPE_PACK_FORMAT,
  SHAPE_PACK_VERSION,
  sanitizeShapeId,
  type ShapePackFile,
  type ShapePackShapeEntry,
} from "./schema";
import { renderStencilToSvgXml } from "./renderer";
import { sanitizeAndOptimizeSvg } from "./svg-sanitizer";

export interface MxLibraryRawEntry {
  title?: string;
  w?: number;
  h?: number;
  aspect?: string;
  xml?: string;
  data?: string;
}

export type InflateRawFn = (base64Deflated: string) => string | null;

function unescapeXmlEntities(str: string): string {
  return str
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x[aA];/g, "\n")
    .replace(/&#10;/g, "\n")
    .replace(/&amp;/g, "&");
}

function decodeBase64ToUtf8(b64: string): string {
  const clean = b64.replace(/\s+/g, "");
  try {
    if (typeof Buffer !== "undefined") {
      return Buffer.from(clean, "base64").toString("utf8");
    }
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  } catch {
    return "";
  }
}

function encodeUtf8ToBase64(text: string): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(text, "utf8").toString("base64");
  }
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

/**
 * Extract an inline `<svg>...</svg>` payload from a draw.io `<mxlibrary>` entry.
 * Supports:
 * 1. `data: "data:image/svg+xml;base64,..."` or URL-encoded `data:image/svg+xml,...`
 * 2. Uncompressed `xml: "<mxGraphModel>..."` with `image=data:image/svg+xml,...`
 * 3. Deflate-raw + Base64 compressed `xml` (when `inflateRaw` callback is provided)
 */
function extractSvgFromMxEntry(
  entry: MxLibraryRawEntry,
  inflateRaw?: InflateRawFn
): string | null {
  if (typeof entry.data === "string") {
    const d = entry.data.trim();
    if (d.startsWith("data:image/svg+xml;base64,")) {
      return decodeBase64ToUtf8(d.slice("data:image/svg+xml;base64,".length));
    }
    if (d.startsWith("data:image/svg+xml,")) {
      const payload = d.slice("data:image/svg+xml,".length);
      if (payload.startsWith("PHN2Zy") || payload.startsWith("PD94bW")) {
        return decodeBase64ToUtf8(payload);
      }
      try {
        return decodeURIComponent(payload);
      } catch {
        return payload;
      }
    }
    if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(d)) {
      const w = Math.max(16, Math.round(Number(entry.w) || 80));
      const h = Math.max(16, Math.round(Number(entry.h) || 80));
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><image href="${d.replace(/\s+/g, "")}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet" /></svg>`;
    }
  }

  if (typeof entry.xml === "string" && entry.xml.trim()) {
    let xmlText = unescapeXmlEntities(entry.xml.trim());
    if (!xmlText.startsWith("<") && inflateRaw) {
      const inflated = inflateRaw(xmlText);
      if (inflated) xmlText = inflated;
    }

    // 1. Embedded data URI SVG inside mxCell style (`image=data:image/svg+xml,...`)
    const b64Match = /image=data:image\/svg\+xml;base64,([A-Za-z0-9+/=%\s]{16,})/i.exec(xmlText);
    if (b64Match) {
      let b64 = b64Match[1].split(";")[0].split('"')[0].trim();
      if (b64.includes("%")) {
        try {
          b64 = decodeURIComponent(b64);
        } catch {
          // keep raw
        }
      }
      const decoded = decodeBase64ToUtf8(b64);
      if (decoded.includes("<svg")) return decoded;
    }

    const plainSvgMatch = /image=data:image\/svg\+xml,([^;"']+)/i.exec(xmlText);
    if (plainSvgMatch) {
      const payload = plainSvgMatch[1];
      const decoded =
        payload.startsWith("PHN2Zy") || payload.startsWith("PD94bW")
          ? decodeBase64ToUtf8(payload)
          : (() => {
              try {
                return decodeURIComponent(payload);
              } catch {
                return payload;
              }
            })();
      if (decoded.includes("<svg")) return decoded;
    }

    const rasterImgMatch = /image=(data:image\/(?:png|jpeg|jpg|webp|gif)(?:;base64)?,[A-Za-z0-9+/=]+)/i.exec(xmlText);
    if (rasterImgMatch) {
      const rawUri = rasterImgMatch[1];
      const dataUri = rawUri.includes(";base64,")
        ? rawUri
        : rawUri.replace(/^(data:image\/[a-z]+),/i, "$1;base64,");
      const w = Math.max(16, Math.round(Number(entry.w) || 80));
      const h = Math.max(16, Math.round(Number(entry.h) || 80));
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><image href="${dataUri}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet" /></svg>`;
    }

    // 2. Direct inline <svg> inside xml
    const svgIdx = xmlText.indexOf("<svg");
    if (svgIdx >= 0) {
      const endIdx = xmlText.lastIndexOf("</svg>");
      if (endIdx > svgIdx) return xmlText.slice(svgIdx, endIdx + 6);
    }

    // 3. Fallback: render basic mxGraphModel geometric mxCell shapes into an SVG
    const synthesized = synthesizeSvgFromMxGraphModel(xmlText, entry.w, entry.h);
    if (synthesized) return synthesized;
  }

  return null;
}

interface MxCellStyle {
  style: string;
  safeFill: string;
  safeStroke: string;
  sw: number;
}

interface SynthesizedShape {
  svg: string;
  maxX: number;
  maxY: number;
}

function parseMxNumAttr(attrs: string, name: string): number {
  const match = new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, "i").exec(attrs);
  return Number(match?.[1] ?? 0) || 0;
}

function normalizeMxColor(rawColor: string): string {
  if (rawColor === "none") return "none";
  const ld = /^light-dark\(([^,)]+)/i.exec(rawColor.trim());
  return ld ? ld[1].trim() : rawColor.trim();
}

function parseMxCellStyle(cellAttrs: string): MxCellStyle {
  const style = /\bstyle\s*=\s*["']([^"']*)["']/i.exec(cellAttrs)?.[1] || "";
  const rawFill = /(?:^|;)fillColor=([^;]+)/i.exec(style)?.[1] || "#ffffff";
  const rawStroke = /(?:^|;)strokeColor=([^;]+)/i.exec(style)?.[1] || "#334155";
  const sw = Number(/(?:^|;)strokeWidth=([^;]+)/i.exec(style)?.[1] ?? 1.5) || 1.5;
  return {
    style,
    safeFill: normalizeMxColor(rawFill),
    safeStroke: normalizeMxColor(rawStroke),
    sw,
  };
}

function synthesizeEdgeShape(
  cellBody: string,
  safeStroke: string,
  sw: number
): SynthesizedShape | null {
  const src = /<mxPoint\b([^>]*\bas\s*=\s*["']sourcePoint["'][^>]*)\/?>/i.exec(cellBody)?.[1];
  const tgt = /<mxPoint\b([^>]*\bas\s*=\s*["']targetPoint["'][^>]*)\/?>/i.exec(cellBody)?.[1];
  if (!src || !tgt) return null;

  const x1 = parseMxNumAttr(src, "x");
  const y1 = parseMxNumAttr(src, "y");
  const x2 = parseMxNumAttr(tgt, "x");
  const y2 = parseMxNumAttr(tgt, "y");
  return {
    svg: `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${safeStroke}" stroke-width="${sw}" stroke-linecap="round" />`,
    maxX: Math.max(x1, x2),
    maxY: Math.max(y1, y2),
  };
}

function synthesizeVertexShape(
  cellBody: string,
  { style, safeFill, safeStroke, sw }: MxCellStyle
): SynthesizedShape | null {
  const geomMatch = /<mxGeometry\b([^>]*?)\/?>/i.exec(cellBody);
  if (!geomMatch) return null;

  const gAttrs = geomMatch[1] || "";
  const x = parseMxNumAttr(gAttrs, "x");
  const y = parseMxNumAttr(gAttrs, "y");
  const w = parseMxNumAttr(gAttrs, "width");
  const h = parseMxNumAttr(gAttrs, "height");
  if (w <= 0 || h <= 0) return null;

  if (/(?:^|;)ellipse(?:;|$)/i.test(style)) {
    return {
      svg: `<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2}" ry="${h / 2}" fill="${safeFill}" stroke="${safeStroke}" stroke-width="${sw}" />`,
      maxX: x + w,
      maxY: y + h,
    };
  }

  const rx = /(?:^|;)rounded=1/i.test(style) ? Math.min(8, w / 6, h / 6) : 0;
  return {
    svg: `<rect x="${x}" y="${y}" width="${w}" height="${h}"${rx > 0 ? ` rx="${rx}"` : ""} fill="${safeFill}" stroke="${safeStroke}" stroke-width="${sw}" />`,
    maxX: x + w,
    maxY: y + h,
  };
}

function synthesizeMxCellShape(cellAttrs: string, cellBody: string): SynthesizedShape | null {
  const isEdge = /\bedge\s*=\s*["']1["']/i.test(cellAttrs);
  const isVertex = /\bvertex\s*=\s*["']1["']/i.test(cellAttrs);
  if (!isEdge && !isVertex) return null;

  const parsedStyle = parseMxCellStyle(cellAttrs);
  if (isEdge) {
    return synthesizeEdgeShape(cellBody, parsedStyle.safeStroke, parsedStyle.sw);
  }
  return synthesizeVertexShape(cellBody, parsedStyle);
}

/**
 * Fallback synthesizer for `<mxGraphModel>` entries that contain pure draw.io vector
 * mxCells (rectangles, ellipses, rounded boxes, swimlanes) instead of embedded SVGs.
 */
function synthesizeSvgFromMxGraphModel(
  xmlText: string,
  fallbackW?: number,
  fallbackH?: number
): string | null {
  if (!/<mxGraphModel\b/i.test(xmlText)) return null;

  const cellRe = /<mxCell\b((?:[^>"']|"[^"]*"|'[^']*')*?)(?<!\/)>([\s\S]*?)<\/mxCell>/gi;
  const shapes: string[] = [];
  let maxX = 0;
  let maxY = 0;
  let m: RegExpExecArray | null;

  while ((m = cellRe.exec(xmlText)) !== null) {
    const shape = synthesizeMxCellShape(m[1] || "", m[2] || "");
    if (!shape) continue;
    maxX = Math.max(maxX, shape.maxX);
    maxY = Math.max(maxY, shape.maxY);
    shapes.push(shape.svg);
  }

  if (shapes.length === 0) return null;
  const vw = Math.max(maxX, Number(fallbackW) || 100);
  const vh = Math.max(maxY, Number(fallbackH) || 100);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vw} ${vh}">${shapes.join("")}</svg>`;
}

export interface CompileMxLibraryOptions {
  packId: string;
  name: string;
  labelVi: string;
  labelEn: string;
  categoryId?: string;
  group?: string;
  license?: string;
  sourceUrl?: string;
  maxShapes?: number;
  inflateRaw?: InflateRawFn;
}

export function compileMxLibraryXmlToPack(
  rawText: string,
  opts: CompileMxLibraryOptions
): { pack: ShapePackFile | null; warnings: string[]; skipped: number; error?: string } {
  const libMatch = /<mxlibrary\b[^>]*>([\s\S]*?)<\/mxlibrary>/i.exec(rawText);
  const jsonText = (libMatch ? libMatch[1] : rawText).trim();
  let entries: unknown;
  try {
    entries = JSON.parse(jsonText);
  } catch {
    return { pack: null, warnings: [], skipped: 0, error: "Invalid JSON inside <mxlibrary>." };
  }
  if (!Array.isArray(entries)) {
    return { pack: null, warnings: [], skipped: 0, error: "Expected JSON array in <mxlibrary>." };
  }

  const shapes: ShapePackShapeEntry[] = [];
  const warnings: string[] = [];
  const seenIds = new Set<string>();
  let skipped = 0;
  const limit = opts.maxShapes ?? 10000;

  for (let i = 0; i < entries.length && shapes.length < limit; i++) {
    const raw = entries[i] as MxLibraryRawEntry | null;
    if (!raw || typeof raw !== "object") {
      skipped++;
      continue;
    }

    const svgRaw = extractSvgFromMxEntry(raw, opts.inflateRaw);
    if (!svgRaw) {
      skipped++;
      if (warnings.length < 25) {
        warnings.push(`Skipped #${i + 1} (${raw.title || "untitled"}): unsupported or empty entry.`);
      }
      continue;
    }

    const sanitized = sanitizeAndOptimizeSvg(svgRaw);
    if (!sanitized) {
      skipped++;
      if (warnings.length < 25) {
        warnings.push(`Skipped #${i + 1} (${raw.title || "untitled"}): no renderable SVG body.`);
      }
      continue;
    }

    if (sanitized.svgBody.length > 950_000) {
      skipped++;
      if (warnings.length < 25) {
        warnings.push(`Skipped #${i + 1} (${raw.title || "untitled"}): SVG exceeds 950KB limit.`);
      }
      continue;
    }

    const label = (raw.title || `Icon ${i + 1}`).trim().slice(0, 120);
    const maxSlugLen = Math.max(12, 108 - opts.packId.length);
    const slug = sanitizeShapeId(label, `s-${i}`).slice(0, maxSlugLen);
    let id = `${opts.packId}:${slug}`;
    if (seenIds.has(id)) id = `${opts.packId}:${slug.slice(0, Math.max(8, maxSlugLen - 6))}-${i}`;
    while (seenIds.has(id)) id = `${id}x`.slice(0, 118);
    seenIds.add(id);

    const w = Math.max(32, Math.min(240, Math.round(Number(raw.w) || sanitized.width || 80)));
    const h = Math.max(32, Math.min(240, Math.round(Number(raw.h) || sanitized.height || 80)));

    shapes.push({
      id,
      labelVi: label,
      labelEn: label,
      defaultW: w,
      defaultH: h,
      keepAspect: raw.aspect !== "variable",
      viewBox: sanitized.viewBox,
      svgBody: sanitized.svgBody,
      colorMode: sanitized.colorMode,
      tags: label
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 2)
        .slice(0, 10),
    });
  }

  if (shapes.length === 0) {
    return {
      pack: null,
      warnings,
      skipped,
      error: "No valid vector shapes could be extracted from <mxlibrary>.",
    };
  }

  const pack: ShapePackFile = {
    format: SHAPE_PACK_FORMAT,
    version: SHAPE_PACK_VERSION,
    id: opts.packId,
    name: opts.name,
    group: opts.group,
    license: opts.license,
    sourceUrl: opts.sourceUrl,
    category: {
      id: opts.categoryId || `pack_${opts.packId.replace(/[^a-z0-9_-]+/gi, "_")}`,
      labelVi: opts.labelVi,
      labelEn: opts.labelEn,
      order: 310,
    },
    shapes,
  };

  return { pack, warnings, skipped };
}

/**
 * Export any PageWise ShapePackFile (v1 primitives OR v2 svgBody) into a standard
 * draw.io `<mxlibrary>` XML file so it can be imported directly into app.diagrams.net / draw.io.
 */
export function exportShapePackToMxLibraryXml(pack: ShapePackFile): string {
  const entries: MxLibraryRawEntry[] = pack.shapes.map((s) => {
    const svgXml = renderStencilToSvgXml({
      width: s.defaultW,
      height: s.defaultH,
      viewBox: s.viewBox,
      primitives: s.primitives,
      svgBody: s.svgBody,
      colorMode: s.colorMode,
      keepAspect: s.keepAspect,
      colors: {
        fill: "#ffffff",
        stroke: "#1e293b",
        bg: "#ffffff",
        text: "#0f172a",
        accent: "#3b82f6",
        strokeWidth: 1.8,
      },
    }).replace(/^<svg\b/, '<svg xmlns="http://www.w3.org/2000/svg"');

    return {
      data: `data:image/svg+xml;base64,${encodeUtf8ToBase64(svgXml)}`,
      w: s.defaultW,
      h: s.defaultH,
      title: s.labelEn || s.labelVi,
      aspect: s.keepAspect === false ? "variable" : "fixed",
    };
  });

  const safeTitle = pack.name.replace(/"/g, "&quot;").replace(/</g, "&lt;");
  return `<mxlibrary title="${safeTitle}">${JSON.stringify(entries)}</mxlibrary>`;
}
