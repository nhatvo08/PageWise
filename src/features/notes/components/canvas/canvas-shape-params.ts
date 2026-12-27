import type { CanvasShapeParams, CanvasShapeType } from "@/contracts";

export interface ShapeControlHandle {
  id: string;
  label: string;
  /** Local unrotated coordinates relative to node top-left */
  lx: number;
  ly: number;
  cursor: "ew-resize" | "ns-resize" | "move";
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

interface ShapeHandleContext {
  shape: CanvasShapeType;
  w: number;
  h: number;
  pad: number;
  bw: number;
  bh: number;
  p: CanvasShapeParams;
  borderRadius: number;
}

type ShapeHandleBuilder = (c: ShapeHandleContext) => ShapeControlHandle[];

const buildCornerRadiusHandle: ShapeHandleBuilder = ({ pad, bw, bh, p, borderRadius }) => {
  const r = clamp(p.cornerRadius ?? borderRadius, 0, Math.min(bw, bh) / 2);
  return [{ id: "cornerRadius", label: "Corner radius", lx: pad + r, ly: pad + 6, cursor: "ew-resize" }];
};

const buildInsetHandle: ShapeHandleBuilder = ({ shape, pad, bw, p }) => {
  const inset = clamp(p.inset ?? (shape === "trapezoid" ? 0.18 : 0.2), 0.04, 0.42);
  return [{ id: "inset", label: "Inset", lx: pad + bw * inset, ly: pad + 2, cursor: "ew-resize" }];
};

const buildCapDepthHandle: ShapeHandleBuilder = ({ pad, bw, bh, p }) => {
  const cap = clamp(p.capDepth ?? 0.14, 0.06, 0.35);
  return [{ id: "capDepth", label: "Cap depth", lx: pad + bw / 2, ly: pad + bh * cap, cursor: "ns-resize" }];
};

const buildFoldHandle: ShapeHandleBuilder = ({ shape, pad, bw, bh, p }) => {
  const fold = clamp(p.foldSize ?? 0.16, 0.06, 0.36);
  const px = Math.min(bw, bh) * fold;
  const ly = shape === "sticky" ? pad + bh - px : pad + px;
  return [{ id: "foldSize", label: "Fold size", lx: pad + bw - px, ly, cursor: "move" }];
};

const buildWaveHandle: ShapeHandleBuilder = ({ pad, bw, bh, p }) => {
  const wave = clamp(p.waveHeight ?? 0.14, 0.04, 0.28);
  return [{ id: "waveHeight", label: "Wave height", lx: pad + bw * 0.75, ly: pad + bh - bh * wave, cursor: "ns-resize" }];
};

const buildCalloutHandles: ShapeHandleBuilder = ({ pad, bw, bh, p }) => {
  const tx = clamp(p.tailX ?? 0.28, 0.1, 0.9);
  const ty = clamp(p.tailY ?? 0.74, 0.55, 0.9);
  return [
    { id: "tail", label: "Tail tip", lx: pad + bw * tx, ly: pad + bh, cursor: "ew-resize" },
    { id: "tailBase", label: "Body height", lx: pad + bw * 0.85, ly: pad + bh * ty, cursor: "ns-resize" },
  ];
};

const buildHorizontalArrowHandle: ShapeHandleBuilder = ({ shape, pad, bw, bh, p }) => {
  const hl = clamp(p.headLength ?? (shape === "arrow_double" ? 0.22 : 0.32), 0.15, 0.7);
  const sw = clamp(p.shaftWidth ?? 0.48, 0.2, 0.85);
  const hx = shape === "arrow_left" ? pad + bw * hl : pad + bw * (1 - hl);
  return [{ id: "headLength", label: "Head length", lx: hx, ly: pad + bh * ((1 - sw) / 2), cursor: "move" }];
};

const buildVerticalArrowHandle: ShapeHandleBuilder = ({ shape, pad, bw, bh, p }) => {
  const hl = clamp(p.headLength ?? 0.32, 0.15, 0.7);
  const sw = clamp(p.shaftWidth ?? 0.48, 0.2, 0.85);
  const hy = shape === "arrow_up" ? pad + bh * hl : pad + bh * (1 - hl);
  return [{ id: "headLength", label: "Head length", lx: pad + bw * ((1 - sw) / 2), ly: hy, cursor: "move" }];
};

const buildVerticalHeaderHandle: ShapeHandleBuilder = ({ shape, w, pad, bh, p }) => {
  const def = shape === "browser" ? 24 : 30;
  const hdr = clamp(p.headerSize ?? Math.min(def, bh * 0.22), 20, Math.max(36, bh * 0.45));
  return [{ id: "headerSize", label: "Header height", lx: w / 2, ly: pad + hdr, cursor: "ns-resize" }];
};

const SHAPE_HANDLE_BUILDERS: Partial<Record<CanvasShapeType, ShapeHandleBuilder>> = {
  rounded: buildCornerRadiusHandle,
  ui_button: buildCornerRadiusHandle,
  ui_input: buildCornerRadiusHandle,
  bpmn_task: buildCornerRadiusHandle,
  bpmn_subprocess: buildCornerRadiusHandle,
  ui_card: ({ w, pad, bw, bh, p }) => {
    const r = clamp(p.cornerRadius ?? 10, 0, Math.min(bw, bh) / 2);
    const hdr = clamp(p.headerSize ?? Math.min(32, bh * 0.24), 20, Math.max(36, bh * 0.45));
    return [
      { id: "cornerRadius", label: "Corner radius", lx: pad + r, ly: pad + 6, cursor: "ew-resize" },
      { id: "headerSize", label: "Header height", lx: w / 2, ly: pad + hdr, cursor: "ns-resize" },
    ];
  },
  parallelogram: ({ pad, bw, p }) => {
    const skew = clamp(p.skew ?? 0.18, 0.02, 0.42);
    return [{ id: "skew", label: "Skew", lx: pad + bw * skew, ly: pad + 2, cursor: "ew-resize" }];
  },
  trapezoid: buildInsetHandle,
  hexagon: buildInsetHandle,
  k8s_pod: buildInsetHandle,
  k8s_node: buildInsetHandle,
  k8s_cluster: buildInsetHandle,
  octagon: ({ pad, bw, bh, p }) => {
    const cut = clamp(p.cut ?? 0.29, 0.05, 0.45);
    return [{ id: "cut", label: "Corner cut", lx: pad + Math.min(bw, bh) * cut, ly: pad + 2, cursor: "ew-resize" }];
  },
  cylinder: buildCapDepthHandle,
  cache: buildCapDepthHandle,
  db_replica: buildCapDepthHandle,
  cube: ({ pad, bw, bh, p }) => {
    const d = clamp(p.depth3d ?? 0.16, 0.06, 0.36);
    const px = Math.min(bw, bh) * d;
    return [{ id: "depth3d", label: "3D depth", lx: pad + px, ly: pad + px, cursor: "move" }];
  },
  note_doc: buildFoldHandle,
  sticky: buildFoldHandle,
  document: buildWaveHandle,
  multi_document: buildWaveHandle,
  star: ({ w, h, bw, bh, p }) => {
    const inner = clamp(p.innerRadius ?? 0.42, 0.15, 0.85);
    const outerR = Math.min(bw, bh) / 2;
    const angle = -Math.PI / 2 + Math.PI / (p.points ?? 5);
    return [
      {
        id: "innerRadius",
        label: "Inner radius",
        lx: w / 2 + Math.cos(angle) * outerR * inner,
        ly: h / 2 + Math.sin(angle) * outerR * inner,
        cursor: "move",
      },
    ];
  },
  callout: buildCalloutHandles,
  speech_bubble: buildCalloutHandles,
  arrow_right: buildHorizontalArrowHandle,
  arrow_left: buildHorizontalArrowHandle,
  arrow_double: buildHorizontalArrowHandle,
  arrow_up: buildVerticalArrowHandle,
  arrow_down: buildVerticalArrowHandle,
  chevron: ({ h, pad, bw, p }) => {
    const hl = clamp(p.headLength ?? 0.2, 0.08, 0.45);
    return [{ id: "headLength", label: "Tip length", lx: pad + bw * hl, ly: h / 2, cursor: "ew-resize" }];
  },
  swimlane_h: ({ h, pad, bw, p }) => {
    const hdr = clamp(p.headerSize ?? Math.min(34, bw * 0.16), 20, Math.max(40, bw * 0.45));
    return [{ id: "headerSize", label: "Header width", lx: pad + hdr, ly: h / 2, cursor: "ew-resize" }];
  },
  swimlane_v: buildVerticalHeaderHandle,
  container: buildVerticalHeaderHandle,
  browser: buildVerticalHeaderHandle,
  ui_navbar: buildVerticalHeaderHandle,
};

export function getShapeControlHandles(
  shape: CanvasShapeType | undefined,
  w: number,
  h: number,
  params?: CanvasShapeParams,
  borderRadius = 12
): ShapeControlHandle[] {
  if (!shape) return [];
  const builder = SHAPE_HANDLE_BUILDERS[shape];
  if (!builder) return [];
  const pad = 2;
  return builder({
    shape,
    w,
    h,
    pad,
    bw: Math.max(10, w - pad * 2),
    bh: Math.max(10, h - pad * 2),
    p: params ?? {},
    borderRadius,
  });
}

export function applyShapeControlDrag(
  shape: CanvasShapeType,
  handleId: string,
  lx: number,
  ly: number,
  w: number,
  h: number,
  current?: CanvasShapeParams
): Partial<CanvasShapeParams> {
  const pad = 2;
  const bw = Math.max(10, w - pad * 2);
  const bh = Math.max(10, h - pad * 2);
  const rx = lx - pad;
  const ry = ly - pad;

  switch (handleId) {
    case "cornerRadius":
      return { cornerRadius: Math.round(clamp(rx, 0, Math.min(bw, bh) / 2)) };
    case "skew":
      return { skew: Number(clamp(rx / bw, 0.02, 0.42).toFixed(3)) };
    case "inset":
      return { inset: Number(clamp(rx / bw, 0.04, 0.42).toFixed(3)) };
    case "cut":
      return { cut: Number(clamp(rx / Math.min(bw, bh), 0.05, 0.45).toFixed(3)) };
    case "capDepth":
      return { capDepth: Number(clamp(ry / bh, 0.06, 0.35).toFixed(3)) };
    case "depth3d": {
      const ratio = Math.max(rx, ry) / Math.min(bw, bh);
      return { depth3d: Number(clamp(ratio, 0.06, 0.36).toFixed(3)) };
    }
    case "foldSize": {
      const dx = bw - rx;
      const dy = shape === "sticky" ? bh - ry : ry;
      const ratio = Math.max(dx, dy) / Math.min(bw, bh);
      return { foldSize: Number(clamp(ratio, 0.06, 0.36).toFixed(3)) };
    }
    case "waveHeight":
      return { waveHeight: Number(clamp((bh - ry) / bh, 0.04, 0.28).toFixed(3)) };
    case "innerRadius": {
      const dist = Math.hypot(lx - w / 2, ly - h / 2);
      const outerR = Math.min(bw, bh) / 2;
      return { innerRadius: Number(clamp(dist / Math.max(1, outerR), 0.15, 0.85).toFixed(3)) };
    }
    case "tail":
      return { tailX: Number(clamp(rx / bw, 0.1, 0.9).toFixed(3)) };
    case "tailBase":
      return { tailY: Number(clamp(ry / bh, 0.55, 0.9).toFixed(3)) };
    case "headLength": {
      if (shape === "chevron") {
        return { headLength: Number(clamp(rx / bw, 0.08, 0.45).toFixed(3)) };
      }
      if (shape === "arrow_up" || shape === "arrow_down") {
        const hl = shape === "arrow_up" ? ry / bh : (bh - ry) / bh;
        const sw = 1 - (rx / bw) * 2;
        return {
          headLength: Number(clamp(hl, 0.15, 0.7).toFixed(3)),
          shaftWidth: Number(clamp(sw, 0.2, 0.85).toFixed(3)),
        };
      }
      const hl = shape === "arrow_left" ? rx / bw : (bw - rx) / bw;
      const sw = 1 - (ry / bh) * 2;
      return {
        headLength: Number(clamp(hl, 0.15, 0.7).toFixed(3)),
        shaftWidth: Number(clamp(sw, 0.2, 0.85).toFixed(3)),
      };
    }
    case "headerSize": {
      const max = shape === "swimlane_h" ? Math.max(40, bw * 0.45) : Math.max(36, bh * 0.45);
      const val = shape === "swimlane_h" ? rx : ry;
      return { headerSize: Math.round(clamp(val, 20, max)) };
    }
    default:
      return current ?? {};
  }
}
