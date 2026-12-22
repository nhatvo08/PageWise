import type { CanvasArrowHead, CanvasShapeType } from "@/contracts";

export function escXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function unescXml(str: string): string {
  return str
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

export function encodeSvgBase64(svg: string): string {
  try {
    if (typeof Buffer !== "undefined") {
      return Buffer.from(svg, "utf8").toString("base64");
    }
    return btoa(unescape(encodeURIComponent(svg)));
  } catch {
    return "";
  }
}

export function decodeBase64Safe(b64: string): string {
  try {
    if (typeof Buffer !== "undefined") {
      return Buffer.from(b64, "base64").toString("utf8");
    }
    return new TextDecoder().decode(Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0)));
  } catch {
    return "";
  }
}

export function shapeToDrawioStyle(shape?: CanvasShapeType): string {
  switch (shape) {
    case "rect":
    case "uml_class":
    case "uml_interface":
    case "erd_table":
    case "erd_entity":
      return "rounded=0;whiteSpace=wrap;html=1;";
    case "ellipse":
    case "uml_usecase":
    case "erd_attribute":
      return "ellipse;whiteSpace=wrap;html=1;";
    case "diamond":
    case "erd_relationship":
    case "bpmn_gateway_xor":
    case "bpmn_gateway_and":
    case "bpmn_gateway_or":
      return "rhombus;whiteSpace=wrap;html=1;";
    case "parallelogram":
      return "shape=parallelogram;perimeter=parallelogramPerimeter;whiteSpace=wrap;html=1;";
    case "cylinder":
    case "cache":
    case "object_storage":
    case "db_replica":
      return "shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;";
    case "hexagon":
    case "k8s_pod":
    case "k8s_node":
    case "k8s_cluster":
      return "shape=hexagon;perimeter=hexagonPerimeter2;whiteSpace=wrap;html=1;";
    case "bpmn_event_start":
    case "bpmn_event_intermediate":
    case "bpmn_event_end":
      return "ellipse;whiteSpace=wrap;html=1;aspect=fixed;";
    case "bpmn_task":
    case "bpmn_subprocess":
      return "rounded=1;arcSize=16;whiteSpace=wrap;html=1;";
    case "speech_bubble":
      return "shape=callout;whiteSpace=wrap;html=1;";
    case "folder_shape":
      return "shape=folder;whiteSpace=wrap;html=1;";
    case "triangle":
    case "merge":
      return "triangle;whiteSpace=wrap;html=1;";
    case "cloud":
      return "ellipse;shape=cloud;whiteSpace=wrap;html=1;";
    case "callout":
      return "shape=callout;whiteSpace=wrap;html=1;";
    case "sticky":
    case "note_doc":
      return "shape=note;whiteSpace=wrap;html=1;";
    case "terminator":
      return "rounded=1;arcSize=50;whiteSpace=wrap;html=1;";
    case "document":
    case "multi_document":
      return "shape=document;whiteSpace=wrap;html=1;";
    case "predefined_process":
      return "shape=process;whiteSpace=wrap;html=1;";
    case "cube":
      return "shape=cube;whiteSpace=wrap;html=1;";
    case "uml_actor":
      return "shape=umlActor;verticalLabelPosition=bottom;verticalAlign=top;html=1;";
    case "swimlane_h":
    case "swimlane_v":
    case "container":
      return "swimlane;whiteSpace=wrap;html=1;";
    case "plain_text":
      return "text;html=1;strokeColor=none;fillColor=none;";
    case "rounded":
    default:
      return "rounded=1;whiteSpace=wrap;html=1;";
  }
}

export function drawioStyleToShape(style: string): CanvasShapeType {
  if (/shape=cloud/i.test(style)) return "cloud";
  if (/shape=cylinder/i.test(style)) return "cylinder";
  if (/shape=parallelogram/i.test(style)) return "parallelogram";
  if (/shape=hexagon/i.test(style)) return "hexagon";
  if (/shape=callout/i.test(style)) return "callout";
  if (/shape=note/i.test(style)) return "sticky";
  if (/shape=document/i.test(style)) return "document";
  if (/shape=process/i.test(style)) return "predefined_process";
  if (/shape=cube/i.test(style)) return "cube";
  if (/shape=folder/i.test(style)) return "folder_shape";
  if (/shape=umlActor/i.test(style)) return "uml_actor";
  if (/swimlane/i.test(style)) return "swimlane_v";
  if (/(^|;)rhombus(;|$)/i.test(style)) return "diamond";
  if (/(^|;)ellipse(;|$)/i.test(style)) return "ellipse";
  if (/(^|;)triangle(;|$)/i.test(style)) return "triangle";
  if (/(^|;)text(;|$)/i.test(style)) return "plain_text";
  if (/rounded=0/i.test(style)) return "rect";
  return "rounded";
}

export function parseStyleMap(style: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const part of style.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) {
      map[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
    }
  }
  return map;
}

export function arrowToDrawio(head?: CanvasArrowHead): string {
  switch (head) {
    case "none":
      return "none";
    case "open":
      return "open";
    case "diamond":
    case "uml_composition":
      return "diamond";
    case "diamond_open":
    case "uml_aggregation":
      return "diamondThin";
    case "circle":
    case "circle_open":
      return "oval";
    case "uml_inheritance":
      return "block";
    case "erd_one":
    case "erd_only_one":
      return "ERmandOne";
    case "erd_zero_one":
      return "ERzeroToOne";
    case "erd_many":
    case "erd_one_many":
      return "ERoneToMany";
    case "erd_zero_many":
      return "ERzeroToMany";
    case "arrow":
    default:
      return "classic";
  }
}

export function parseXmlAttrs(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(raw)) !== null) {
    attrs[m[1]] = unescXml(m[2] ?? m[3]);
  }
  return attrs;
}

export function safeNum(val: string | undefined, fallback: number): number {
  if (!val) return fallback;
  const n = Number.parseFloat(val);
  return Number.isFinite(n) ? n : fallback;
}

export function parseDrawioPort(
  px: number,
  py: number
): { side: "top" | "right" | "bottom" | "left"; offset: number } {
  const cx = Math.max(0, Math.min(1, px));
  const cy = Math.max(0, Math.min(1, py));
  const dTop = cy;
  const dBottom = 1 - cy;
  const dLeft = cx;
  const dRight = 1 - cx;
  const min = Math.min(dTop, dBottom, dLeft, dRight);
  if (min === dTop) return { side: "top", offset: cx };
  if (min === dBottom) return { side: "bottom", offset: cx };
  if (min === dLeft) return { side: "left", offset: cy };
  return { side: "right", offset: cy };
}

export function drawioArrowToHead(arrow?: string): CanvasArrowHead | undefined {
  if (!arrow) return undefined;
  switch (arrow.toLowerCase()) {
    case "none":
      return "none";
    case "open":
    case "openasync":
      return "open";
    case "diamond":
      return "diamond";
    case "diamondthin":
      return "diamond_open";
    case "oval":
      return "circle";
    case "block":
      return "uml_inheritance";
    case "ermandone":
    case "erone":
      return "erd_only_one";
    case "erzerotoone":
      return "erd_zero_one";
    case "eronetomany":
    case "ermany":
      return "erd_one_many";
    case "erzerotomany":
      return "erd_zero_many";
    case "classic":
    case "classicthin":
    default:
      return "arrow";
  }
}
