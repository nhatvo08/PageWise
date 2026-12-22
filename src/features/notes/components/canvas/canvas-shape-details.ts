import type { CanvasShapeParams, CanvasShapeType } from "@/contracts";
import { buildExtraShapeDetailPaths } from "./canvas-shape-paths-extra";

export interface ShapeDetailPath {
  d: string;
  fill?: string;
  dash?: string;
  strokeOpacity?: number;
  strokeWidthFactor?: number;
}

/**
 * Secondary detail paths (dividers, folds, cylinder caps, UML actor limbs, server lines, etc.)
 */
export function buildShapeDetailPaths(
  shape: CanvasShapeType,
  w: number,
  h: number,
  params?: CanvasShapeParams
): ShapeDetailPath[] {
  const pad = 2;
  const x0 = pad;
  const y0 = pad;
  const x1 = Math.max(pad + 1, w - pad);
  const y1 = Math.max(pad + 1, h - pad);
  const bw = x1 - x0;
  const bh = y1 - y0;
  const cx = x0 + bw / 2;
  const p = params ?? {};

  switch (shape) {
    case "cylinder":
    case "cache": {
      const ry = Math.min(bh * 0.35, bh * (p.capDepth ?? 0.14));
      const rx = bw / 2;
      const paths: ShapeDetailPath[] = [
        { d: `M ${x0} ${y0 + ry} A ${rx} ${ry} 0 0 0 ${x1} ${y0 + ry}` },
      ];
      if (shape === "cache") {
        paths.push({
          d: `M ${x0} ${y0 + ry * 2.1} A ${rx} ${ry * 0.85} 0 0 0 ${x1} ${y0 + ry * 2.1}`,
          strokeOpacity: 0.65,
        });
      }
      return paths;
    }
    case "queue": {
      const rx = Math.min(16, bw * 0.12);
      const ry = bh / 2;
      return [{ d: `M ${x1 - rx} ${y0} A ${rx} ${ry} 0 0 0 ${x1 - rx} ${y1}` }];
    }
    case "sticky": {
      const fold = Math.min(bw, bh) * (p.foldSize ?? 0.16);
      return [{ d: `M ${x1 - fold} ${y1} L ${x1 - fold} ${y1 - fold} L ${x1} ${y1 - fold}`, fill: "rgba(0,0,0,0.08)", strokeWidthFactor: 0.75 }];
    }
    case "note_doc": {
      const fold = Math.min(bw, bh) * (p.foldSize ?? 0.16);
      return [{ d: `M ${x1 - fold} ${y0} L ${x1 - fold} ${y0 + fold} L ${x1} ${y0 + fold}`, fill: "rgba(0,0,0,0.08)", strokeWidthFactor: 0.8 }];
    }
    case "cube": {
      const d = Math.min(bw, bh) * (p.depth3d ?? 0.16);
      return [{ d: `M ${x0} ${y0 + d} L ${x1 - d} ${y0 + d} L ${x1} ${y0} M ${x1 - d} ${y0 + d} L ${x1 - d} ${y1}`, strokeWidthFactor: 0.85 }];
    }
    case "predefined_process": {
      const inset = Math.min(16, bw * 0.1);
      return [{ d: `M ${x0 + inset} ${y0} L ${x0 + inset} ${y1} M ${x1 - inset} ${y0} L ${x1 - inset} ${y1}` }];
    }
    case "internal_storage": {
      const ix = Math.min(20, bw * 0.14);
      const iy = Math.min(20, bh * 0.18);
      return [{ d: `M ${x0 + ix} ${y0} L ${x0 + ix} ${y1} M ${x0} ${y0 + iy} L ${x1} ${y0 + iy}` }];
    }
    case "multi_document":
      return [{ d: `M ${x0 + 4} ${y0 + 8} L ${x0 + 4} ${y0 + 4} L ${x1 - 4} ${y0 + 4} L ${x1 - 4} ${y1 - 22} M ${x0 + 8} ${y0 + 4} L ${x0 + 8} ${y0} L ${x1} ${y0} L ${x1} ${y1 - 26}`, strokeWidthFactor: 0.85 }];
    case "uml_actor": {
      const headR = Math.min(bw * 0.16, bh * 0.11, 16);
      const neckY = y0 + headR * 2 + 4;
      const shoulderY = neckY + bh * 0.08;
      const hipY = neckY + bh * 0.34;
      const footY = y0 + bh * 0.72;
      const armSpan = Math.min(bw * 0.32, 34);
      const legSpan = Math.min(bw * 0.24, 24);
      return [{ d: `M ${cx} ${neckY} L ${cx} ${hipY} M ${cx - armSpan} ${shoulderY} L ${cx + armSpan} ${shoulderY} M ${cx} ${hipY} L ${cx - legSpan} ${footY} M ${cx} ${hipY} L ${cx + legSpan} ${footY}` }];
    }
    case "uml_lifeline": {
      const headH = Math.min(44, bh * 0.24);
      return [{ d: `M ${cx} ${y0 + headH} L ${cx} ${y1}`, dash: "6 5" }];
    }
    case "uml_component": {
      const bx = x0 - 6;
      return [{ d: `M ${bx} ${y0 + 16} h 14 v 9 h -14 Z M ${bx} ${y0 + 32} h 14 v 9 h -14 Z`, fill: "var(--bg-elevated)" }];
    }
    case "uml_package": {
      const tabH = Math.min(bh * 0.18, 22);
      return [{ d: `M ${x0} ${y0 + tabH} L ${x1} ${y0 + tabH}`, strokeOpacity: 0.55 }];
    }
    case "swimlane_h": {
      const bar = Math.min(p.headerSize ?? Math.min(34, bw * 0.16), Math.max(40, bw * 0.45));
      return [{ d: `M ${x0} ${y0} L ${x0 + bar} ${y0} L ${x0 + bar} ${y1} L ${x0} ${y1} Z`, fill: "rgba(99, 102, 241, 0.08)" }];
    }
    case "swimlane_v":
    case "container": {
      const bar = Math.min(p.headerSize ?? Math.min(30, bh * 0.2), Math.max(36, bh * 0.45));
      return [{ d: `M ${x0} ${y0} L ${x1} ${y0} L ${x1} ${y0 + bar} L ${x0} ${y0 + bar} Z`, fill: "rgba(99, 102, 241, 0.08)" }];
    }
    case "browser": {
      const bar = Math.min(p.headerSize ?? Math.min(24, bh * 0.22), Math.max(32, bh * 0.45));
      return [
        { d: `M ${x0} ${y0 + bar} L ${x1} ${y0 + bar}` },
        { d: `M ${x0 + 10} ${y0 + bar / 2} h 4 M ${x0 + 19} ${y0 + bar / 2} h 4 M ${x0 + 28} ${y0 + bar / 2} h 4`, strokeWidthFactor: 1.3 },
      ];
    }
    case "server": {
      const yA = y0 + bh * 0.34;
      const yB = y0 + bh * 0.67;
      return [
        { d: `M ${x0} ${yA} L ${x1} ${yA} M ${x0} ${yB} L ${x1} ${yB}`, strokeOpacity: 0.65 },
        { d: `M ${x0 + 12} ${y0 + bh * 0.17} h 14 M ${x0 + 12} ${y0 + bh * 0.5} h 14 M ${x0 + 12} ${y0 + bh * 0.83} h 14`, strokeWidthFactor: 1.1 },
      ];
    }
    case "client": {
      const screenH = bh * 0.72;
      const standW = Math.min(28, bw * 0.22);
      const baseW = Math.min(64, bw * 0.5);
      return [{ d: `M ${cx - standW / 2} ${y0 + screenH} L ${cx - standW / 2} ${y1 - 6} L ${cx - baseW / 2} ${y1} L ${cx + baseW / 2} ${y1} L ${cx + standW / 2} ${y1 - 6} L ${cx + standW / 2} ${y0 + screenH}` }];
    }
    case "mobile":
      return [{ d: `M ${cx - 12} ${y0 + 10} L ${cx + 12} ${y0 + 10} M ${cx - 10} ${y1 - 9} L ${cx + 10} ${y1 - 9}`, strokeOpacity: 0.65 }];
    case "firewall": {
      const r1 = y0 + bh * 0.33;
      const r2 = y0 + bh * 0.66;
      return [{ d: `M ${x0} ${r1} L ${x1} ${r1} M ${x0} ${r2} L ${x1} ${r2} M ${cx} ${y0} L ${cx} ${r1} M ${x0 + bw * 0.3} ${r1} L ${x0 + bw * 0.3} ${r2} M ${x0 + bw * 0.7} ${r1} L ${x0 + bw * 0.7} ${r2} M ${cx} ${r2} L ${cx} ${y1}`, strokeOpacity: 0.45, strokeWidthFactor: 0.75 }];
    }
    default:
      return buildExtraShapeDetailPaths(shape, w, h, p) ?? [];
  }
}

export function buildCylinderTopEllipse(w: number, h: number): {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
} {
  const pad = 2;
  const bw = Math.max(1, w - pad * 2);
  const bh = Math.max(1, h - pad * 2);
  const ry = Math.min(18, bh * 0.14);
  return { cx: pad + bw / 2, cy: pad + ry, rx: bw / 2, ry };
}
