import type { CanvasCustomStencil } from "@/contracts";
import { parseShapePackImport } from "../shapes/stencil-importers";

export interface CustomLibraryStencil extends CanvasCustomStencil {
  id: string;
  width: number;
  height: number;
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
