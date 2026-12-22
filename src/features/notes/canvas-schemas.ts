import { z } from "zod";
import {
  CANVAS_MAX_NODE_TEXT_BYTES, utf8ByteLength, CANVAS_MAX_NODES, CANVAS_MAX_EDGES,
  CANVAS_MAX_JSON_BYTES,
} from "./content-limits";
import {
  canvasShapeTypeSchema, canvasShapeParamsSchema, canvasNodeStyleSchema, canvasPointSchema,
  canvasArrowHeadSchema, canvasTableDataSchema, canvasCustomStencilSchema, canvasPortSchema,
  canvasLayerSchema, canvasDiagramSettingsSchema, canvasManualGuideSchema,
} from "./canvas-styles";

const canvasNodeTextSchema = z
  .string()
  .refine(
    (v) =>
      v.length <= CANVAS_MAX_NODE_TEXT_BYTES &&
      utf8ByteLength(v) <= CANVAS_MAX_NODE_TEXT_BYTES,
    {
      message: "Canvas node text exceeds 500 KB (UTF-8) limit",
    }
  );

export const jsonCanvasNodeSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["text", "file", "link", "group"]),
  x: z.number(),
  y: z.number(),
  width: z.number().min(1),
  height: z.number().min(1),
  color: z.string().max(40).optional(),
  text: canvasNodeTextSchema.optional(),
  file: z.string().max(500).optional(),
  subpath: z.string().max(200).optional(),
  url: z.string().max(1000).optional(),
  label: z.string().max(300).optional(),
  pwNoteId: z.string().optional(),
  pwDocId: z.string().optional(),
  pwUnitIndex: z.number().int().min(1).optional(),
  pwLocked: z.boolean().optional(),
  pwCollapsed: z.boolean().optional(),
  pwAssetUrl: z.string().max(1000).optional(),
  pwHighlightId: z.string().max(120).optional(),
  pwHighlightColor: z
    .enum(["yellow", "green", "blue", "pink", "purple"])
    .optional(),
  pwZIndex: z.number().int().optional(),
  pwShape: canvasShapeTypeSchema.optional(),
  pwShapeParams: canvasShapeParamsSchema.optional(),
  pwStyle: canvasNodeStyleSchema.optional(),
  pwLayerId: z.string().max(120).optional(),
  pwHidden: z.boolean().optional(),
  pwKind: z.enum(["shape", "freehand", "line"]).optional(),
  pwPathPoints: z.array(canvasPointSchema).max(2000).optional(),
  pwStartArrow: canvasArrowHeadSchema.optional(),
  pwEndArrow: canvasArrowHeadSchema.optional(),
  pwRotation: z.number().finite().min(-360).max(360).optional(),
  pwFlipX: z.boolean().optional(),
  pwFlipY: z.boolean().optional(),
  pwGroupId: z.string().max(120).optional(),
  pwParentId: z.string().max(120).optional(),
  pwTableRows: z.array(z.string().max(300)).max(60).optional(),
  pwFrameOrder: z.number().int().min(1).max(200).optional(),
  pwFrameTitle: z.string().max(200).optional(),
  pwTags: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
  pwData: z.record(z.string().min(1).max(80), z.string().max(1000)).optional(),
  pwLinkPageId: z.string().max(120).optional(),
  pwLinkNoteId: z.string().max(120).optional(),
  pwTableData: canvasTableDataSchema.optional(),
  pwCustomStencil: canvasCustomStencilSchema.optional(),
});

export const jsonCanvasEdgeSchema = z.object({
  id: z.string().min(1),
  fromNode: z.string().min(1),
  fromSide: z.enum(["top", "right", "bottom", "left"]).optional(),
  fromEnd: z.enum(["none", "arrow"]).optional(),
  toNode: z.string().min(1),
  toSide: z.enum(["top", "right", "bottom", "left"]).optional(),
  toEnd: z.enum(["none", "arrow"]).optional(),
  color: z.string().max(40).optional(),
  label: z.string().max(200).optional(),
  pwPathStyle: z.enum(["bezier", "straight", "orthogonal"]).optional(),
  pwLineStyle: z.enum(["solid", "dashed", "dotted"]).optional(),
  pwFromPort: canvasPortSchema.optional(),
  pwToPort: canvasPortSchema.optional(),
  pwFromArrow: canvasArrowHeadSchema.optional(),
  pwToArrow: canvasArrowHeadSchema.optional(),
  pwStrokeWidth: z.number().min(0.5).max(12).optional(),
  pwWaypoints: z.array(canvasPointSchema).max(40).optional(),
  pwAutoRoute: z.boolean().optional(),
  pwLayerId: z.string().max(120).optional(),
  pwRounded: z.boolean().optional(),
  pwAnimated: z.boolean().optional(),
  pwJumpStyle: z.enum(["none", "arc", "gap"]).optional(),
  pwLabelOffset: z.number().min(0).max(1).optional(),
  pwLabelBg: z.string().max(60).optional(),
  pwFontSize: z.number().min(8).max(48).optional(),
  pwFloatingFrom: z.boolean().optional(),
  pwFloatingTo: z.boolean().optional(),
  pwTags: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
  pwData: z.record(z.string().min(1).max(80), z.string().max(1000)).optional(),
});

export const canvasPageSchema = z.object({
  id: z.string().min(1).max(120),
  title: z.string().min(1).max(120),
  nodes: z.array(jsonCanvasNodeSchema).max(CANVAS_MAX_NODES).default([]),
  edges: z.array(jsonCanvasEdgeSchema).max(CANVAS_MAX_EDGES).default([]),
  layers: z.array(canvasLayerSchema).max(50).optional(),
  camera: z
    .object({
      x: z.number().finite(),
      y: z.number().finite(),
      zoom: z.number().finite().min(0.05).max(10),
    })
    .optional(),
  diagram: canvasDiagramSettingsSchema.optional(),
  guides: z.array(canvasManualGuideSchema).max(60).optional(),
});

export const jsonCanvasDataSchema = z
  .object({
    nodes: z.array(jsonCanvasNodeSchema).max(CANVAS_MAX_NODES).default([]),
    edges: z.array(jsonCanvasEdgeSchema).max(CANVAS_MAX_EDGES).default([]),
    pwLayers: z.array(canvasLayerSchema).max(50).optional(),
    pwPages: z.array(canvasPageSchema).max(30).optional(),
    pwActivePageId: z.string().max(120).optional(),
    pwPageMeta: z
      .object({
        id: z.string().min(1).max(120),
        title: z.string().min(1).max(120),
      })
      .optional(),
    pwDiagram: canvasDiagramSettingsSchema.optional(),
    pwGuides: z.array(canvasManualGuideSchema).max(60).optional(),
    pwHiddenTags: z.array(z.string().max(60)).max(100).optional(),
    pwAdaptiveColors: z.boolean().optional(),
  })
  .refine(
    (data) => utf8ByteLength(JSON.stringify(data)) <= CANVAS_MAX_JSON_BYTES,
    {
      message: "Canvas JSON exceeds 10 MB (UTF-8) limit",
    }
  );

export const createCanvasSchema = z.object({
  title: z.string().trim().min(1).max(200),
  folderId: z.string().min(1).nullable().optional().default(null),
  data: jsonCanvasDataSchema.optional().default({ nodes: [], edges: [] }),
});

export const updateCanvasSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  folderId: z.string().min(1).nullable().optional(),
  data: jsonCanvasDataSchema.optional(),
});
