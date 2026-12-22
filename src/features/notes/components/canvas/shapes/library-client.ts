import type { JsonCanvasNode } from "@/contracts";
import { resolveShapeDefinition } from "@/core/shapes";
import {
  sanitizeAndOptimizeSvg,
  type ShapeLibraryCatalog,
  type ShapeLibraryGroupMeta,
} from "@/lib/shape-library";
import { apiFetch } from "@/shared/api/http-client";
import { resolveCanvasColor } from "../canvas-colors";
import { buildShapeSvgPath } from "../canvas-shape-paths";
import { SHAPE_PACKS_STORAGE_KEY } from "./pack-storage";
import {
  SHAPE_PACK_FORMAT,
  SHAPE_PACK_VERSION,
  sanitizeShapeId,
  shapePackFileSchema,
  type ShapePackFile,
  type ShapePackShapeEntry,
} from "./stencil-schema";
import { renderStencilToSvgXml } from "./stencil-renderer";

const ENABLED_COMPILED_KEY = "pw_canvas_enabled_compiled_packs_v1";
const MIGRATED_LS_FLAG = "pw_canvas_shape_packs_migrated_db_v1";

let catalogMemoryCache: {
  catalog: ShapeLibraryCatalog;
  groups: ShapeLibraryGroupMeta[];
} | null = null;
const compiledPackMemoryCache = new Map<string, ShapePackFile>();

export function loadEnabledCompiledPackIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(ENABLED_COMPILED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string" && x.length > 0)
      : [];
  } catch {
    return [];
  }
}

export function saveEnabledCompiledPackIds(ids: string[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      ENABLED_COMPILED_KEY,
      JSON.stringify(Array.from(new Set(ids)))
    );
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchCompiledCatalog(opts?: {
  q?: string;
  group?: string;
  forceRefresh?: boolean;
}): Promise<{ catalog: ShapeLibraryCatalog; groups: ShapeLibraryGroupMeta[] }> {
  const isUnfiltered = !opts?.q && (!opts?.group || opts.group === "all");
  if (isUnfiltered && !opts?.forceRefresh && catalogMemoryCache) {
    return catalogMemoryCache;
  }
  const params = new URLSearchParams();
  if (opts?.q) params.set("q", opts.q);
  if (opts?.group && opts.group !== "all") params.set("group", opts.group);
  const qs = params.toString();
  const data = await apiFetch<{
    catalog: ShapeLibraryCatalog;
    groups: ShapeLibraryGroupMeta[];
  }>(`/api/notes/shape-packs${qs ? `?${qs}` : ""}`);
  if (isUnfiltered) catalogMemoryCache = data;
  return data;
}

export async function fetchCompiledPack(packId: string): Promise<ShapePackFile> {
  const cached = compiledPackMemoryCache.get(packId);
  if (cached) return cached;
  const data = await apiFetch<{ pack: ShapePackFile }>(
    `/api/notes/shape-packs/${encodeURIComponent(packId)}`
  );
  compiledPackMemoryCache.set(packId, data.pack);
  return data.pack;
}

export async function fetchCustomShapePacks(): Promise<ShapePackFile[]> {
  const res = await apiFetch<{ packs: ShapePackFile[] }>(
    "/api/notes/custom-shape-packs"
  );
  let packs = res.packs ?? [];

  // One-time auto-migration from legacy localStorage packs into SQLite
  if (
    typeof window !== "undefined" &&
    !window.localStorage.getItem(MIGRATED_LS_FLAG)
  ) {
    try {
      const legacyRaw = window.localStorage.getItem(SHAPE_PACKS_STORAGE_KEY);
      if (legacyRaw) {
        const parsed = JSON.parse(legacyRaw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const existingIds = new Set(packs.map((p) => p.id));
          for (const entry of parsed) {
            const valid = shapePackFileSchema.safeParse(entry);
            if (valid.success && !existingIds.has(valid.data.id)) {
              const saved = await saveCustomShapePack(valid.data);
              packs = [saved, ...packs];
              existingIds.add(saved.id);
            }
          }
        }
      }
      window.localStorage.setItem(MIGRATED_LS_FLAG, "1");
    } catch {
      // ignore migration errors
    }
  }

  return packs;
}

export async function saveCustomShapePack(
  pack: ShapePackFile
): Promise<ShapePackFile> {
  const res = await apiFetch<{ pack: ShapePackFile }>(
    "/api/notes/custom-shape-packs",
    {
      method: "POST",
      body: JSON.stringify({ pack }),
    }
  );
  return res.pack;
}

export async function deleteCustomShapePackApi(packId: string): Promise<void> {
  await apiFetch<{ ok: boolean }>(
    `/api/notes/custom-shape-packs/${encodeURIComponent(packId)}`,
    { method: "DELETE" }
  );
}

export function createEmptyCustomPack(name: string): ShapePackFile {
  const cleanName = name.trim() || "My Shape Pack";
  const slug = sanitizeShapeId(cleanName, `pack-${Date.now().toString(36)}`);
  const id = `custom-${slug}-${Date.now().toString(36).slice(-4)}`;
  return {
    format: SHAPE_PACK_FORMAT,
    version: SHAPE_PACK_VERSION,
    id,
    name: cleanName,
    group: "custom",
    category: {
      id: `custom_${slug}`,
      labelVi: cleanName,
      labelEn: cleanName,
      order: 300,
    },
    shapes: [
      {
        id: `${id}:sample-box`,
        labelVi: "Khối mẫu",
        labelEn: "Sample Box",
        defaultW: 110,
        defaultH: 72,
        keepAspect: false,
        viewBox: "0 0 100 100",
        primitives: [
          {
            type: "rect",
            x: 4,
            y: 4,
            width: 92,
            height: 92,
            rx: 12,
            fill: "$fill",
            stroke: "$stroke",
            strokeWidth: 3,
          },
        ],
      },
    ],
  };
}

/**
 * Convert one or more selected Canvas nodes into a reusable `ShapePackShapeEntry`
 * that can be saved into any custom pack and exported to draw.io `<mxlibrary>`.
 */
export function buildShapeEntryFromCanvasNodes(
  nodes: JsonCanvasNode[],
  shapeName: string,
  packId: string
): ShapePackShapeEntry | null {
  if (nodes.length === 0) return null;
  const label = shapeName.trim().slice(0, 100) || "Custom Shape";
  const shapeId = `${packId}:${sanitizeShapeId(label, "shape")}-${Date.now().toString(36).slice(-4)}`;

  // Fast path: single node that is already a custom stencil
  if (nodes.length === 1 && nodes[0].pwCustomStencil) {
    const st = nodes[0].pwCustomStencil;
    return {
      id: shapeId,
      labelVi: label,
      labelEn: label,
      defaultW: Math.max(32, Math.min(240, Math.round(nodes[0].width))),
      defaultH: Math.max(32, Math.min(240, Math.round(nodes[0].height))),
      keepAspect: st.keepAspect ?? true,
      viewBox: st.viewBox || "0 0 100 100",
      primitives: st.primitives ? st.primitives.map((p) => ({ ...p })) : undefined,
      svgBody: st.svgBody,
      colorMode: st.colorMode,
      anchors: st.anchors ? st.anchors.map((a) => ({ ...a })) : undefined,
      textBox: st.textBox ? { ...st.textBox } : undefined,
    };
  }

  // Composite selection or built-in shape(s) -> compose normalized SVG
  const minX = Math.min(...nodes.map((n) => n.x));
  const minY = Math.min(...nodes.map((n) => n.y));
  const maxX = Math.max(...nodes.map((n) => n.x + Math.max(16, n.width)));
  const maxY = Math.max(...nodes.map((n) => n.y + Math.max(16, n.height)));
  const totalW = Math.max(24, Math.round(maxX - minX));
  const totalH = Math.max(24, Math.round(maxY - minY));

  const fragments: string[] = [];
  for (const n of nodes) {
    const dx = Math.round(n.x - minX);
    const dy = Math.round(n.y - minY);
    const w = Math.max(16, Math.round(n.width));
    const h = Math.max(16, Math.round(n.height));
    const palette = resolveCanvasColor(n.color);
    const fill =
      n.pwStyle?.fill && !n.pwStyle.fill.startsWith("var(")
        ? n.pwStyle.fill
        : palette?.bg && !palette.bg.startsWith("var(")
          ? palette.bg
          : "#f8fafc";
    const stroke =
      n.pwStyle?.stroke && !n.pwStyle.stroke.startsWith("var(")
        ? n.pwStyle.stroke
        : palette?.border && !palette.border.startsWith("var(")
          ? palette.border
          : "#334155";
    const sw = n.pwStyle?.strokeWidth ?? 1.8;

    if (n.pwCustomStencil) {
      const inner = renderStencilToSvgXml({
        width: w,
        height: h,
        viewBox: n.pwCustomStencil.viewBox,
        primitives: n.pwCustomStencil.primitives,
        svgBody: n.pwCustomStencil.svgBody,
        colorMode: n.pwCustomStencil.colorMode,
        svgPath: n.pwCustomStencil.svgPath,
        keepAspect: n.pwCustomStencil.keepAspect,
        colors: { fill, stroke, strokeWidth: sw },
      });
      fragments.push(`<g transform="translate(${dx},${dy})">${inner}</g>`);
    } else if (n.pwShape) {
      const regDef = resolveShapeDefinition(n.pwShape);
      const d = regDef?.buildOutlinePath
        ? regDef.buildOutlinePath(w, h, n.pwStyle?.borderRadius ?? 8)
        : buildShapeSvgPath(n.pwShape, w, h, n.pwStyle?.borderRadius ?? 8);
      fragments.push(
        `<g transform="translate(${dx},${dy})"><path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" /></g>`
      );
    } else {
      const rx = n.pwStyle?.borderRadius ?? 10;
      fragments.push(
        `<rect x="${dx}" y="${dy}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`
      );
    }
  }

  const rawSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}">${fragments.join("")}</svg>`;
  const sanitized = sanitizeAndOptimizeSvg(rawSvg);
  if (!sanitized) return null;

  return {
    id: shapeId,
    labelVi: label,
    labelEn: label,
    defaultW: Math.max(48, Math.min(220, totalW)),
    defaultH: Math.max(48, Math.min(220, totalH)),
    keepAspect: true,
    viewBox: sanitized.viewBox,
    svgBody: sanitized.svgBody,
    colorMode: sanitized.colorMode,
  };
}
