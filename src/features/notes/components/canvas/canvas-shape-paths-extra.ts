import type { CanvasShapeParams, CanvasShapeType } from "@/contracts";
import type { ShapeDetailPath } from "./canvas-shape-details";

function rr(x0: number, y0: number, x1: number, y1: number, r: number): string {
  const rad = Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2);
  return `M ${x0 + rad} ${y0} L ${x1 - rad} ${y0} Q ${x1} ${y0} ${x1} ${y0 + rad} L ${x1} ${y1 - rad} Q ${x1} ${y1} ${x1 - rad} ${y1} L ${x0 + rad} ${y1} Q ${x0} ${y1} ${x0} ${y1 - rad} L ${x0} ${y0 + rad} Q ${x0} ${y0} ${x0 + rad} ${y0} Z`;
}

function ellipsePath(cx: number, cy: number, rx: number, ry: number): string {
  return `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;
}

interface ExtraShapeGeom {
  shape: CanvasShapeType;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  bw: number;
  bh: number;
  cx: number;
  cy: number;
  radius: number;
  p: CanvasShapeParams;
}

type ExtraPathBuilder = (g: ExtraShapeGeom) => string;
type ExtraDetailBuilder = (g: ExtraShapeGeom) => ShapeDetailPath[];

function makeExtraShapeGeom(
  shape: CanvasShapeType,
  w: number,
  h: number,
  radius: number,
  params?: CanvasShapeParams
): ExtraShapeGeom {
  const pad = 2;
  const x0 = pad;
  const y0 = pad;
  const x1 = Math.max(pad + 1, w - pad);
  const y1 = Math.max(pad + 1, h - pad);
  const bw = x1 - x0;
  const bh = y1 - y0;
  return {
    shape,
    x0,
    y0,
    x1,
    y1,
    bw,
    bh,
    cx: x0 + bw / 2,
    cy: y0 + bh / 2,
    radius,
    p: params ?? {},
  };
}

const buildBpmnTaskPath: ExtraPathBuilder = ({ x0, y0, x1, y1, bh, p }) =>
  rr(x0, y0, x1, y1, p.cornerRadius ?? Math.min(14, bh * 0.2));
const buildEllipseOutline: ExtraPathBuilder = ({ cx, cy, bw, bh }) =>
  ellipsePath(cx, cy, bw / 2, bh / 2);
const buildDiamondOutline: ExtraPathBuilder = ({ x0, y0, x1, y1, cx, cy }) =>
  `M ${cx} ${y0} L ${x1} ${cy} L ${cx} ${y1} L ${x0} ${cy} Z`;
const buildHexagonOutline: ExtraPathBuilder = ({ x0, y0, x1, y1, bw, cy, p }) => {
  const inset = Math.min(bw * 0.4, bw * (p.inset ?? 0.2));
  return `M ${x0 + inset} ${y0} L ${x1 - inset} ${y0} L ${x1} ${cy} L ${x1 - inset} ${y1} L ${x0 + inset} ${y1} L ${x0} ${cy} Z`;
};
const buildRounded12Path: ExtraPathBuilder = ({ x0, y0, x1, y1, p }) =>
  rr(x0, y0, x1, y1, p.cornerRadius ?? 12);
const buildCylinderOutline: ExtraPathBuilder = ({ x0, y0, x1, y1, bw, bh, p }) => {
  const ry = Math.min(bh * 0.35, bh * (p.capDepth ?? 0.14));
  const rx = bw / 2;
  return `M ${x0} ${y0 + ry} A ${rx} ${ry} 0 0 1 ${x1} ${y0 + ry} L ${x1} ${y1 - ry} A ${rx} ${ry} 0 0 1 ${x0} ${y1 - ry} Z`;
};
const buildRounded6Path: ExtraPathBuilder = ({ x0, y0, x1, y1 }) => rr(x0, y0, x1, y1, 6);
const buildLogicAndPath: ExtraPathBuilder = ({ shape, x0, y0, y1, bw, bh }) => {
  const mx = x0 + bw * 0.5;
  const rx = shape === "logic_nand" ? bw * 0.36 : bw * 0.5;
  return `M ${x0} ${y0} L ${mx} ${y0} A ${rx} ${bh / 2} 0 0 1 ${mx} ${y1} L ${x0} ${y1} Z`;
};
const buildLogicOrPath: ExtraPathBuilder = ({ shape, x0, y0, x1, y1, bw, cx, cy }) => {
  const sx = shape === "logic_xor" ? x0 + bw * 0.1 : x0;
  const tipX = shape === "logic_nor" ? x1 - 12 : x1;
  return `M ${sx} ${y0} Q ${cx} ${y0} ${tipX} ${cy} Q ${cx} ${y1} ${sx} ${y1} Q ${sx + bw * 0.16} ${cy} ${sx} ${y0} Z`;
};

const EXTRA_PATH_BUILDERS: Partial<Record<CanvasShapeType, ExtraPathBuilder>> = {
  // BPMN 2.0
  bpmn_task: buildBpmnTaskPath,
  bpmn_subprocess: buildBpmnTaskPath,
  bpmn_event_start: buildEllipseOutline,
  bpmn_event_intermediate: buildEllipseOutline,
  bpmn_event_end: buildEllipseOutline,
  venn_circle: buildEllipseOutline,
  globe: buildEllipseOutline,
  target: buildEllipseOutline,
  bpmn_gateway_xor: buildDiamondOutline,
  bpmn_gateway_and: buildDiamondOutline,
  bpmn_gateway_or: buildDiamondOutline,
  bpmn_data_object: ({ x0, y0, x1, y1, bw, bh }) => {
    const f = Math.min(20, bw * 0.24, bh * 0.2);
    return `M ${x0} ${y0} L ${x1 - f} ${y0} L ${x1} ${y0 + f} L ${x1} ${y1} L ${x0} ${y1} Z`;
  },

  // Cloud / DevOps / K8s
  k8s_pod: buildHexagonOutline,
  k8s_node: buildHexagonOutline,
  k8s_cluster: buildHexagonOutline,
  docker: buildRounded12Path,
  cdn: buildRounded12Path,
  iam_auth: buildRounded12Path,
  monitoring: buildRounded12Path,
  webhook: buildRounded12Path,
  worker: buildRounded12Path,
  object_storage: buildCylinderOutline,
  db_replica: buildCylinderOutline,
  message_bus: ({ x0, y0, x1, y1, bh }) => rr(x0, y0, x1, y1, Math.min(24, bh * 0.35)),

  // UI / Wireframe & Study
  ui_button: ({ x0, y0, x1, y1, p }) => rr(x0, y0, x1, y1, p.cornerRadius ?? 8),
  ui_input: ({ x0, y0, x1, y1, p }) => rr(x0, y0, x1, y1, p.cornerRadius ?? 6),
  ui_card: ({ x0, y0, x1, y1, p }) => rr(x0, y0, x1, y1, p.cornerRadius ?? 10),
  ui_navbar: buildRounded6Path,
  ui_sidebar: buildRounded6Path,
  study_checklist: buildRounded6Path,
  study_comparison: buildRounded6Path,
  ui_tabs: ({ x0, y0, x1, y1, bw, bh }) => {
    const th = Math.min(26, bh * 0.24);
    return `M ${x0} ${y0 + th} L ${x0} ${y0} L ${x0 + bw * 0.34} ${y0} L ${x0 + bw * 0.34} ${y0 + th} L ${x1} ${y0 + th} L ${x1} ${y1} L ${x0} ${y1} Z`;
  },
  ui_frame_phone: ({ x0, y0, x1, y1, bw }) => rr(x0, y0, x1, y1, Math.min(26, bw * 0.16)),
  ui_frame_desktop: ({ x0, y0, x1, bh }) => rr(x0, y0, x1, y0 + bh * 0.82, 8),
  study_timeline: ({ x0, y0, x1, y1, bh }) => rr(x0, y0, x1, y1, bh / 2),
  bracket_left: ({ x0, y0, x1, y1, bh, cx, cy }) =>
    `M ${x1} ${y0} Q ${cx} ${y0} ${cx} ${y0 + bh * 0.16} L ${cx} ${cy - 10} Q ${cx} ${cy} ${x0} ${cy} Q ${cx} ${cy} ${cx} ${cy + 10} L ${cx} ${y1 - bh * 0.16} Q ${cx} ${y1} ${x1} ${y1}`,

  // Logic / Electrical
  logic_and: buildLogicAndPath,
  logic_nand: buildLogicAndPath,
  logic_or: buildLogicOrPath,
  logic_nor: buildLogicOrPath,
  logic_xor: buildLogicOrPath,
  logic_not: ({ x0, y0, x1, y1, cy }) => `M ${x0} ${y0} L ${x1 - 14} ${cy} L ${x0} ${y1} Z`,
  elec_amp: ({ x0, y0, x1, y1, cy }) => `M ${x0} ${y0} L ${x1} ${cy} L ${x0} ${y1} Z`,
  elec_switch: ({ x0, x1, bw, bh, cy }) =>
    `M ${x0} ${cy} L ${x0 + bw * 0.3} ${cy} L ${x0 + bw * 0.68} ${cy - bh * 0.28} M ${x0 + bw * 0.72} ${cy} L ${x1} ${cy}`,
  elec_resistor: ({ x0, y0, x1, y1, bw, cy }) => {
    const a = x0 + bw * 0.2;
    const seg = (bw * 0.6) / 6;
    return `M ${x0} ${cy} L ${a} ${cy} L ${a + seg * 0.5} ${y0 + 4} L ${a + seg * 1.5} ${y1 - 4} L ${a + seg * 2.5} ${y0 + 4} L ${a + seg * 3.5} ${y1 - 4} L ${a + seg * 4.5} ${y0 + 4} L ${a + seg * 5.5} ${y1 - 4} L ${a + seg * 6} ${cy} L ${x1} ${cy}`;
  },
  elec_capacitor: ({ x0, y0, x1, y1, cx, cy }) =>
    `M ${x0} ${cy} L ${cx - 8} ${cy} M ${cx - 8} ${y0 + 6} L ${cx - 8} ${y1 - 6} M ${cx + 8} ${y0 + 6} L ${cx + 8} ${y1 - 6} M ${cx + 8} ${cy} L ${x1} ${cy}`,

  // Badges / Icons / Callouts
  speech_bubble: ({ x0, y0, x1, y1, bw, bh, radius, p }) => {
    const tx = x0 + bw * (p.tailX ?? 0.28);
    const ty = y0 + bh * (p.tailY ?? 0.76);
    const tw = Math.min(22, bw * 0.14);
    const r = Math.min(radius, 18, bh * 0.28);
    return `M ${x0 + r} ${y0} L ${x1 - r} ${y0} Q ${x1} ${y0} ${x1} ${y0 + r} L ${x1} ${ty - r} Q ${x1} ${ty} ${x1 - r} ${ty} L ${tx + tw / 2} ${ty} L ${tx - 4} ${y1} L ${tx - tw / 2} ${ty} L ${x0 + r} ${ty} Q ${x0} ${ty} ${x0} ${ty - r} L ${x0} ${y0 + r} Q ${x0} ${y0} ${x0 + r} ${y0} Z`;
  },
  banner: ({ x0, y0, x1, y1, bw, cy }) => {
    const notch = Math.min(22, bw * 0.14);
    return `M ${x0} ${y0} L ${x1} ${y0} L ${x1 - notch} ${cy} L ${x1} ${y1} L ${x0} ${y1} L ${x0 + notch} ${cy} Z`;
  },
  shield: ({ x0, y0, x1, y1, bw, bh, cx }) =>
    `M ${cx} ${y0} L ${x1} ${y0 + bh * 0.18} L ${x1 - bw * 0.06} ${y0 + bh * 0.56} Q ${x1 - bw * 0.18} ${y1 - bh * 0.1} ${cx} ${y1} Q ${x0 + bw * 0.18} ${y1 - bh * 0.1} ${x0 + bw * 0.06} ${y0 + bh * 0.56} L ${x0} ${y0 + bh * 0.18} Z`,
  lock: ({ x0, y0, x1, y1, bw, bh }) => rr(x0 + bw * 0.14, y0 + bh * 0.4, x1 - bw * 0.14, y1, 10),
  key_shape: ({ x0, x1, bw, bh, cy }) => {
    const r = Math.min(bw * 0.22, bh * 0.36);
    const lx = x0 + r + 4;
    return `M ${lx + r} ${cy} A ${r} ${r} 0 1 0 ${lx - r} ${cy} A ${r} ${r} 0 1 0 ${lx + r} ${cy} M ${lx + r} ${cy} L ${x1 - 4} ${cy} L ${x1 - 4} ${cy + 14} M ${x1 - 18} ${cy} L ${x1 - 18} ${cy + 11}`;
  },
  user_group: ({ x0, y0, x1, y1, bw, bh }) =>
    rr(x0 + bw * 0.12, y0 + bh * 0.48, x1 - bw * 0.12, y1 - 4, 16),
  gear: ({ bw, bh, cx, cy }) => {
    const pts: string[] = [];
    const teeth = 8;
    const outerR = Math.min(bw, bh) / 2;
    const innerR = outerR * 0.72;
    for (let i = 0; i < teeth * 4; i++) {
      const a = (Math.PI * 2 * i) / (teeth * 4) - Math.PI / 2;
      const r = Math.floor(i / 2) % 2 === 0 ? outerR : innerR;
      pts.push(`${i === 0 ? "M" : "L"} ${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`);
    }
    return `${pts.join(" ")} Z`;
  },
  lightning: ({ x0, y0, x1, y1, bw, cx, cy }) =>
    `M ${cx + bw * 0.14} ${y0} L ${x0 + bw * 0.16} ${cy + 2} L ${cx - 2} ${cy + 2} L ${cx - bw * 0.16} ${y1} L ${x1 - bw * 0.16} ${cy - 4} L ${cx + 2} ${cy - 4} Z`,
  folder_shape: ({ x0, y0, x1, y1, bw, bh }) => {
    const tw = bw * 0.38;
    const th = Math.min(20, bh * 0.2);
    return `M ${x0} ${y0 + 6} Q ${x0} ${y0} ${x0 + 6} ${y0} L ${x0 + tw} ${y0} L ${x0 + tw + 12} ${y0 + th} L ${x1 - 6} ${y0 + th} Q ${x1} ${y0 + th} ${x1} ${y0 + th + 6} L ${x1} ${y1 - 6} Q ${x1} ${y1} ${x1 - 6} ${y1} L ${x0 + 6} ${y1} Q ${x0} ${y1} ${x0} ${y1 - 6} Z`;
  },
  trophy: ({ x0, y0, x1, bw, bh, cx }) =>
    `M ${x0 + bw * 0.2} ${y0} L ${x1 - bw * 0.2} ${y0} L ${x1 - bw * 0.28} ${y0 + bh * 0.56} Q ${cx} ${y0 + bh * 0.72} ${x0 + bw * 0.28} ${y0 + bh * 0.56} Z`,
};

export function buildExtraShapeSvgPath(
  shape: CanvasShapeType,
  w: number,
  h: number,
  radius = 12,
  params?: CanvasShapeParams
): string | null {
  const builder = EXTRA_PATH_BUILDERS[shape];
  return builder ? builder(makeExtraShapeGeom(shape, w, h, radius, params)) : null;
}

const buildCylinderDetail: ExtraDetailBuilder = ({ shape, x0, y0, x1, bw, bh, cy, p }) => {
  const ry = Math.min(bh * 0.35, bh * (p.capDepth ?? 0.14));
  const rx = bw / 2;
  return [
    { d: `M ${x0} ${y0 + ry} A ${rx} ${ry} 0 0 0 ${x1} ${y0 + ry}` },
    ...(shape === "db_replica"
      ? [{ d: `M ${x0 + 8} ${cy} L ${x1 - 8} ${cy}`, dash: "4 3", strokeOpacity: 0.6 }]
      : []),
  ];
};
const buildLogicBubbleDetail: ExtraDetailBuilder = ({ x1, cy }) => [
  { d: ellipsePath(x1 - 6, cy, 5, 5), fill: "var(--bg-elevated)" },
];
const buildK8sDotDetail: ExtraDetailBuilder = ({ y0, cx }) => [
  { d: ellipsePath(cx, y0 + 18, 8, 8), strokeOpacity: 0.45 },
];

const EXTRA_DETAIL_BUILDERS: Partial<Record<CanvasShapeType, ExtraDetailBuilder>> = {
  bpmn_subprocess: ({ y1, cx }) => [
    { d: `M ${cx - 8} ${y1 - 16} h 16 v 12 h -16 Z M ${cx} ${y1 - 13} v 6 M ${cx - 3} ${y1 - 10} h 6`, strokeWidthFactor: 0.85 },
  ],
  bpmn_event_intermediate: ({ bw, bh, cx, cy }) => [
    { d: ellipsePath(cx, cy, Math.max(4, bw / 2 - 5), Math.max(4, bh / 2 - 5)), strokeWidthFactor: 0.8 },
  ],
  bpmn_event_end: ({ bw, bh, cx, cy }) => [
    { d: ellipsePath(cx, cy, Math.max(4, bw / 2 - 1), Math.max(4, bh / 2 - 1)), strokeWidthFactor: 1.9 },
  ],
  bpmn_gateway_xor: ({ bw, bh, cx, cy }) => {
    const s = Math.min(bw, bh) * 0.2;
    return [{ d: `M ${cx - s} ${cy - s} L ${cx + s} ${cy + s} M ${cx + s} ${cy - s} L ${cx - s} ${cy + s}`, strokeWidthFactor: 1.5 }];
  },
  bpmn_gateway_and: ({ bw, bh, cx, cy }) => {
    const s = Math.min(bw, bh) * 0.22;
    return [{ d: `M ${cx} ${cy - s} L ${cx} ${cy + s} M ${cx - s} ${cy} L ${cx + s} ${cy}`, strokeWidthFactor: 1.5 }];
  },
  bpmn_gateway_or: ({ bw, bh, cx, cy }) => {
    const r = Math.min(bw, bh) * 0.22;
    return [{ d: ellipsePath(cx, cy, r, r), strokeWidthFactor: 1.6 }];
  },
  bpmn_data_object: ({ y0, x1, bw, bh }) => {
    const f = Math.min(20, bw * 0.24, bh * 0.2);
    return [{ d: `M ${x1 - f} ${y0} L ${x1 - f} ${y0 + f} L ${x1} ${y0 + f}`, strokeWidthFactor: 0.8 }];
  },
  object_storage: buildCylinderDetail,
  db_replica: buildCylinderDetail,
  ui_card: ({ x0, y0, x1, bh, p }) => {
    const bar = Math.min(p.headerSize ?? 32, bh * 0.45);
    return [{ d: `M ${x0} ${y0 + bar} L ${x1} ${y0 + bar}`, strokeOpacity: 0.55 }];
  },
  ui_tabs: ({ x0, y0, bw, bh }) => {
    const th = Math.min(26, bh * 0.24);
    return [{ d: `M ${x0 + bw * 0.34} ${y0 + th} L ${x0 + bw * 0.68} ${y0 + th} L ${x0 + bw * 0.68} ${y0 + 3}`, strokeOpacity: 0.5 }];
  },
  ui_frame_phone: ({ y0, y1, cx }) => [
    { d: `M ${cx - 18} ${y0 + 10} h 36 M ${cx - 14} ${y1 - 10} h 28`, strokeOpacity: 0.65, strokeWidthFactor: 1.2 },
  ],
  ui_frame_desktop: ({ y0, y1, bh, cx }) => [
    { d: `M ${cx - 16} ${y0 + bh * 0.82} L ${cx - 22} ${y1} L ${cx + 22} ${y1} L ${cx + 16} ${y0 + bh * 0.82}` },
  ],
  study_comparison: ({ y0, y1, cx }) => [
    { d: `M ${cx} ${y0} L ${cx} ${y1}`, strokeOpacity: 0.55, dash: "4 3" },
  ],
  logic_not: buildLogicBubbleDetail,
  logic_nand: buildLogicBubbleDetail,
  logic_nor: buildLogicBubbleDetail,
  logic_xor: ({ x0, y0, y1, bw, cy }) => [{ d: `M ${x0} ${y0} Q ${x0 + bw * 0.16} ${cy} ${x0} ${y1}` }],
  lock: ({ y0, bw, bh, cx }) => {
    const r = Math.min(bw * 0.2, 22);
    return [{ d: `M ${cx - r} ${y0 + bh * 0.4} L ${cx - r} ${y0 + r + 4} A ${r} ${r} 0 0 1 ${cx + r} ${y0 + r + 4} L ${cx + r} ${y0 + bh * 0.4}`, strokeWidthFactor: 1.4 }];
  },
  user_group: ({ y0, bw, bh, cx }) => {
    const r = Math.min(bw * 0.16, bh * 0.16, 18);
    return [{ d: ellipsePath(cx, y0 + bh * 0.28, r, r), fill: "var(--bg-elevated)" }];
  },
  gear: ({ bw, bh, cx, cy }) => {
    const r = Math.min(bw, bh) * 0.2;
    return [{ d: ellipsePath(cx, cy, r, r), fill: "var(--bg-elevated)" }];
  },
  globe: ({ x0, y0, x1, y1, bw, bh, cx, cy }) => [
    { d: `M ${x0} ${cy} L ${x1} ${cy} M ${cx} ${y0} L ${cx} ${y1}`, strokeOpacity: 0.65 },
    { d: ellipsePath(cx, cy, bw * 0.26, bh / 2), strokeOpacity: 0.65 },
  ],
  target: ({ bw, bh, cx, cy }) => [
    { d: ellipsePath(cx, cy, bw * 0.34, bh * 0.34), strokeOpacity: 0.85 },
    { d: ellipsePath(cx, cy, bw * 0.16, bh * 0.16), strokeOpacity: 0.85 },
  ],
  trophy: ({ y0, y1, bh, cx }) => [
    { d: `M ${cx} ${y0 + bh * 0.64} L ${cx} ${y1 - 8} M ${cx - 20} ${y1 - 4} L ${cx + 20} ${y1 - 4}` },
  ],
  docker: ({ x0, cy }) => [
    { d: `M ${x0 + 16} ${cy - 10} h 14 v 10 h -14 Z M ${x0 + 34} ${cy - 10} h 14 v 10 h -14 Z M ${x0 + 52} ${cy - 10} h 14 v 10 h -14 Z`, strokeOpacity: 0.55 },
  ],
  k8s_pod: buildK8sDotDetail,
  k8s_cluster: buildK8sDotDetail,
  monitoring: ({ x0, y0, x1, y1, bw, cx, cy }) => [
    { d: `M ${x0 + 12} ${y1 - 16} L ${x0 + bw * 0.32} ${cy + 6} L ${cx} ${cy - 12} L ${x1 - bw * 0.28} ${cy + 10} L ${x1 - 12} ${y0 + 18}`, strokeOpacity: 0.65 },
  ],
  cdn: ({ x0, y0, x1, y1, cx, cy }) => [
    { d: `M ${cx} ${y0 + 12} L ${cx} ${y1 - 12} M ${x0 + 16} ${cy} L ${x1 - 16} ${cy}`, strokeOpacity: 0.35, dash: "3 3" },
  ],
};

export function buildExtraShapeDetailPaths(
  shape: CanvasShapeType,
  w: number,
  h: number,
  params?: CanvasShapeParams
): ShapeDetailPath[] | null {
  const builder = EXTRA_DETAIL_BUILDERS[shape];
  return builder ? builder(makeExtraShapeGeom(shape, w, h, 12, params)) : null;
}
