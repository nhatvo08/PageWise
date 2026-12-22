import { z } from "zod";
import {
  FORBIDDEN_NOTE_PROPERTY_KEYS,
  SAFE_NOTE_PROPERTY_KEY_RE,
} from "./note-properties";

const propertyKeySchema = z
  .string()
  .regex(SAFE_NOTE_PROPERTY_KEY_RE)
  .refine((k) => !FORBIDDEN_NOTE_PROPERTY_KEYS.has(k), {
    message: "Invalid property key",
  });

function isValidCalendarDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

const calendarDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isValidCalendarDate, { message: "Invalid calendar date" });

const textEncoder = new TextEncoder();

export const NOTE_MAX_CONTENT_BYTES = 5 * 1024 * 1024; // 5 MiB UTF-8
export const NOTE_LARGE_EDITOR_BYTES = 300 * 1024; // 300 KiB light-mode threshold
export const NOTE_LARGE_AUTOSAVE_BYTES = 500 * 1024; // 500 KiB adaptive debounce threshold
export const CANVAS_MAX_JSON_BYTES = 10 * 1024 * 1024; // 10 MiB UTF-8
export const CANVAS_MAX_NODE_TEXT_BYTES = 500 * 1024; // 500 KiB UTF-8
export const CANVAS_MAX_NODES = 2000;
export const CANVAS_MAX_EDGES = 6000;
export const CANVAS_CARD_PREVIEW_MAX_CHARS = 8_000;
export const CANVAS_SEARCH_NOTE_SNIPPET_CHARS = 16_000;

export function utf8ByteLength(value: string): number {
  // Fast upper-bound shortcut: every UTF-16 code unit encodes to at most 3 UTF-8 bytes
  return textEncoder.encode(value).byteLength;
}

/**
 * Truncate a string without exceeding `maxBytes` in UTF-8 and without splitting surrogate pairs.
 */
export function truncateUtf8Bytes(value: string, maxBytes: number): string {
  if (value.length * 3 <= maxBytes) return value;
  let bytes = 0;
  let i = 0;
  while (i < value.length) {
    const code = value.charCodeAt(i);
    let charBytes = 1;
    let step = 1;
    if (code <= 0x7f) {
      charBytes = 1;
    } else if (code <= 0x7ff) {
      charBytes = 2;
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < value.length) {
      const next = value.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        charBytes = 4;
        step = 2;
      } else {
        charBytes = 3;
      }
    } else {
      charBytes = 3;
    }
    if (bytes + charBytes > maxBytes) break;
    bytes += charBytes;
    i += step;
  }
  return value.slice(0, i);
}

const noteContentSchema = z
  .string()
  .refine(
    (v) => v.length <= NOTE_MAX_CONTENT_BYTES && utf8ByteLength(v) <= NOTE_MAX_CONTENT_BYTES,
    {
      message: "Note content exceeds 5 MB (UTF-8) limit",
    }
  );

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

export const createNoteSchema = z.object({
  documentId: z.string().min(1).nullable().optional().default(null),
  folderId: z.string().min(1).nullable().optional().default(null),
  title: z.string().max(300).optional().default(""),
  content: noteContentSchema.optional().default(""),
  category: z
    .enum(["general", "key_idea", "question", "review"])
    .optional()
    .default("general"),
  tags: z
    .array(z.string().trim().min(1).max(60))
    .max(50)
    .optional()
    .default([]),
  aliases: z
    .array(z.string().trim().min(1).max(120))
    .max(30)
    .optional()
    .default([]),
  properties: z
    .record(propertyKeySchema, z.string().max(500))
    .optional()
    .default({}),
  dailyDate: calendarDateSchema.nullable().optional().default(null),
  unitIndex: z.number().int().min(1).nullable().optional().default(null),
  unitLabel: z.string().max(120).optional().default(""),
  isPinned: z.boolean().optional().default(false),
  sourceType: z
    .enum(["manual", "ai_chat", "summary", "merged_highlights", "daily", "import"])
    .optional()
    .default("manual"),
});

export const updateNoteSchema = z.object({
  documentId: z.string().min(1).nullable().optional(),
  folderId: z.string().min(1).nullable().optional(),
  title: z.string().max(300).optional(),
  content: noteContentSchema.optional(),
  category: z.enum(["general", "key_idea", "question", "review"]).optional(),
  tags: z.array(z.string().trim().min(1).max(60)).max(50).optional(),
  aliases: z.array(z.string().trim().min(1).max(120)).max(30).optional(),
  properties: z
    .record(propertyKeySchema, z.string().max(500))
    .optional(),
  dailyDate: calendarDateSchema.nullable().optional(),
  unitIndex: z.number().int().min(1).nullable().optional(),
  unitLabel: z.string().max(120).optional(),
  isPinned: z.boolean().optional(),
  updateIncomingLinks: z.boolean().optional(),
});

export const createFolderSchema = z.object({
  name: z.string().trim().min(1).max(120),
  parentId: z.string().min(1).nullable().optional().default(null),
  icon: z.string().max(24).optional().default(""),
  sortOrder: z.number().int().optional().default(0),
});

export const updateFolderSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  parentId: z.string().min(1).nullable().optional(),
  icon: z.string().max(24).optional(),
  sortOrder: z.number().int().optional(),
});

export const dailyNoteSchema = z.object({
  date: calendarDateSchema.optional(),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export const builtinCanvasShapeTypeSchema = z.enum([
  "rect",
  "rounded",
  "ellipse",
  "triangle",
  "hexagon",
  "pentagon",
  "octagon",
  "star",
  "trapezoid",
  "cube",
  "plain_text",
  "note_doc",
  "diamond",
  "parallelogram",
  "cylinder",
  "terminator",
  "document",
  "multi_document",
  "predefined_process",
  "manual_input",
  "delay",
  "internal_storage",
  "merge",
  "off_page",
  "uml_class",
  "uml_interface",
  "uml_actor",
  "uml_usecase",
  "uml_component",
  "uml_package",
  "uml_lifeline",
  "erd_entity",
  "erd_table",
  "erd_attribute",
  "erd_relationship",
  "swimlane_h",
  "swimlane_v",
  "container",
  "cloud",
  "server",
  "client",
  "mobile",
  "browser",
  "api_gateway",
  "queue",
  "cache",
  "firewall",
  "microservice",
  "load_balancer",
  "arrow_right",
  "arrow_left",
  "arrow_up",
  "arrow_down",
  "arrow_double",
  "chevron",
  "sticky",
  "callout",
  // BPMN 2.0
  "bpmn_task",
  "bpmn_subprocess",
  "bpmn_event_start",
  "bpmn_event_intermediate",
  "bpmn_event_end",
  "bpmn_gateway_xor",
  "bpmn_gateway_and",
  "bpmn_gateway_or",
  "bpmn_data_object",
  // Cloud / DevOps / K8s
  "docker",
  "k8s_pod",
  "k8s_node",
  "k8s_cluster",
  "cdn",
  "object_storage",
  "iam_auth",
  "monitoring",
  "message_bus",
  "webhook",
  "worker",
  "db_replica",
  // UI / Wireframe & Study
  "ui_button",
  "ui_input",
  "ui_card",
  "ui_navbar",
  "ui_tabs",
  "ui_sidebar",
  "ui_frame_phone",
  "ui_frame_desktop",
  "study_checklist",
  "study_comparison",
  "study_timeline",
  "venn_circle",
  "bracket_left",
  // Logic / Electrical
  "logic_and",
  "logic_or",
  "logic_not",
  "logic_xor",
  "logic_nand",
  "logic_nor",
  "elec_switch",
  "elec_resistor",
  "elec_capacitor",
  "elec_amp",
  // Badges / Icons / Callouts
  "speech_bubble",
  "banner",
  "shield",
  "lock",
  "key_shape",
  "user_group",
  "gear",
  "lightning",
  "folder_shape",
  "globe",
  "trophy",
  "target",
]);

export const canvasShapeTypeSchema = z.union([
  builtinCanvasShapeTypeSchema,
  z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[a-z0-9][a-z0-9._:-]{0,119}$/i),
]);

export const canvasShapeParamsSchema = z.object({
  cornerRadius: z.number().min(0).max(120).optional(),
  skew: z.number().min(0).max(0.45).optional(),
  inset: z.number().min(0).max(0.45).optional(),
  cut: z.number().min(0).max(0.45).optional(),
  headLength: z.number().min(0.15).max(0.75).optional(),
  shaftWidth: z.number().min(0.2).max(0.85).optional(),
  tailX: z.number().min(0.1).max(0.9).optional(),
  tailY: z.number().min(0.65).max(1).optional(),
  tailWidth: z.number().min(0.06).max(0.35).optional(),
  capDepth: z.number().min(0.06).max(0.35).optional(),
  innerRadius: z.number().min(0.15).max(0.85).optional(),
  points: z.number().int().min(3).max(12).optional(),
  depth3d: z.number().min(0.06).max(0.38).optional(),
  foldSize: z.number().min(0.06).max(0.38).optional(),
  waveHeight: z.number().min(0.04).max(0.28).optional(),
  headerSize: z.number().min(18).max(160).optional(),
});

export const canvasArrowHeadSchema = z.enum([
  "none",
  "arrow",
  "open",
  "diamond",
  "diamond_open",
  "circle",
  "circle_open",
  "uml_inheritance",
  "uml_composition",
  "uml_aggregation",
  "erd_one",
  "erd_only_one",
  "erd_zero_one",
  "erd_many",
  "erd_one_many",
  "erd_zero_many",
]);

export const canvasNodeStyleSchema = z.object({
  fill: z.string().max(60).optional(),
  fillGradient: z.string().max(60).optional(),
  gradientDir: z.enum(["vertical", "horizontal", "diagonal"]).optional(),
  stroke: z.string().max(60).optional(),
  strokeWidth: z.number().min(0).max(12).optional(),
  strokeDash: z.enum(["solid", "dashed", "dotted"]).optional(),
  borderRadius: z.number().min(0).max(80).optional(),
  opacity: z.number().min(0.05).max(1).optional(),
  textColor: z.string().max(60).optional(),
  textBg: z.string().max(60).optional(),
  fontSize: z.number().min(8).max(72).optional(),
  fontFamily: z.enum(["sans", "serif", "mono", "hand"]).optional(),
  fontWeight: z.enum(["normal", "bold"]).optional(),
  fontStyle: z.enum(["normal", "italic"]).optional(),
  textDecoration: z.enum(["none", "underline", "line-through"]).optional(),
  lineHeight: z.number().min(0.8).max(3).optional(),
  textAlign: z.enum(["left", "center", "right"]).optional(),
  verticalAlign: z.enum(["top", "middle", "bottom"]).optional(),
  labelPosition: z.enum(["inside", "bottom", "top", "left", "right"]).optional(),
  shadow: z.boolean().optional(),
  shadowColor: z.string().max(60).optional(),
  shadowBlur: z.number().min(0).max(60).optional(),
  shadowOffsetX: z.number().min(-40).max(40).optional(),
  shadowOffsetY: z.number().min(-40).max(40).optional(),
  doubleBorder: z.boolean().optional(),
  iconBadge: z.string().max(16).optional(),
  iconPosition: z.enum(["top-left", "top-right", "inline", "above"]).optional(),
  sketch: z.boolean().optional(),
  glass: z.boolean().optional(),
});

export const canvasManualGuideSchema = z.object({
  id: z.string().min(1).max(120),
  axis: z.enum(["x", "y"]),
  pos: z.number().finite(),
});

export const canvasTableDataSchema = z.object({
  rows: z.array(z.array(z.string().max(400)).max(20)).max(40),
  colWidths: z.array(z.number().min(40).max(800)).max(20).optional(),
  headerRow: z.boolean().optional(),
});

const stencilColorRe =
  /^(?:\$(?:fill|stroke|bg|text|accent)|none|transparent|currentColor|#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?)\([0-9.,%\s/+-]+\)|var\(--[a-zA-Z0-9-]+\)|[a-zA-Z]{3,20})$/;

const stencilColorSchema = z.string().trim().min(1).max(64).regex(stencilColorRe);
const stencilPrimStyle = {
  fill: stencilColorSchema.optional(),
  stroke: stencilColorSchema.optional(),
  strokeWidth: z.number().finite().min(0).max(40).optional(),
  strokeOpacity: z.number().finite().min(0).max(1).optional(),
  fillOpacity: z.number().finite().min(0).max(1).optional(),
  strokeDash: z.string().trim().regex(/^[0-9.,\s]+$/).max(40).optional(),
  strokeLinecap: z.enum(["butt", "round", "square"]).optional(),
  strokeLinejoin: z.enum(["miter", "round", "bevel"]).optional(),
  isOutline: z.boolean().optional(),
};

const stencilPrimitiveSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("path"),
    d: z.string().trim().min(1).max(20000).regex(/^[0-9eE.,\s+\-MmZzLlHhVvCcSsQqTtAa]+$/),
    ...stencilPrimStyle,
  }),
  z.object({
    type: z.literal("rect"),
    x: z.number().finite().min(-50000).max(50000),
    y: z.number().finite().min(-50000).max(50000),
    width: z.number().finite().min(0).max(50000),
    height: z.number().finite().min(0).max(50000),
    rx: z.number().finite().min(0).max(50000).optional(),
    ry: z.number().finite().min(0).max(50000).optional(),
    ...stencilPrimStyle,
  }),
  z.object({
    type: z.literal("ellipse"),
    cx: z.number().finite().min(-50000).max(50000),
    cy: z.number().finite().min(-50000).max(50000),
    rx: z.number().finite().min(0).max(50000),
    ry: z.number().finite().min(0).max(50000),
    ...stencilPrimStyle,
  }),
  z.object({
    type: z.literal("polygon"),
    points: z.string().trim().min(1).max(8000).regex(/^[0-9eE.,\s+-]+$/),
    ...stencilPrimStyle,
  }),
  z.object({
    type: z.literal("polyline"),
    points: z.string().trim().min(1).max(8000).regex(/^[0-9eE.,\s+-]+$/),
    ...stencilPrimStyle,
  }),
  z.object({
    type: z.literal("line"),
    x1: z.number().finite().min(-50000).max(50000),
    y1: z.number().finite().min(-50000).max(50000),
    x2: z.number().finite().min(-50000).max(50000),
    y2: z.number().finite().min(-50000).max(50000),
    ...stencilPrimStyle,
  }),
]);

export const canvasCustomStencilSchema = z.object({
  svgPath: z.string().min(1).max(20000).optional(),
  svgBody: z.string().min(1).max(1_000_000).optional(),
  colorMode: z.enum(["preserve", "tintable"]).optional(),
  viewBox: z.string().min(1).max(80),
  name: z.string().max(120).optional(),
  packId: z.string().max(120).optional(),
  shapeId: z.string().max(120).optional(),
  primitives: z.array(stencilPrimitiveSchema).max(250).optional(),
  anchors: z
    .array(
      z.object({
        id: z.string().max(40).optional(),
        x: z.number().finite().min(0).max(1),
        y: z.number().finite().min(0).max(1),
        side: z.enum(["top", "right", "bottom", "left"]).optional(),
        perimeter: z.boolean().optional(),
      })
    )
    .max(32)
    .optional(),
  textBox: z
    .object({
      x: z.number().finite().min(0).max(1),
      y: z.number().finite().min(0).max(1),
      w: z.number().finite().min(0.05).max(1),
      h: z.number().finite().min(0.05).max(1),
    })
    .optional(),
  keepAspect: z.boolean().optional(),
});

export const canvasDiagramSettingsSchema = z.object({
  gridEnabled: z.boolean().optional(),
  gridSize: z.number().min(8).max(100).optional(),
  gridStyle: z.enum(["dot", "line", "none"]).optional(),
  gridColor: z.string().max(60).optional(),
  backgroundColor: z.string().max(60).optional(),
  pageView: z.boolean().optional(),
  pageFormat: z.enum(["a4", "letter", "16_9", "a3"]).optional(),
  pageOrientation: z.enum(["portrait", "landscape"]).optional(),
  showRulers: z.boolean().optional(),
  showConnectionArrows: z.boolean().optional(),
  showConnectionPoints: z.boolean().optional(),
  themePreset: z.string().max(60).optional(),
  adaptiveColors: z.boolean().optional(),
  lineJumps: z.enum(["none", "arc", "gap"]).optional(),
  defaultEdgeStyle: z.enum(["bezier", "straight", "orthogonal"]).optional(),
});

export const canvasLayerSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().min(1).max(120),
  visible: z.boolean(),
  locked: z.boolean(),
  opacity: z.number().min(0.05).max(1).optional(),
  order: z.number().int(),
});

export const canvasPointSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});

export const canvasPortSchema = z.object({
  side: z.enum(["top", "right", "bottom", "left"]),
  offset: z.number().min(0).max(1).optional(),
  rowIndex: z.number().int().min(0).max(120).optional(),
});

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

export const noteAiSchema = z.object({
  action: z.enum([
    "refine",
    "summarize",
    "feynman_check",
    "generate_flashcards",
    "draft_from_unit",
    "synthesize_highlights",
    "rewrite_selection",
    "explain_selection",
    "summarize_selection",
    "expand_mermaid_node",
    "simplify_mermaid",
    "repair_mermaid",
  ]),
  documentId: z.string().min(1).nullable().optional().default(null),
  targetDocumentId: z.string().min(1).nullable().optional().default(null),
  noteId: z.string().nullable().optional().default(null),
  title: z.string().max(300).optional().default(""),
  content: noteContentSchema.optional().default(""),
  selectedText: z.string().max(40000).optional().default(""),
  mermaidCode: z.string().max(50000).optional().default(""),
  nodeLabel: z.string().max(300).optional().default(""),
  errorMessage: z.string().max(1000).optional().default(""),
  unitIndex: z.number().int().min(1).nullable().optional().default(null),
  unitLabel: z.string().max(120).optional().default(""),
  highlightColor: z
    .enum(["all", "yellow", "green", "blue", "pink", "purple"])
    .optional()
    .default("all"),
  highlightIds: z.array(z.string().min(1)).max(80).optional(),
  count: z.number().int().min(1).max(10).optional().default(4),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export const crossDocAiSchema = z
  .object({
    action: z.enum(["compare_synthesize", "interleaved_flashcards"]),
    noteIds: z.array(z.string().min(1)).max(20).optional().default([]),
    documentIds: z.array(z.string().min(1)).max(8).optional().default([]),
    focusTopic: z.string().max(400).optional().default(""),
    count: z.number().int().min(2).max(16).optional().default(8),
    locale: z.enum(["vi", "en"]).optional().default("vi"),
  })
  .refine(
    (data) => data.noteIds.length + data.documentIds.length >= 2,
    {
      message: "Select at least 2 notes or documents for cross-document AI.",
    }
  );

export const feynmanSchema = z.object({
  score: z.number().min(0).max(100).optional().default(75),
  verdict: z.string().optional().default(""),
  feedbackMarkdown: z.string().min(10),
});

export const noteCardsSchema = z.array(
  z.object({
    front: z.string().trim().min(3),
    back: z.string().trim().min(1),
    cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
  })
);

export const crossDocCardsSchema = z.array(
  z.object({
    front: z.string().trim().min(4),
    back: z.string().trim().min(1),
    cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
    documentId: z.string().min(1).optional(),
    unitIndex: z.number().int().min(1).optional().default(1),
    unitLabel: z.string().max(120).optional().default(""),
  })
);

export const canvasAiCardInputSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["text", "file", "link", "group"]),
  title: z.string().max(300).optional().default(""),
  content: z.string().max(20000).optional().default(""),
  noteId: z.string().min(1).nullable().optional(),
  documentId: z.string().min(1).nullable().optional(),
});

export const canvasAiDiagramTypeSchema = z.enum([
  "flowchart",
  "architecture",
  "uml",
  "erd",
  "mindmap",
  "swimlane",
]);

export const canvasAiSchema = z
  .object({
    action: z.enum([
      "synthesize",
      "expand",
      "generate_flashcards",
      "generate_diagram",
    ]),
    canvasTitle: z.string().max(200).optional().default("Canvas"),
    cards: z.array(canvasAiCardInputSchema).max(20).optional().default([]),
    focusPrompt: z.string().max(1000).optional().default(""),
    diagramType: canvasAiDiagramTypeSchema.optional().default("flowchart"),
    targetDocumentId: z.string().min(1).nullable().optional().default(null),
    count: z.number().int().min(2).max(12).optional().default(4),
    locale: z.enum(["vi", "en"]).optional().default("vi"),
  })
  .refine(
    (d) =>
      d.action === "generate_diagram"
        ? d.cards.length > 0 || d.focusPrompt.trim().length > 0
        : d.cards.length >= 1,
    { message: "Select at least one card or provide a diagram prompt." }
  );

export const canvasDiagramOutputSchema = z.object({
  direction: z.enum(["TB", "LR"]).optional().default("TB"),
  nodes: z
    .array(
      z.object({
        key: z.string().trim().min(1).max(60),
        label: z.string().trim().min(1).max(300),
        shape: canvasShapeTypeSchema.optional().default("rounded"),
        fill: z.string().max(40).optional(),
        stroke: z.string().max(40).optional(),
        tableRows: z.array(z.string().max(200)).max(15).optional(),
      })
    )
    .min(2)
    .max(20),
  edges: z
    .array(
      z.object({
        from: z.string().trim().min(1).max(60),
        to: z.string().trim().min(1).max(60),
        label: z.string().trim().max(100).optional().default(""),
        dashed: z.boolean().optional().default(false),
        fromArrow: canvasArrowHeadSchema.optional(),
        toArrow: canvasArrowHeadSchema.optional(),
      })
    )
    .max(40)
    .default([]),
});

export const canvasExpandOutputSchema = z.object({
  branches: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(160),
        markdown: z.string().trim().min(4).max(4000),
        edgeLabel: z.string().trim().max(80).optional().default(""),
        color: z.enum(["1", "2", "3", "4", "5", "6"]).optional(),
      })
    )
    .min(1)
    .max(6),
});

export const canvasSynthesizeOutputSchema = z.object({
  title: z.string().trim().min(1).max(160),
  markdown: z.string().trim().min(10).max(12000),
  edgeLabel: z.string().trim().max(80).optional().default(""),
});

export type CreateNoteInput = z.infer<typeof createNoteSchema>;
export type UpdateNoteInput = z.infer<typeof updateNoteSchema>;
export type CreateFolderInput = z.infer<typeof createFolderSchema>;
export type UpdateFolderInput = z.infer<typeof updateFolderSchema>;
export type DailyNoteInput = z.infer<typeof dailyNoteSchema>;
export type CreateCanvasInput = z.infer<typeof createCanvasSchema>;
export type UpdateCanvasInput = z.infer<typeof updateCanvasSchema>;
export type CanvasAiInput = z.infer<typeof canvasAiSchema>;
export type CanvasAiAction = CanvasAiInput["action"];
export type NoteAiInput = z.infer<typeof noteAiSchema>;
export type NoteAiAction =
  | "refine"
  | "summarize"
  | "feynman_check"
  | "generate_flashcards"
  | "draft_from_unit"
  | "synthesize_highlights";
export type SelectionNoteAiAction =
  | "rewrite_selection"
  | "explain_selection"
  | "summarize_selection";
export type MermaidNoteAiAction =
  | "expand_mermaid_node"
  | "simplify_mermaid"
  | "repair_mermaid";
export type CrossDocAiInput = z.infer<typeof crossDocAiSchema>;

export interface NoteAiResultState {
  action:
    | "refine"
    | "summarize"
    | "feynman_check"
    | "draft_from_unit"
    | "synthesize_highlights"
    | "rewrite_selection"
    | "explain_selection"
    | "summarize_selection";
  markdown: string;
  selectedText?: string;
  score?: number | null;
  verdict?: string;
}
