/**
 * Client-safe Shape Library plugin socket for PageWise Canvas.
 *
 * Supports both:
 * 1. Code plugins (TypeScript builders with parametric handles & custom geometry)
 * 2. Declarative JSON Stencil packs (normalized 0..100 vector primitives + color tokens)
 *
 * Zero DB, fs, feature, or lib imports allowed here.
 */

import { createRegistry } from "../registry";

export type ShapeSide = "top" | "right" | "bottom" | "left";

export interface ShapePt {
  x: number;
  y: number;
}

/**
 * Semantic color tokens supported inside declarative primitives.
 * Any valid CSS color literal (e.g. `#ff0000`, `rgba(...)`) is also allowed.
 */
export type ShapeColorToken = "$fill" | "$stroke" | "$bg" | "$text" | "$accent" | "none";

/**
 * How a rich inline SVG stencil (`svgBody`) handles colors:
 * - `"preserve"`: Keep original multi-color brand/hardware palette (e.g. Kubernetes, Fluent Emoji, Azure).
 * - `"tintable"`: Monochrome icon using `currentColor` so it adapts to node stroke/fill and Dark/Light theme.
 */
export type ShapeColorMode = "preserve" | "tintable";

export interface ShapePrimitiveStyle {
  fill?: ShapeColorToken | (string & {});
  stroke?: ShapeColorToken | (string & {});
  strokeWidth?: number;
  strokeOpacity?: number;
  fillOpacity?: number;
  strokeDash?: string;
  strokeLinecap?: "butt" | "round" | "square";
  strokeLinejoin?: "miter" | "round" | "bevel";
  /** When true, marks this primitive as part of the shape outline (receives doubleBorder/glass). */
  isOutline?: boolean;
}

export type ShapePrimitive =
  | ({ type: "path"; d: string } & ShapePrimitiveStyle)
  | ({
      type: "rect";
      x: number;
      y: number;
      width: number;
      height: number;
      rx?: number;
      ry?: number;
    } & ShapePrimitiveStyle)
  | ({
      type: "ellipse";
      cx: number;
      cy: number;
      rx: number;
      ry: number;
    } & ShapePrimitiveStyle)
  | ({ type: "polygon"; points: string } & ShapePrimitiveStyle)
  | ({ type: "polyline"; points: string } & ShapePrimitiveStyle)
  | ({
      type: "line";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
    } & ShapePrimitiveStyle);

/** Normalized [0..1] connection anchor relative to shape bounding box. */
export interface ShapeAnchor {
  id?: string;
  x: number;
  y: number;
  side?: ShapeSide;
  perimeter?: boolean;
}

/** Normalized [0..1] text region inside a shape bounding box. */
export interface ShapeTextBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ShapeDetailPathSpec {
  d: string;
  fill?: string;
  dash?: string;
  strokeOpacity?: number;
  strokeWidthFactor?: number;
}

export interface ShapeControlHandleSpec {
  id: string;
  label: string;
  lx: number;
  ly: number;
  cursor: "ew-resize" | "ns-resize" | "move";
}

export type ShapeParamsRecord = Record<string, number | undefined>;

export interface ShapeCategoryDescriptor {
  readonly id: string;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly order?: number;
  readonly source?: "builtin" | "pack";
  readonly packId?: string;
}

export interface ShapeDefinition {
  readonly id: string;
  readonly category: string;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly defaultW: number;
  readonly defaultH: number;
  readonly defaultText?: string;
  readonly defaultTableRows?: string[];
  readonly defaultStyle?: Record<string, unknown>;
  readonly keepAspect?: boolean;
  readonly tags?: readonly string[];
  readonly source?: "builtin" | "plugin" | "pack";
  readonly packId?: string;
  /** Declarative vector stencil payload (used by JSON packs & portable snapshots). */
  readonly viewBox?: string;
  readonly primitives?: readonly ShapePrimitive[];
  /** Sanitized inner SVG markup (used by Shape Pack v2 for rich multi-color/gradient/transformed SVGs). */
  readonly svgBody?: string;
  readonly colorMode?: ShapeColorMode;
  readonly anchors?: readonly ShapeAnchor[];
  readonly textBox?: ShapeTextBox;
  /** Optional code-plugin geometry hooks (used by parametric built-in/custom TS shapes). */
  readonly buildOutlinePath?: (
    w: number,
    h: number,
    radius: number,
    params?: ShapeParamsRecord
  ) => string;
  readonly buildDetailPaths?: (
    w: number,
    h: number,
    params?: ShapeParamsRecord
  ) => ShapeDetailPathSpec[];
  readonly getTextPadding?: () => string;
  readonly getControlHandles?: (
    w: number,
    h: number,
    params?: ShapeParamsRecord,
    borderRadius?: number
  ) => ShapeControlHandleSpec[];
  readonly applyControlDrag?: (
    handleId: string,
    lx: number,
    ly: number,
    w: number,
    h: number,
    current?: ShapeParamsRecord
  ) => Partial<ShapeParamsRecord>;
  readonly getPolygonVertices?: (
    w: number,
    h: number,
    params?: ShapeParamsRecord
  ) => ShapePt[] | null;
  readonly isElliptical?: boolean;
  readonly isStructuredTable?: boolean;
  readonly isSwimlaneOrContainer?: boolean;
  readonly isPlainText?: boolean;
}

export interface ShapePackDescriptor {
  readonly id: string;
  readonly version: number;
  readonly name: string;
  readonly description?: string;
  readonly author?: string;
  readonly group?: string;
  readonly license?: string;
  readonly sourceUrl?: string;
  readonly category: ShapeCategoryDescriptor;
  readonly shapes: readonly ShapeDefinition[];
}

export const shapeCategoryRegistry = createRegistry<ShapeCategoryDescriptor>(
  "shape-categories",
  { allowOverride: true }
);

export const shapeRegistry = createRegistry<ShapeDefinition>("shapes", {
  allowOverride: true,
});

export const shapePackRegistry = createRegistry<ShapePackDescriptor>(
  "shape-packs",
  { allowOverride: true }
);

export function listShapeCategoriesSorted(
  registry = shapeCategoryRegistry
): ShapeCategoryDescriptor[] {
  return [...registry.list()].sort((a, b) => {
    const orderDiff = (a.order ?? 100) - (b.order ?? 100);
    if (orderDiff !== 0) return orderDiff;
    return a.labelEn.localeCompare(b.labelEn);
  });
}

export function getRegisteredShapesByCategory(
  categoryId: string,
  registry = shapeRegistry
): ShapeDefinition[] {
  return [...registry.filter((s) => s.category === categoryId)];
}

export function searchRegisteredShapes(
  query: string,
  registry = shapeRegistry
): ShapeDefinition[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...registry.list()];
  return [
    ...registry.filter(
      (s) =>
        s.id.toLowerCase().includes(q) ||
        s.labelVi.toLowerCase().includes(q) ||
        s.labelEn.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        (s.tags?.some((tag) => tag.toLowerCase().includes(q)) ?? false)
    ),
  ];
}

export function resolveShapeDefinition(
  id?: string,
  registry = shapeRegistry
): ShapeDefinition | undefined {
  if (!id) return undefined;
  return registry.get(id);
}

/** Convert a normalized [0..1] `textBox` into CSS shorthand padding percentages. */
export function textBoxToCssPadding(box?: ShapeTextBox): string | undefined {
  if (!box) return undefined;
  const top = Math.max(0, Math.min(48, box.y * 100));
  const left = Math.max(0, Math.min(48, box.x * 100));
  const right = Math.max(0, Math.min(48, (1 - (box.x + box.w)) * 100));
  const bottom = Math.max(0, Math.min(48, (1 - (box.y + box.h)) * 100));
  const fmt = (n: number) => `${Number(n.toFixed(1))}%`;
  return `${fmt(top)} ${fmt(right)} ${fmt(bottom)} ${fmt(left)}`;
}

/** Register a full shape pack atomically and return a dispose function. */
export function registerShapePack(
  pack: ShapePackDescriptor,
  registries = {
    packs: shapePackRegistry,
    categories: shapeCategoryRegistry,
    shapes: shapeRegistry,
  }
): () => void {
  const cleanups: Array<() => void> = [];
  cleanups.push(registries.packs.register(pack));
  cleanups.push(
    registries.categories.register({
      ...pack.category,
      source: pack.category.source ?? "pack",
      packId: pack.id,
    })
  );
  for (const shape of pack.shapes) {
    cleanups.push(
      registries.shapes.register({
        ...shape,
        category: pack.category.id,
        source: shape.source ?? "pack",
        packId: pack.id,
      })
    );
  }
  return () => {
    for (let i = cleanups.length - 1; i >= 0; i--) {
      cleanups[i]();
    }
  };
}
