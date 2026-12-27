import type { CanvasNodeStyle, CanvasShapeParams, CanvasShapeType } from "@/contracts";
import { buildExtraShapeSvgPath } from "./canvas-shape-paths-extra";

export function getShapeStrokeDash(
  dash?: CanvasNodeStyle["strokeDash"]
): string | undefined {
  if (dash === "dashed") return "8 5";
  if (dash === "dotted") return "2.5 5";
  return undefined;
}

export function getShapeTextPadding(shape?: CanvasShapeType): string {
  switch (shape) {
    case "diamond":
    case "erd_relationship":
      return "18% 20%";
    case "triangle":
      return "34% 18% 12%";
    case "merge":
      return "12% 18% 34%";
    case "cylinder":
    case "cache":
      return "24% 10% 14%";
    case "parallelogram":
    case "hexagon":
    case "trapezoid":
    case "chevron":
      return "10% 18%";
    case "ellipse":
    case "uml_usecase":
    case "erd_attribute":
      return "14% 18%";
    case "callout":
      return "10% 12% 24%";
    case "cloud":
      return "20% 16%";
    case "star":
      return "24% 24%";
    case "uml_actor":
      return "74% 6px 4px";
    case "uml_lifeline":
      return "8px 10px";
    case "uml_package":
      return "26px 12px 10px";
    case "browser":
      return "28px 10px 10px";
    case "swimlane_h":
      return "8px 12px 8px 38px";
    case "swimlane_v":
    case "container":
      return "34px 12px 10px";
    case "plain_text":
      return "4px 8px";
    default:
      return "10px 14px";
  }
}

export { buildShapeDetailPaths, type ShapeDetailPath } from "./canvas-shape-details";

interface ShapePathGeom {
  shape: CanvasShapeType;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  bw: number;
  bh: number;
  cx: number;
  cy: number;
  effRadius: number;
  p: CanvasShapeParams;
}

type ShapePathBuilder = (g: ShapePathGeom) => string;

const buildRectPath: ShapePathBuilder = ({ x0, y0, x1, y1 }) =>
  `M ${x0} ${y0} L ${x1} ${y0} L ${x1} ${y1} L ${x0} ${y1} Z`;

const buildRoundedPath: ShapePathBuilder = ({ x0, y0, x1, y1, bw, bh, effRadius }) => {
  const r = Math.min(effRadius, bw / 2, bh / 2);
  return `M ${x0 + r} ${y0} L ${x1 - r} ${y0} Q ${x1} ${y0} ${x1} ${y0 + r} L ${x1} ${y1 - r} Q ${x1} ${y1} ${x1 - r} ${y1} L ${x0 + r} ${y1} Q ${x0} ${y1} ${x0} ${y1 - r} L ${x0} ${y0 + r} Q ${x0} ${y0} ${x0 + r} ${y0} Z`;
};

const buildEllipsePath: ShapePathBuilder = ({ bw, bh, cx, cy }) => {
  const rx = bw / 2;
  const ry = bh / 2;
  return `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;
};

const buildDiamondPath: ShapePathBuilder = ({ x0, y0, x1, y1, cx, cy }) =>
  `M ${cx} ${y0} L ${x1} ${cy} L ${cx} ${y1} L ${x0} ${cy} Z`;

const buildDocumentPath: ShapePathBuilder = ({ shape, x0, y0, x1, y1, bh, p }) => {
  const wave = bh * (p.waveHeight ?? 0.14);
  const top = shape === "multi_document" ? y0 + 8 : y0;
  const right = shape === "multi_document" ? x1 - 8 : x1;
  const bottom = y1 - wave;
  return `M ${x0} ${top} L ${right} ${top} L ${right} ${bottom} Q ${x0 + (right - x0) * 0.75} ${bottom - wave} ${x0 + (right - x0) * 0.5} ${bottom} Q ${x0 + (right - x0) * 0.25} ${bottom + wave} ${x0} ${bottom} Z`;
};

const buildCylinderPath: ShapePathBuilder = ({ x0, y0, x1, y1, bw, bh, p }) => {
  const ry = Math.min(bh * 0.35, bh * (p.capDepth ?? 0.14));
  const rx = bw / 2;
  return `M ${x0} ${y0 + ry} A ${rx} ${ry} 0 0 1 ${x1} ${y0 + ry} L ${x1} ${y1 - ry} A ${rx} ${ry} 0 0 1 ${x0} ${y1 - ry} Z`;
};

const SHAPE_PATH_BUILDERS: Partial<Record<CanvasShapeType, ShapePathBuilder>> = {
  rect: buildRectPath,
  predefined_process: buildRectPath,
  internal_storage: buildRectPath,
  uml_class: buildRectPath,
  uml_interface: buildRectPath,
  erd_table: buildRectPath,
  erd_entity: buildRectPath,
  swimlane_h: buildRectPath,
  swimlane_v: buildRectPath,
  firewall: buildRectPath,

  rounded: buildRoundedPath,
  container: buildRoundedPath,
  server: buildRoundedPath,
  browser: buildRoundedPath,
  mobile: buildRoundedPath,
  api_gateway: buildRoundedPath,
  microservice: buildRoundedPath,
  load_balancer: buildRoundedPath,
  uml_component: buildRoundedPath,

  terminator: ({ x0, y0, x1, y1, bw, bh }) => {
    const r = Math.min(bh / 2, bw / 2);
    return `M ${x0 + r} ${y0} L ${x1 - r} ${y0} A ${r} ${r} 0 0 1 ${x1 - r} ${y1} L ${x0 + r} ${y1} A ${r} ${r} 0 0 1 ${x0 + r} ${y0} Z`;
  },

  ellipse: buildEllipsePath,
  uml_usecase: buildEllipsePath,
  erd_attribute: buildEllipsePath,

  diamond: buildDiamondPath,
  erd_relationship: buildDiamondPath,

  parallelogram: ({ x0, y0, x1, y1, bw, p }) => {
    const skew = Math.min(bw * 0.44, bw * (p.skew ?? 0.18));
    return `M ${x0 + skew} ${y0} L ${x1} ${y0} L ${x1 - skew} ${y1} L ${x0} ${y1} Z`;
  },
  trapezoid: ({ x0, y0, x1, y1, bw, p }) => {
    const inset = Math.min(bw * 0.44, bw * (p.inset ?? 0.18));
    return `M ${x0 + inset} ${y0} L ${x1 - inset} ${y0} L ${x1} ${y1} L ${x0} ${y1} Z`;
  },
  hexagon: ({ x0, y0, x1, y1, bw, cy, p }) => {
    const inset = Math.min(bw * 0.44, bw * (p.inset ?? 0.2));
    return `M ${x0 + inset} ${y0} L ${x1 - inset} ${y0} L ${x1} ${cy} L ${x1 - inset} ${y1} L ${x0 + inset} ${y1} L ${x0} ${cy} Z`;
  },
  pentagon: ({ x0, y0, x1, y1, bw, bh, cx }) =>
    `M ${cx} ${y0} L ${x1} ${y0 + bh * 0.38} L ${x1 - bw * 0.19} ${y1} L ${x0 + bw * 0.19} ${y1} L ${x0} ${y0 + bh * 0.38} Z`,
  octagon: ({ x0, y0, x1, y1, bw, bh, p }) => {
    const c = Math.min(bw, bh) * (p.cut ?? 0.29);
    return `M ${x0 + c} ${y0} L ${x1 - c} ${y0} L ${x1} ${y0 + c} L ${x1} ${y1 - c} L ${x1 - c} ${y1} L ${x0 + c} ${y1} L ${x0} ${y1 - c} L ${x0} ${y0 + c} Z`;
  },
  star: ({ bw, bh, cx, cy, p }) => {
    const pts: string[] = [];
    const count = Math.max(3, Math.min(12, p.points ?? 5));
    const outerR = Math.min(bw, bh) / 2;
    const innerR = outerR * (p.innerRadius ?? 0.42);
    for (let i = 0; i < count * 2; i++) {
      const angle = (Math.PI / count) * i - Math.PI / 2;
      const r = i % 2 === 0 ? outerR : innerR;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      pts.push(`${i === 0 ? "M" : "L"} ${px.toFixed(1)} ${py.toFixed(1)}`);
    }
    return `${pts.join(" ")} Z`;
  },
  triangle: ({ x0, y0, x1, y1, cx }) => `M ${cx} ${y0} L ${x1} ${y1} L ${x0} ${y1} Z`,
  merge: ({ x0, y0, x1, y1, cx }) => `M ${x0} ${y0} L ${x1} ${y0} L ${cx} ${y1} Z`,
  off_page: ({ x0, y0, x1, y1, bh, cx }) =>
    `M ${x0} ${y0} L ${x1} ${y0} L ${x1} ${y0 + bh * 0.68} L ${cx} ${y1} L ${x0} ${y0 + bh * 0.68} Z`,
  manual_input: ({ x0, y0, x1, y1, bh }) =>
    `M ${x0} ${y0 + Math.min(24, bh * 0.24)} L ${x1} ${y0} L ${x1} ${y1} L ${x0} ${y1} Z`,
  delay: ({ x0, y0, x1, y1, bw, bh }) => {
    const r = Math.min(bh / 2, bw * 0.45);
    return `M ${x0} ${y0} L ${x1 - r} ${y0} A ${r} ${bh / 2} 0 0 1 ${x1 - r} ${y1} L ${x0} ${y1} Z`;
  },
  document: buildDocumentPath,
  multi_document: buildDocumentPath,
  cube: ({ x0, y0, x1, y1, bw, bh, p }) => {
    const d = Math.min(bw, bh) * (p.depth3d ?? 0.16);
    return `M ${x0} ${y0 + d} L ${x0 + d} ${y0} L ${x1} ${y0} L ${x1} ${y1 - d} L ${x1 - d} ${y1} L ${x0} ${y1} Z`;
  },
  note_doc: ({ x0, y0, x1, y1, bw, bh, p }) => {
    const fold = Math.min(bw, bh) * (p.foldSize ?? 0.16);
    return `M ${x0} ${y0} L ${x1 - fold} ${y0} L ${x1} ${y0 + fold} L ${x1} ${y1} L ${x0} ${y1} Z`;
  },
  sticky: ({ x0, y0, x1, y1, bw, bh, p }) => {
    const fold = Math.min(bw, bh) * (p.foldSize ?? 0.16);
    return `M ${x0} ${y0} L ${x1} ${y0} L ${x1} ${y1 - fold} L ${x1 - fold} ${y1} L ${x0} ${y1} Z`;
  },
  callout: ({ x0, y0, x1, y1, bw, bh, effRadius, p }) => {
    const r = Math.min(effRadius, 16, bw / 5, bh / 5);
    const bodyB = y0 + bh * (p.tailY ?? 0.78);
    const tx = x0 + bw * (p.tailX ?? 0.28);
    const tw = Math.min(22, bw * (p.tailWidth ?? 0.12));
    return `M ${x0 + r} ${y0} L ${x1 - r} ${y0} Q ${x1} ${y0} ${x1} ${y0 + r} L ${x1} ${bodyB - r} Q ${x1} ${bodyB} ${x1 - r} ${bodyB} L ${tx + tw / 2} ${bodyB} L ${tx} ${y1} L ${tx - tw / 2} ${bodyB} L ${x0 + r} ${bodyB} Q ${x0} ${bodyB} ${x0} ${bodyB - r} L ${x0} ${y0 + r} Q ${x0} ${y0} ${x0 + r} ${y0} Z`;
  },
  cylinder: buildCylinderPath,
  cache: buildCylinderPath,
  queue: ({ x0, y0, x1, y1, bw, bh }) => {
    const rx = Math.min(16, bw * 0.12);
    const ry = bh / 2;
    return `M ${x0 + rx} ${y0} L ${x1 - rx} ${y0} A ${rx} ${ry} 0 0 1 ${x1 - rx} ${y1} L ${x0 + rx} ${y1} A ${rx} ${ry} 0 0 1 ${x0 + rx} ${y0} Z`;
  },
  cloud: ({ x0, y0, x1, y1, bw, bh }) =>
    [
      `M ${x0 + bw * 0.25} ${y0 + bh * 0.72}`,
      `C ${x0} ${y0 + bh * 0.72} ${x0} ${y0 + bh * 0.34} ${x0 + bw * 0.22} ${y0 + bh * 0.32}`,
      `C ${x0 + bw * 0.26} ${y0 + bh * 0.04} ${x0 + bw * 0.56} ${y0 + bh * 0.04} ${x0 + bw * 0.62} ${y0 + bh * 0.22}`,
      `C ${x0 + bw * 0.84} ${y0 + bh * 0.12} ${x1} ${y0 + bh * 0.34} ${x0 + bw * 0.9} ${y0 + bh * 0.52}`,
      `C ${x1} ${y0 + bh * 0.72} ${x0 + bw * 0.82} ${y1} ${x0 + bw * 0.64} ${y0 + bh * 0.88}`,
      `C ${x0 + bw * 0.52} ${y1} ${x0 + bw * 0.32} ${y0 + bh * 0.96} ${x0 + bw * 0.25} ${y0 + bh * 0.72}`,
      "Z",
    ].join(" "),
  uml_package: ({ x0, y0, x1, y1, bw, bh }) => {
    const tabW = Math.min(bw * 0.42, 90);
    const tabH = Math.min(bh * 0.18, 22);
    return `M ${x0} ${y0} L ${x0 + tabW} ${y0} L ${x0 + tabW + 8} ${y0 + tabH} L ${x1} ${y0 + tabH} L ${x1} ${y1} L ${x0} ${y1} Z`;
  },
  uml_lifeline: ({ x0, y0, x1, bh }) => {
    const headH = Math.min(44, bh * 0.24);
    return `M ${x0} ${y0} L ${x1} ${y0} L ${x1} ${y0 + headH} L ${x0} ${y0 + headH} Z`;
  },
  uml_actor: ({ y0, bw, bh, cx }) => {
    const headR = Math.min(bw * 0.16, bh * 0.11, 16);
    const headCy = y0 + headR + 4;
    return `M ${cx - headR} ${headCy} A ${headR} ${headR} 0 1 0 ${cx + headR} ${headCy} A ${headR} ${headR} 0 1 0 ${cx - headR} ${headCy} Z`;
  },
  client: ({ x0, y0, x1, bh }) => {
    const screenH = bh * 0.72;
    const r = 6;
    return `M ${x0 + r} ${y0} L ${x1 - r} ${y0} Q ${x1} ${y0} ${x1} ${y0 + r} L ${x1} ${y0 + screenH - r} Q ${x1} ${y0 + screenH} ${x1 - r} ${y0 + screenH} L ${x0 + r} ${y0 + screenH} Q ${x0} ${y0 + screenH} ${x0} ${y0 + screenH - r} L ${x0} ${y0 + r} Q ${x0} ${y0} ${x0 + r} ${y0} Z`;
  },
  arrow_right: ({ x0, y0, x1, y1, bw, bh, cy, p }) => {
    const head = bw * (p.headLength ?? 0.32);
    const shaft = bh * ((1 - (p.shaftWidth ?? 0.48)) / 2);
    return `M ${x0} ${y0 + shaft} L ${x1 - head} ${y0 + shaft} L ${x1 - head} ${y0} L ${x1} ${cy} L ${x1 - head} ${y1} L ${x1 - head} ${y1 - shaft} L ${x0} ${y1 - shaft} Z`;
  },
  arrow_left: ({ x0, y0, x1, y1, bw, bh, cy, p }) => {
    const head = bw * (p.headLength ?? 0.32);
    const shaft = bh * ((1 - (p.shaftWidth ?? 0.48)) / 2);
    return `M ${x0} ${cy} L ${x0 + head} ${y0} L ${x0 + head} ${y0 + shaft} L ${x1} ${y0 + shaft} L ${x1} ${y1 - shaft} L ${x0 + head} ${y1 - shaft} L ${x0 + head} ${y1} Z`;
  },
  arrow_up: ({ x0, y0, x1, y1, bw, bh, cx, p }) => {
    const head = bh * (p.headLength ?? 0.32);
    const shaft = bw * ((1 - (p.shaftWidth ?? 0.48)) / 2);
    return `M ${cx} ${y0} L ${x1} ${y0 + head} L ${x1 - shaft} ${y0 + head} L ${x1 - shaft} ${y1} L ${x0 + shaft} ${y1} L ${x0 + shaft} ${y0 + head} L ${x0} ${y0 + head} Z`;
  },
  arrow_down: ({ x0, y0, x1, y1, bw, bh, cx, p }) => {
    const head = bh * (p.headLength ?? 0.32);
    const shaft = bw * ((1 - (p.shaftWidth ?? 0.48)) / 2);
    return `M ${x0 + shaft} ${y0} L ${x1 - shaft} ${y0} L ${x1 - shaft} ${y1 - head} L ${x1} ${y1 - head} L ${cx} ${y1} L ${x0} ${y1 - head} L ${x0 + shaft} ${y1 - head} Z`;
  },
  arrow_double: ({ x0, y0, x1, y1, bw, bh, cy, p }) => {
    const head = bw * (p.headLength ?? 0.22);
    const shaft = bh * ((1 - (p.shaftWidth ?? 0.48)) / 2);
    return `M ${x0} ${cy} L ${x0 + head} ${y0} L ${x0 + head} ${y0 + shaft} L ${x1 - head} ${y0 + shaft} L ${x1 - head} ${y0} L ${x1} ${cy} L ${x1 - head} ${y1} L ${x1 - head} ${y1 - shaft} L ${x0 + head} ${y1 - shaft} L ${x0 + head} ${y1} Z`;
  },
  chevron: ({ x0, y0, x1, y1, bw, cy, p }) => {
    const tip = bw * (p.headLength ?? 0.2);
    return `M ${x0} ${y0} L ${x1 - tip} ${y0} L ${x1} ${cy} L ${x1 - tip} ${y1} L ${x0} ${y1} L ${x0 + tip} ${cy} Z`;
  },
  plain_text: () => "",
};

/**
 * Primary outline SVG path `d` for all draw.io shapes within `0..w` x `0..h`.
 * Used identically by live React rendering, SVG export, and PNG/PDF export.
 */
export function buildShapeSvgPath(
  shape: CanvasShapeType,
  w: number,
  h: number,
  radius = 12,
  params?: CanvasShapeParams
): string {
  const pad = 2;
  const x0 = pad;
  const y0 = pad;
  const x1 = Math.max(pad + 1, w - pad);
  const y1 = Math.max(pad + 1, h - pad);
  const bw = x1 - x0;
  const bh = y1 - y0;
  const p = params ?? {};
  const effRadius = p.cornerRadius ?? radius;
  const builder = SHAPE_PATH_BUILDERS[shape];
  if (builder) {
    return builder({
      shape,
      x0,
      y0,
      x1,
      y1,
      bw,
      bh,
      cx: x0 + bw / 2,
      cy: y0 + bh / 2,
      effRadius,
      p,
    });
  }
  return buildExtraShapeSvgPath(shape, w, h, effRadius, p) ?? "";
}
