import { z } from "zod";
import type {
  ShapeAnchor,
  ShapePackDescriptor,
  ShapePrimitive,
  ShapeTextBox,
} from "@/core/shapes";

export const SHAPE_PACK_FORMAT = "pagewise-shape-pack" as const;
export const SHAPE_PACK_VERSION = 2 as const;
export const MAX_PACK_SHAPES = 10000;
export const MAX_SHAPE_PRIMITIVES = 250;
export const MAX_SVG_BODY_LENGTH = 1_000_000;

const SAFE_ID_RE = /^[a-z0-9][a-z0-9._:-]{0,119}$/i;
const SAFE_VIEWBOX_RE = /^-?\d+(?:\.\d+)?[\s,]+-?\d+(?:\.\d+)?[\s,]+-?\d+(?:\.\d+)?[\s,]+-?\d+(?:\.\d+)?$/;
const SAFE_COLOR_RE =
  /^(?:\$(?:fill|stroke|bg|text|accent)|none|transparent|currentColor|#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?)\([0-9.,%\s/+-]+\)|var\(--[a-zA-Z0-9-]+\)|[a-zA-Z]{3,20})$/;
const SAFE_POINTS_RE = /^[0-9eE.,\s+-]+$/;
const SAFE_PATH_RE = /^[0-9eE.,\s+\-MmZzLlHhVvCcSsQqTtAa]+$/;
const SAFE_DASH_RE = /^[0-9.,\s]+$/;

const colorSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(SAFE_COLOR_RE, "Invalid or unsafe color token");

const primitiveStyleShape = {
  fill: colorSchema.optional(),
  stroke: colorSchema.optional(),
  strokeWidth: z.number().finite().min(0).max(40).optional(),
  strokeOpacity: z.number().finite().min(0).max(1).optional(),
  fillOpacity: z.number().finite().min(0).max(1).optional(),
  strokeDash: z.string().trim().regex(SAFE_DASH_RE).max(40).optional(),
  strokeLinecap: z.enum(["butt", "round", "square"]).optional(),
  strokeLinejoin: z.enum(["miter", "round", "bevel"]).optional(),
  isOutline: z.boolean().optional(),
};

const finiteCoord = z.number().finite().min(-50000).max(50000);
const nonNegSize = z.number().finite().min(0).max(50000);

export const shapePrimitiveSchema: z.ZodType<ShapePrimitive> = z.discriminatedUnion(
  "type",
  [
    z.object({
      type: z.literal("path"),
      d: z.string().trim().min(1).max(20000).regex(SAFE_PATH_RE, "Invalid SVG path command"),
      ...primitiveStyleShape,
    }),
    z.object({
      type: z.literal("rect"),
      x: finiteCoord,
      y: finiteCoord,
      width: nonNegSize,
      height: nonNegSize,
      rx: nonNegSize.optional(),
      ry: nonNegSize.optional(),
      ...primitiveStyleShape,
    }),
    z.object({
      type: z.literal("ellipse"),
      cx: finiteCoord,
      cy: finiteCoord,
      rx: nonNegSize,
      ry: nonNegSize,
      ...primitiveStyleShape,
    }),
    z.object({
      type: z.literal("polygon"),
      points: z.string().trim().min(1).max(8000).regex(SAFE_POINTS_RE),
      ...primitiveStyleShape,
    }),
    z.object({
      type: z.literal("polyline"),
      points: z.string().trim().min(1).max(8000).regex(SAFE_POINTS_RE),
      ...primitiveStyleShape,
    }),
    z.object({
      type: z.literal("line"),
      x1: finiteCoord,
      y1: finiteCoord,
      x2: finiteCoord,
      y2: finiteCoord,
      ...primitiveStyleShape,
    }),
  ]
);

export const shapeAnchorSchema: z.ZodType<ShapeAnchor> = z.object({
  id: z.string().trim().min(1).max(40).optional(),
  x: z.number().finite().min(0).max(1),
  y: z.number().finite().min(0).max(1),
  side: z.enum(["top", "right", "bottom", "left"]).optional(),
  perimeter: z.boolean().optional(),
});

export const shapeTextBoxSchema: z.ZodType<ShapeTextBox> = z.object({
  x: z.number().finite().min(0).max(1),
  y: z.number().finite().min(0).max(1),
  w: z.number().finite().min(0.05).max(1),
  h: z.number().finite().min(0.05).max(1),
});

export const shapePackShapeSchema = z
  .object({
    id: z.string().trim().regex(SAFE_ID_RE, "Invalid shape ID"),
    labelVi: z.string().trim().min(1).max(120),
    labelEn: z.string().trim().min(1).max(120),
    defaultW: z.number().finite().min(16).max(1200).default(96),
    defaultH: z.number().finite().min(16).max(1200).default(96),
    defaultText: z.string().max(400).optional(),
    keepAspect: z.boolean().optional(),
    tags: z.array(z.string().trim().min(1).max(48)).max(24).optional(),
    viewBox: z.string().trim().regex(SAFE_VIEWBOX_RE).default("0 0 100 100"),
    primitives: z.array(shapePrimitiveSchema).max(MAX_SHAPE_PRIMITIVES).optional(),
    svgBody: z.string().min(1).max(MAX_SVG_BODY_LENGTH).optional(),
    colorMode: z.enum(["preserve", "tintable"]).optional(),
    anchors: z.array(shapeAnchorSchema).max(32).optional(),
    textBox: shapeTextBoxSchema.optional(),
    defaultStyle: z
      .object({
        fill: colorSchema.optional(),
        stroke: colorSchema.optional(),
        strokeWidth: z.number().finite().min(0.5).max(16).optional(),
        labelPosition: z.enum(["inside", "bottom", "top", "left", "right"]).optional(),
        opacity: z.number().finite().min(0.1).max(1).optional(),
      })
      .optional(),
  })
  .refine(
    (s) => (s.primitives && s.primitives.length > 0) || (typeof s.svgBody === "string" && s.svgBody.length > 0),
    { message: "Shape must define either primitives or svgBody" }
  );

export const shapePackFileSchema = z.object({
  format: z.literal(SHAPE_PACK_FORMAT).default(SHAPE_PACK_FORMAT),
  version: z.union([z.literal(1), z.literal(2)]).default(SHAPE_PACK_VERSION),
  id: z.string().trim().regex(SAFE_ID_RE, "Invalid pack ID"),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(400).optional(),
  author: z.string().trim().max(100).optional(),
  group: z.string().trim().max(40).optional(),
  license: z.string().trim().max(80).optional(),
  sourceUrl: z.string().trim().max(300).optional(),
  category: z.object({
    id: z.string().trim().regex(SAFE_ID_RE, "Invalid category ID"),
    labelVi: z.string().trim().min(1).max(80),
    labelEn: z.string().trim().min(1).max(80),
    order: z.number().int().min(0).max(9999).optional(),
  }),
  shapes: z.array(shapePackShapeSchema).min(1).max(MAX_PACK_SHAPES),
});

export type ShapePackFile = z.infer<typeof shapePackFileSchema>;
export type ShapePackShapeEntry = z.infer<typeof shapePackShapeSchema>;

export function sanitizeShapeId(raw: string, fallback = "custom"): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._:-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return cleaned && SAFE_ID_RE.test(cleaned) ? cleaned : fallback;
}

export function shapePackFileToDescriptor(file: ShapePackFile): ShapePackDescriptor {
  return {
    id: file.id,
    version: file.version,
    name: file.name,
    description: file.description,
    author: file.author,
    group: file.group,
    license: file.license,
    sourceUrl: file.sourceUrl,
    category: {
      id: file.category.id,
      labelVi: file.category.labelVi,
      labelEn: file.category.labelEn,
      order: file.category.order ?? 200,
      source: "pack",
      packId: file.id,
    },
    shapes: file.shapes.map((s) => ({
      id: s.id,
      category: file.category.id,
      labelVi: s.labelVi,
      labelEn: s.labelEn,
      defaultW: s.defaultW,
      defaultH: s.defaultH,
      defaultText: s.defaultText,
      keepAspect: s.keepAspect,
      tags: s.tags,
      source: "pack",
      packId: file.id,
      viewBox: s.viewBox,
      primitives: s.primitives,
      svgBody: s.svgBody,
      colorMode: s.colorMode,
      anchors: s.anchors,
      textBox: s.textBox,
      defaultStyle: s.defaultStyle,
    })),
  };
}
