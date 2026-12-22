import { resolveShapeDefinition, textBoxToCssPadding } from "@/core/shapes";
import type { CanvasNodeStyle, CanvasShapeType } from "@/contracts";
import {
  CANVAS_SHAPE_CATALOG_EXTRA,
  CANVAS_SHAPE_CATEGORIES_EXTRA,
} from "./canvas-shape-catalog-extra";

export type CanvasShapeCategory =
  | "basic"
  | "flowchart"
  | "uml"
  | "erd"
  | "swimlane"
  | "architecture"
  | "arrows_notes"
  | "bpmn"
  | "cloud_devops"
  | "ui_study"
  | "logic_elec"
  | "badges_icons";

export interface CanvasShapeMeta {
  type: CanvasShapeType;
  labelVi: string;
  labelEn: string;
  defaultW: number;
  defaultH: number;
  category: CanvasShapeCategory;
  defaultText?: string;
  defaultTableRows?: string[];
  defaultStyle?: Partial<CanvasNodeStyle>;
}

export const CANVAS_SHAPE_CATEGORIES: Array<{
  key: CanvasShapeCategory;
  labelVi: string;
  labelEn: string;
}> = [
  { key: "basic", labelVi: "Cơ bản", labelEn: "General" },
  { key: "flowchart", labelVi: "Lưu đồ (Flowchart)", labelEn: "Flowchart" },
  { key: "uml", labelVi: "UML", labelEn: "UML" },
  { key: "erd", labelVi: "ERD / Cơ sở dữ liệu", labelEn: "Entity Relation" },
  { key: "swimlane", labelVi: "Swimlane & Vùng chứa", labelEn: "Swimlanes" },
  { key: "architecture", labelVi: "Kiến trúc & Mạng", labelEn: "Architecture & Cloud" },
  { key: "arrows_notes", labelVi: "Mũi tên & Chú thích", labelEn: "Arrows & Notes" },
  ...CANVAS_SHAPE_CATEGORIES_EXTRA,
];

export const CANVAS_SHAPE_CATALOG: CanvasShapeMeta[] = [
  // Basic / General
  { type: "rect", labelVi: "Chữ nhật", labelEn: "Rectangle", defaultW: 200, defaultH: 100, category: "basic" },
  { type: "rounded", labelVi: "Bo góc", labelEn: "Rounded", defaultW: 200, defaultH: 100, category: "basic" },
  { type: "ellipse", labelVi: "Oval / Tròn", labelEn: "Ellipse", defaultW: 180, defaultH: 110, category: "basic" },
  { type: "triangle", labelVi: "Tam giác", labelEn: "Triangle", defaultW: 160, defaultH: 130, category: "basic" },
  { type: "hexagon", labelVi: "Lục giác", labelEn: "Hexagon", defaultW: 190, defaultH: 110, category: "basic" },
  { type: "pentagon", labelVi: "Ngũ giác", labelEn: "Pentagon", defaultW: 170, defaultH: 140, category: "basic" },
  { type: "octagon", labelVi: "Bát giác", labelEn: "Octagon", defaultW: 160, defaultH: 140, category: "basic" },
  { type: "star", labelVi: "Ngôi sao", labelEn: "Star", defaultW: 150, defaultH: 150, category: "basic" },
  { type: "trapezoid", labelVi: "Hình thang", labelEn: "Trapezoid", defaultW: 200, defaultH: 100, category: "basic" },
  { type: "cube", labelVi: "Khối lập phương", labelEn: "Cube", defaultW: 160, defaultH: 140, category: "basic" },
  { type: "note_doc", labelVi: "Tờ ghi chú", labelEn: "Note Sheet", defaultW: 180, defaultH: 130, category: "basic" },
  { type: "plain_text", labelVi: "Chữ thuần", labelEn: "Plain Text", defaultW: 180, defaultH: 54, category: "basic" },

  // Flowchart
  { type: "terminator", labelVi: "Bắt đầu / Kết thúc", labelEn: "Start / End", defaultW: 180, defaultH: 76, category: "flowchart" },
  { type: "diamond", labelVi: "Điều kiện (If)", labelEn: "Decision", defaultW: 180, defaultH: 130, category: "flowchart" },
  { type: "parallelogram", labelVi: "Nhập / Xuất (I/O)", labelEn: "Data (I/O)", defaultW: 210, defaultH: 96, category: "flowchart" },
  { type: "cylinder", labelVi: "Cơ sở dữ liệu", labelEn: "Database", defaultW: 150, defaultH: 140, category: "flowchart" },
  { type: "document", labelVi: "Tài liệu", labelEn: "Document", defaultW: 190, defaultH: 110, category: "flowchart" },
  { type: "multi_document", labelVi: "Nhiều tài liệu", labelEn: "Multi-Document", defaultW: 190, defaultH: 118, category: "flowchart" },
  { type: "predefined_process", labelVi: "Tiến trình con", labelEn: "Subprocess", defaultW: 210, defaultH: 100, category: "flowchart" },
  { type: "manual_input", labelVi: "Nhập thủ công", labelEn: "Manual Input", defaultW: 200, defaultH: 100, category: "flowchart" },
  { type: "delay", labelVi: "Độ trễ (Delay)", labelEn: "Delay", defaultW: 180, defaultH: 96, category: "flowchart" },
  { type: "internal_storage", labelVi: "Bộ nhớ trong", labelEn: "Internal Storage", defaultW: 180, defaultH: 120, category: "flowchart" },
  { type: "merge", labelVi: "Gộp nhánh (Merge)", labelEn: "Merge", defaultW: 150, defaultH: 110, category: "flowchart" },
  { type: "off_page", labelVi: "Chuyển trang", labelEn: "Off-Page Ref", defaultW: 140, defaultH: 130, category: "flowchart" },

  // UML
  {
    type: "uml_class",
    labelVi: "UML Class",
    labelEn: "Class",
    defaultW: 220,
    defaultH: 160,
    category: "uml",
    defaultText: "ClassName",
    defaultTableRows: ["- id: string", "- name: string", "---", "+ getName(): string", "+ save(): void"],
  },
  {
    type: "uml_interface",
    labelVi: "UML Interface",
    labelEn: "Interface",
    defaultW: 220,
    defaultH: 145,
    category: "uml",
    defaultText: "«interface»\nIService",
    defaultTableRows: ["+ execute(req): Result", "+ validate(): boolean"],
  },
  { type: "uml_actor", labelVi: "UML Actor", labelEn: "Actor", defaultW: 110, defaultH: 150, category: "uml", defaultText: "User" },
  { type: "uml_usecase", labelVi: "UML Use Case", labelEn: "Use Case", defaultW: 190, defaultH: 96, category: "uml", defaultText: "Use Case" },
  { type: "uml_component", labelVi: "UML Component", labelEn: "Component", defaultW: 200, defaultH: 110, category: "uml", defaultText: "«component»\nModule" },
  { type: "uml_package", labelVi: "UML Package", labelEn: "Package", defaultW: 230, defaultH: 150, category: "uml", defaultText: "package" },
  { type: "uml_lifeline", labelVi: "Sequence Lifeline", labelEn: "Lifeline", defaultW: 150, defaultH: 260, category: "uml", defaultText: "Service" },

  // ERD / Database
  {
    type: "erd_table",
    labelVi: "Bảng ERD (Table)",
    labelEn: "ERD Table",
    defaultW: 230,
    defaultH: 165,
    category: "erd",
    defaultText: "users",
    defaultTableRows: ["PK  id: uuid", "    email: varchar", "    name: varchar", "FK  org_id: uuid"],
  },
  {
    type: "erd_entity",
    labelVi: "Thực thể (Entity)",
    labelEn: "Entity",
    defaultW: 200,
    defaultH: 130,
    category: "erd",
    defaultText: "Entity",
    defaultTableRows: ["PK  id", "    title", "    created_at"],
  },
  { type: "erd_attribute", labelVi: "Thuộc tính", labelEn: "Attribute", defaultW: 150, defaultH: 74, category: "erd", defaultText: "attribute" },
  { type: "erd_relationship", labelVi: "Quan hệ (Rel)", labelEn: "Relationship", defaultW: 170, defaultH: 110, category: "erd", defaultText: "has" },

  // Swimlanes & Containers
  { type: "swimlane_h", labelVi: "Swimlane ngang", labelEn: "Horizontal Lane", defaultW: 520, defaultH: 180, category: "swimlane", defaultText: "Lane 1" },
  { type: "swimlane_v", labelVi: "Swimlane dọc", labelEn: "Vertical Lane", defaultW: 240, defaultH: 420, category: "swimlane", defaultText: "Phase 1" },
  { type: "container", labelVi: "Khung chứa", labelEn: "Container", defaultW: 360, defaultH: 240, category: "swimlane", defaultText: "System Boundary" },

  // Network / Cloud / Architecture
  { type: "cloud", labelVi: "Đám mây (Cloud)", labelEn: "Cloud", defaultW: 210, defaultH: 130, category: "architecture", defaultText: "Cloud" },
  { type: "server", labelVi: "Máy chủ (Server)", labelEn: "Server", defaultW: 160, defaultH: 135, category: "architecture", defaultText: "Server" },
  { type: "client", labelVi: "Máy khách (PC)", labelEn: "Client / PC", defaultW: 160, defaultH: 130, category: "architecture", defaultText: "Client" },
  { type: "browser", labelVi: "Trình duyệt Web", labelEn: "Web Browser", defaultW: 200, defaultH: 135, category: "architecture", defaultText: "Web App" },
  { type: "mobile", labelVi: "Di động (Mobile)", labelEn: "Mobile App", defaultW: 110, defaultH: 170, category: "architecture", defaultText: "Mobile" },
  { type: "api_gateway", labelVi: "API Gateway", labelEn: "API Gateway", defaultW: 180, defaultH: 105, category: "architecture", defaultText: "API Gateway" },
  { type: "queue", labelVi: "Hàng đợi (Queue)", labelEn: "Message Queue", defaultW: 200, defaultH: 90, category: "architecture", defaultText: "Queue / Kafka" },
  { type: "cache", labelVi: "Bộ nhớ đệm (Cache)", labelEn: "Cache / Redis", defaultW: 170, defaultH: 110, category: "architecture", defaultText: "Redis Cache" },
  { type: "firewall", labelVi: "Tường lửa", labelEn: "Firewall", defaultW: 160, defaultH: 115, category: "architecture", defaultText: "Firewall" },
  { type: "microservice", labelVi: "Microservice", labelEn: "Microservice", defaultW: 190, defaultH: 110, category: "architecture", defaultText: "Service" },
  { type: "load_balancer", labelVi: "Load Balancer", labelEn: "Load Balancer", defaultW: 170, defaultH: 110, category: "architecture", defaultText: "Load Balancer" },

  // Arrows & Notes
  { type: "arrow_right", labelVi: "Mũi tên phải", labelEn: "Right Arrow", defaultW: 180, defaultH: 76, category: "arrows_notes" },
  { type: "arrow_left", labelVi: "Mũi tên trái", labelEn: "Left Arrow", defaultW: 180, defaultH: 76, category: "arrows_notes" },
  { type: "arrow_up", labelVi: "Mũi tên lên", labelEn: "Up Arrow", defaultW: 90, defaultH: 150, category: "arrows_notes" },
  { type: "arrow_down", labelVi: "Mũi tên xuống", labelEn: "Down Arrow", defaultW: 90, defaultH: 150, category: "arrows_notes" },
  { type: "arrow_double", labelVi: "Mũi tên 2 chiều", labelEn: "Double Arrow", defaultW: 200, defaultH: 76, category: "arrows_notes" },
  { type: "chevron", labelVi: "Mũi tên tiến trình", labelEn: "Chevron", defaultW: 190, defaultH: 82, category: "arrows_notes" },
  { type: "sticky", labelVi: "Giấy nhớ (Sticky)", labelEn: "Sticky Note", defaultW: 190, defaultH: 170, category: "arrows_notes", defaultStyle: { fill: "#fef3c7", stroke: "#d97706", textColor: "#1e293b" } },
  { type: "callout", labelVi: "Bong bóng chú thích", labelEn: "Callout", defaultW: 210, defaultH: 120, category: "arrows_notes" },
  ...CANVAS_SHAPE_CATALOG_EXTRA,
];

export function getShapeMeta(shape?: CanvasShapeType): CanvasShapeMeta | undefined {
  if (!shape) return undefined;
  const builtin = CANVAS_SHAPE_CATALOG.find((s) => s.type === shape);
  if (builtin) return builtin;
  const reg = resolveShapeDefinition(shape);
  if (!reg) return undefined;
  return {
    type: reg.id,
    labelVi: reg.labelVi,
    labelEn: reg.labelEn,
    defaultW: reg.defaultW,
    defaultH: reg.defaultH,
    category: reg.category as CanvasShapeCategory,
    defaultText: reg.defaultText,
    defaultTableRows: reg.defaultTableRows,
    defaultStyle: reg.defaultStyle as Partial<CanvasNodeStyle> | undefined,
  };
}

export function resolveShapeTextPadding(
  shape?: CanvasShapeType,
  textBox?: { x: number; y: number; w: number; h: number }
): string | undefined {
  if (textBox) return textBoxToCssPadding(textBox);
  const reg = resolveShapeDefinition(shape);
  if (reg?.textBox) return textBoxToCssPadding(reg.textBox);
  if (reg?.getTextPadding) return reg.getTextPadding();
  return undefined;
}

export function isStructuredTableShape(shape?: CanvasShapeType): boolean {
  return (
    shape === "uml_class" ||
    shape === "uml_interface" ||
    shape === "erd_table" ||
    shape === "erd_entity"
  );
}

export function isSwimlaneOrContainerShape(shape?: CanvasShapeType): boolean {
  return shape === "swimlane_h" || shape === "swimlane_v" || shape === "container";
}
