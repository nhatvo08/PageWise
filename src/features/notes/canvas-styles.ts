import { z } from "zod";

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
