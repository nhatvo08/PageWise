import type { CanvasCustomStencil } from "@/contracts";
import { parseShapePackImport } from "../shapes/stencil-importers";

export interface CustomLibraryStencil extends CanvasCustomStencil {
  id: string;
  width: number;
  height: number;
}

const STORAGE_KEY = "pw_canvas_custom_stencils_v1";
const MAX_STENCILS = 120;

export function loadCustomStencils(): CustomLibraryStencil[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomStencils(items: CustomLibraryStencil[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(items.slice(0, MAX_STENCILS))
    );
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Parse a raw SVG string or basic draw.io `<mxlibrary>` JSON containing
 * inline SVG data URIs into reusable Canvas custom stencils.
 */
export function parseCustomStencilLibrary(rawText: string): CustomLibraryStencil[] {
  const { result } = parseShapePackImport(rawText);
  if (!result) return [];
  return result.pack.shapes.map((s) => {
    const firstPath = s.primitives?.find((p) => p.type === "path");
    return {
      id: s.id,
      shapeId: s.id,
      packId: result.pack.id,
      name: s.labelEn,
      viewBox: s.viewBox,
      svgPath: firstPath && firstPath.type === "path" ? firstPath.d : undefined,
      svgBody: s.svgBody,
      colorMode: s.colorMode,
      primitives: s.primitives,
      anchors: s.anchors,
      textBox: s.textBox,
      keepAspect: s.keepAspect,
      width: s.defaultW,
      height: s.defaultH,
    };
  });
}
