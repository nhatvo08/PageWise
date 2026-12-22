import type { JsonCanvasData, JsonCanvasEdge, JsonCanvasNode } from "@/contracts";

export type CanvasTemplateId = "concept_map" | "comparison" | "cornell";

export type ExtendedCanvasTemplateId =
  | CanvasTemplateId
  | "flowchart"
  | "mindmap"
  | "architecture"
  | "swimlane"
  | "uml_class_diagram"
  | "erd_schema";

// Theme-aware CSS variable tokens so diagram templates automatically adapt to
// Light, Dark, and Sepia themes in real time.
const THEME_INK = "var(--text-primary)";
const THEME_SURFACE = "var(--bg-elevated)";
const THEME_ACCENT = "var(--accent)";
const THEME_ACCENT_SOFT = "var(--accent-soft)";
const THEME_SUCCESS = "var(--success)";
const THEME_SUCCESS_SOFT = "var(--success-soft)";
const THEME_DANGER = "var(--danger)";
const THEME_DANGER_SOFT = "var(--danger-soft)";
const THEME_BLUE_SOFT = "var(--hl-blue)";
const THEME_GREEN_SOFT = "var(--hl-green)";
const THEME_YELLOW_SOFT = "var(--hl-yellow)";
const THEME_PURPLE_SOFT = "var(--hl-purple)";
const THEME_PINK_SOFT = "var(--hl-pink)";
const THEME_BORDER = "var(--border-strong)";

export function buildCanvasTemplate(
  templateId: CanvasTemplateId,
  locale: "vi" | "en",
  origin: { x: number; y: number } = { x: 80, y: 80 },
  makeId: (prefix: string) => string
): JsonCanvasData {
  const ox = Math.round(origin.x);
  const oy = Math.round(origin.y);
  const vi = locale === "vi";

  if (templateId === "concept_map") {
    const rootId = makeId("node");
    const b1 = makeId("node");
    const b2 = makeId("node");
    const b3 = makeId("node");
    return {
      nodes: [
        {
          id: rootId,
          type: "text",
          x: ox + 260,
          y: oy,
          width: 280,
          height: 120,
          color: "6",
          text: vi
            ? "## Chủ đề trung tâm\nViết khái niệm cốt lõi cần phân tích tại đây."
            : "## Central Concept\nDefine the core idea you are mapping here.",
        },
        {
          id: b1,
          type: "text",
          x: ox,
          y: oy + 220,
          width: 240,
          height: 150,
          color: "5",
          text: vi
            ? "### 1. Nguyên lý / Bản chất\n- Ý chính A\n- Ý chính B"
            : "### 1. Core Principles\n- Key idea A\n- Key idea B",
        },
        {
          id: b2,
          type: "text",
          x: ox + 280,
          y: oy + 220,
          width: 240,
          height: 150,
          color: "4",
          text: vi
            ? "### 2. Ví dụ thực tế\n- Trường hợp ứng dụng\n- Minh họa cụ thể"
            : "### 2. Concrete Examples\n- Real-world case\n- Worked example",
        },
        {
          id: b3,
          type: "text",
          x: ox + 560,
          y: oy + 220,
          width: 240,
          height: 150,
          color: "2",
          text: vi
            ? "### 3. Câu hỏi mở & Phản biện\n- Giới hạn là gì?\n- Khi nào không áp dụng?"
            : "### 3. Open Questions\n- What are the edge cases?\n- When does it fail?",
        },
      ],
      edges: [
        { id: makeId("edge"), fromNode: rootId, fromSide: "bottom", toNode: b1, toSide: "top", toEnd: "arrow", label: vi ? "nền tảng" : "founded on" },
        { id: makeId("edge"), fromNode: rootId, fromSide: "bottom", toNode: b2, toSide: "top", toEnd: "arrow", label: vi ? "minh họa" : "examples" },
        { id: makeId("edge"), fromNode: rootId, fromSide: "bottom", toNode: b3, toSide: "top", toEnd: "arrow", label: vi ? "phản biện" : "critique" },
      ],
    };
  }

  if (templateId === "comparison") {
    const gA = makeId("grp");
    const gB = makeId("grp");
    const nA = makeId("node");
    const nB = makeId("node");
    const synth = makeId("node");
    return {
      nodes: [
        { id: gA, type: "group", x: ox, y: oy, width: 320, height: 300, color: "5", label: vi ? "Phương án / Khái niệm A" : "Option / Concept A" },
        { id: gB, type: "group", x: ox + 380, y: oy, width: 320, height: 300, color: "2", label: vi ? "Phương án / Khái niệm B" : "Option / Concept B" },
        { id: nA, type: "text", x: ox + 24, y: oy + 56, width: 272, height: 216, text: vi ? "**Ưu điểm**\n- ...\n\n**Nhược điểm**\n- ..." : "**Strengths**\n- ...\n\n**Trade-offs**\n- ..." },
        { id: nB, type: "text", x: ox + 404, y: oy + 56, width: 272, height: 216, text: vi ? "**Ưu điểm**\n- ...\n\n**Nhược điểm**\n- ..." : "**Strengths**\n- ...\n\n**Trade-offs**\n- ..." },
        { id: synth, type: "text", x: ox + 170, y: oy + 360, width: 360, height: 130, color: "4", text: vi ? "### Kết luận & Khi nào chọn cái nào?\nSo sánh điểm giao thoa và tiêu chí ra quyết định." : "### Verdict & Decision Rule\nSynthesize when to prefer A vs B." },
      ],
      edges: [
        { id: makeId("edge"), fromNode: nA, fromSide: "bottom", toNode: synth, toSide: "top", toEnd: "arrow" },
        { id: makeId("edge"), fromNode: nB, fromSide: "bottom", toNode: synth, toSide: "top", toEnd: "arrow" },
      ],
    };
  }

  const gSources = makeId("grp");
  const nCue = makeId("node");
  const nNotes = makeId("node");
  const nSummary = makeId("node");
  return {
    nodes: [
      { id: gSources, type: "group", x: ox, y: oy, width: 720, height: 320, color: "3", label: vi ? "Vùng Ghi chép & Trích dẫn" : "Notes & Evidence" },
      { id: nCue, type: "text", x: ox + 24, y: oy + 56, width: 220, height: 236, color: "6", text: vi ? "### Câu hỏi gợi nhớ (Cues)\n- Câu hỏi 1?\n- Từ khóa quan trọng" : "### Cues & Questions\n- Key question 1?\n- Core terms" },
      { id: nNotes, type: "text", x: ox + 268, y: oy + 56, width: 428, height: 236, text: vi ? "### Nội dung chính\nKéo Highlight hoặc Note từ thanh bên trái vào đây để đối chiếu." : "### Main Notes\nDrag Highlights or Vault Notes from the sidebar here." },
      { id: nSummary, type: "text", x: ox, y: oy + 364, width: 720, height: 130, color: "4", text: vi ? "### Tóm tắt bằng lời của mình (Summary)\nViết 3–4 câu tóm gọn điều quan trọng nhất bạn rút ra." : "### Summary in Your Own Words\nDistill the 3–4 most important takeaways." },
    ],
    edges: [
      { id: makeId("edge"), fromNode: nCue, fromSide: "right", toNode: nNotes, toSide: "left", toEnd: "arrow" },
      { id: makeId("edge"), fromNode: nNotes, fromSide: "bottom", toNode: nSummary, toSide: "top", toEnd: "arrow", label: vi ? "đúc kết" : "distill" },
    ],
  };
}

export function buildExtendedCanvasTemplate(
  templateId: ExtendedCanvasTemplateId,
  locale: "vi" | "en",
  origin: { x: number; y: number },
  makeId: (prefix: string) => string
): Pick<JsonCanvasData, "nodes" | "edges"> {
  if (
    templateId === "concept_map" ||
    templateId === "comparison" ||
    templateId === "cornell"
  ) {
    return buildCanvasTemplate(templateId, locale, origin, makeId);
  }

  const vi = locale === "vi";
  const ox = origin.x;
  const oy = origin.y;

  if (templateId === "flowchart") {
    const start = makeId("node");
    const step1 = makeId("node");
    const dec = makeId("node");
    const yes = makeId("node");
    const no = makeId("node");
    const db = makeId("node");

    const nodes: JsonCanvasNode[] = [
      { id: start, type: "text", x: ox + 260, y: oy, width: 180, height: 70, text: vi ? "**Bắt đầu**" : "**Start**", pwShape: "terminator", pwStyle: { fill: THEME_SUCCESS_SOFT, stroke: THEME_SUCCESS, textColor: THEME_INK, strokeWidth: 2, textAlign: "center" } },
      { id: step1, type: "text", x: ox + 240, y: oy + 120, width: 220, height: 92, text: vi ? "**Thu thập đầu vào**\n\nMô tả bước xử lý chính" : "**Gather Input**\n\nDescribe main step", pwShape: "parallelogram", pwStyle: { fill: THEME_ACCENT_SOFT, stroke: THEME_ACCENT, textColor: THEME_INK, strokeWidth: 2, textAlign: "center" } },
      { id: dec, type: "text", x: ox + 250, y: oy + 260, width: 200, height: 136, text: vi ? "**Hợp lệ?**" : "**Valid?**", pwShape: "diamond", pwStyle: { fill: THEME_YELLOW_SOFT, stroke: THEME_BORDER, textColor: THEME_INK, strokeWidth: 2, textAlign: "center" } },
      { id: yes, type: "text", x: ox + 240, y: oy + 448, width: 220, height: 92, text: vi ? "**Xử lý & Hoàn tất**" : "**Process & Complete**", pwShape: "rounded", pwStyle: { fill: THEME_PURPLE_SOFT, stroke: THEME_ACCENT, textColor: THEME_INK, strokeWidth: 2, textAlign: "center" } },
      { id: no, type: "text", x: ox + 520, y: oy + 282, width: 200, height: 92, text: vi ? "**Báo lỗi / Chỉnh sửa**" : "**Show Error / Retry**", pwShape: "rounded", pwStyle: { fill: THEME_DANGER_SOFT, stroke: THEME_DANGER, textColor: THEME_INK, strokeWidth: 2, textAlign: "center" } },
      { id: db, type: "text", x: ox + 10, y: oy + 422, width: 150, height: 140, text: vi ? "**Cơ sở dữ liệu**" : "**Database**", pwShape: "cylinder", pwStyle: { fill: THEME_BLUE_SOFT, stroke: THEME_ACCENT, textColor: THEME_INK, strokeWidth: 2, textAlign: "center" } },
    ];
    const edges: JsonCanvasEdge[] = [
      { id: makeId("edge"), fromNode: start, fromSide: "bottom", toNode: step1, toSide: "top", toEnd: "arrow", pwPathStyle: "orthogonal", pwRounded: true },
      { id: makeId("edge"), fromNode: step1, fromSide: "bottom", toNode: dec, toSide: "top", toEnd: "arrow", pwPathStyle: "orthogonal", pwRounded: true },
      { id: makeId("edge"), fromNode: dec, fromSide: "bottom", toNode: yes, toSide: "top", toEnd: "arrow", label: vi ? "Có" : "Yes", pwPathStyle: "orthogonal", pwRounded: true },
      { id: makeId("edge"), fromNode: dec, fromSide: "right", toNode: no, toSide: "left", toEnd: "arrow", label: vi ? "Không" : "No", pwPathStyle: "orthogonal", pwRounded: true },
      { id: makeId("edge"), fromNode: no, fromSide: "top", toNode: step1, toSide: "right", toEnd: "arrow", pwPathStyle: "orthogonal", pwLineStyle: "dashed", pwRounded: true },
      { id: makeId("edge"), fromNode: yes, fromSide: "left", toNode: db, toSide: "right", toEnd: "arrow", pwPathStyle: "straight" },
    ];
    return { nodes, edges };
  }

  if (templateId === "mindmap") {
    const center = makeId("node");
    const branches = [
      { label: vi ? "Nhánh 1: Khái niệm" : "Branch 1: Core Idea", x: ox, y: oy + 20, fill: THEME_BLUE_SOFT, stroke: THEME_ACCENT },
      { label: vi ? "Nhánh 2: Ví dụ" : "Branch 2: Examples", x: ox, y: oy + 220, fill: THEME_GREEN_SOFT, stroke: THEME_SUCCESS },
      { label: vi ? "Nhánh 3: Ứng dụng" : "Branch 3: Practice", x: ox + 520, y: oy + 20, fill: THEME_YELLOW_SOFT, stroke: THEME_BORDER },
      { label: vi ? "Nhánh 4: Câu hỏi mở" : "Branch 4: Open Questions", x: ox + 520, y: oy + 220, fill: THEME_PURPLE_SOFT, stroke: THEME_ACCENT },
    ];
    const nodes: JsonCanvasNode[] = [
      { id: center, type: "text", x: ox + 260, y: oy + 120, width: 210, height: 110, text: vi ? "## Chủ đề chính" : "## Central Topic", pwShape: "ellipse", pwStyle: { fill: THEME_ACCENT, stroke: THEME_ACCENT, textColor: "var(--accent-foreground)", strokeWidth: 2, textAlign: "center", shadow: true } },
      ...branches.map((b) => ({
        id: makeId("node"),
        type: "text" as const,
        x: b.x,
        y: b.y,
        width: 200,
        height: 92,
        text: `**${b.label}**`,
        pwShape: "rounded" as const,
        pwStyle: { fill: b.fill, stroke: b.stroke, textColor: THEME_INK, strokeWidth: 2, textAlign: "center" as const },
      })),
    ];
    const edges: JsonCanvasEdge[] = nodes.slice(1).map((n, idx) => ({
      id: makeId("edge"),
      fromNode: center,
      fromSide: idx < 2 ? "left" : "right",
      toNode: n.id,
      toSide: idx < 2 ? "right" : "left",
      toEnd: "none",
      pwPathStyle: "bezier",
      pwStrokeWidth: 2.5,
    }));
    return { nodes, edges };
  }

  if (templateId === "architecture") {
    const client = makeId("node");
    const api = makeId("node");
    const svc = makeId("node");
    const db = makeId("node");
    const cache = makeId("node");
    const nodes: JsonCanvasNode[] = [
      { id: client, type: "text", x: ox, y: oy + 120, width: 190, height: 120, text: "**Web Browser**", pwShape: "browser", pwStyle: { fill: THEME_ACCENT_SOFT, stroke: THEME_ACCENT, textColor: THEME_INK, strokeWidth: 2, textAlign: "center" } },
      { id: api, type: "text", x: ox + 260, y: oy + 125, width: 190, height: 105, text: "**API Gateway**", pwShape: "api_gateway", pwStyle: { fill: THEME_YELLOW_SOFT, stroke: THEME_BORDER, textColor: THEME_INK, strokeWidth: 2, textAlign: "center" } },
      { id: svc, type: "text", x: ox + 520, y: oy + 120, width: 185, height: 120, text: "**Core Service**", pwShape: "server", pwStyle: { fill: THEME_SUCCESS_SOFT, stroke: THEME_SUCCESS, textColor: THEME_INK, strokeWidth: 2, textAlign: "center" } },
      { id: db, type: "text", x: ox + 538, y: oy + 295, width: 150, height: 140, text: "**SQLite / DB**", pwShape: "cylinder", pwStyle: { fill: THEME_BLUE_SOFT, stroke: THEME_ACCENT, textColor: THEME_INK, strokeWidth: 2, textAlign: "center" } },
      { id: cache, type: "text", x: ox + 275, y: oy + 300, width: 160, height: 110, text: "**Redis Cache**", pwShape: "cache", pwStyle: { fill: THEME_PINK_SOFT, stroke: THEME_BORDER, textColor: THEME_INK, strokeWidth: 2, textAlign: "center" } },
    ];
    const edges: JsonCanvasEdge[] = [
      { id: makeId("edge"), fromNode: client, fromSide: "right", toNode: api, toSide: "left", label: "HTTPS", toEnd: "arrow", pwPathStyle: "orthogonal", pwRounded: true },
      { id: makeId("edge"), fromNode: api, fromSide: "right", toNode: svc, toSide: "left", label: "REST / RPC", toEnd: "arrow", pwPathStyle: "orthogonal", pwRounded: true },
      { id: makeId("edge"), fromNode: svc, fromSide: "bottom", toNode: db, toSide: "top", label: "SQL", toEnd: "arrow", pwPathStyle: "orthogonal", pwRounded: true },
      { id: makeId("edge"), fromNode: api, fromSide: "bottom", toNode: cache, toSide: "top", label: "Read/Write", toEnd: "arrow", pwLineStyle: "dashed", pwPathStyle: "orthogonal", pwRounded: true },
    ];
    return { nodes, edges };
  }

  if (templateId === "uml_class_diagram") {
    const base = makeId("node");
    const sub1 = makeId("node");
    const sub2 = makeId("node");
    const nodes: JsonCanvasNode[] = [
      { id: base, type: "text", x: ox + 200, y: oy, width: 230, height: 150, text: "«interface»\nDocument", pwShape: "uml_interface", pwTableRows: ["+ id: string", "+ title: string", "---", "+ render(): void"], pwStyle: { fill: THEME_SURFACE, stroke: THEME_ACCENT, textColor: THEME_INK, strokeWidth: 1.8 } },
      { id: sub1, type: "text", x: ox, y: oy + 220, width: 230, height: 150, text: "MarkdownNote", pwShape: "uml_class", pwTableRows: ["- content: string", "- tags: string[]", "---", "+ exportMd(): string"], pwStyle: { fill: THEME_SURFACE, stroke: THEME_SUCCESS, textColor: THEME_INK, strokeWidth: 1.8 } },
      { id: sub2, type: "text", x: ox + 400, y: oy + 220, width: 230, height: 150, text: "DiagramCanvas", pwShape: "uml_class", pwTableRows: ["- nodes: Node[]", "- edges: Edge[]", "---", "+ toDrawioXml(): string"], pwStyle: { fill: THEME_SURFACE, stroke: THEME_BORDER, textColor: THEME_INK, strokeWidth: 1.8 } },
    ];
    const edges: JsonCanvasEdge[] = [
      { id: makeId("edge"), fromNode: sub1, fromSide: "top", toNode: base, toSide: "bottom", pwToArrow: "uml_inheritance", pwLineStyle: "dashed", pwPathStyle: "orthogonal", pwRounded: true },
      { id: makeId("edge"), fromNode: sub2, fromSide: "top", toNode: base, toSide: "bottom", pwToArrow: "uml_inheritance", pwLineStyle: "dashed", pwPathStyle: "orthogonal", pwRounded: true },
    ];
    return { nodes, edges };
  }

  if (templateId === "erd_schema") {
    const users = makeId("node");
    const notes = makeId("node");
    const tags = makeId("node");
    const nodes: JsonCanvasNode[] = [
      { id: users, type: "text", x: ox, y: oy + 40, width: 230, height: 160, text: "users", pwShape: "erd_table", pwTableRows: ["PK  id: uuid", "    email: varchar", "    name: varchar", "    created_at: int"], pwStyle: { fill: THEME_SURFACE, stroke: THEME_ACCENT, textColor: THEME_INK, strokeWidth: 1.8 } },
      { id: notes, type: "text", x: ox + 320, y: oy + 40, width: 230, height: 170, text: "notes", pwShape: "erd_table", pwTableRows: ["PK  id: uuid", "FK  user_id: uuid", "    title: text", "    content: text"], pwStyle: { fill: THEME_SURFACE, stroke: THEME_SUCCESS, textColor: THEME_INK, strokeWidth: 1.8 } },
      { id: tags, type: "text", x: ox + 640, y: oy + 40, width: 210, height: 140, text: "tags", pwShape: "erd_table", pwTableRows: ["PK  id: uuid", "FK  note_id: uuid", "    label: varchar"], pwStyle: { fill: THEME_SURFACE, stroke: THEME_BORDER, textColor: THEME_INK, strokeWidth: 1.8 } },
    ];
    const edges: JsonCanvasEdge[] = [
      { id: makeId("edge"), fromNode: users, fromSide: "right", toNode: notes, toSide: "left", label: "1 : N", pwFromArrow: "erd_only_one", pwToArrow: "erd_zero_many", pwPathStyle: "orthogonal", pwRounded: true },
      { id: makeId("edge"), fromNode: notes, fromSide: "right", toNode: tags, toSide: "left", label: "1 : N", pwFromArrow: "erd_one", pwToArrow: "erd_zero_many", pwPathStyle: "orthogonal", pwRounded: true },
    ];
    return { nodes, edges };
  }

  // Swimlane template
  const lane1 = makeId("grp");
  const lane2 = makeId("grp");
  const s1 = makeId("node");
  const s2 = makeId("node");
  const s3 = makeId("node");
  const nodes: JsonCanvasNode[] = [
    { id: lane1, type: "group", x: ox, y: oy, width: 760, height: 180, label: vi ? "Làn 1: Người dùng" : "Lane 1: User", color: "5" },
    { id: lane2, type: "group", x: ox, y: oy + 210, width: 760, height: 180, label: vi ? "Làn 2: Hệ thống" : "Lane 2: System", color: "4" },
    { id: s1, type: "text", x: ox + 40, y: oy + 52, width: 190, height: 90, text: vi ? "1. Gửi yêu cầu" : "1. Submit Request", pwShape: "rounded", pwStyle: { fill: THEME_SURFACE, stroke: THEME_ACCENT, textColor: THEME_INK, strokeWidth: 2, textAlign: "center" } },
    { id: s2, type: "text", x: ox + 280, y: oy + 262, width: 200, height: 90, text: vi ? "2. Xử lý & Lưu" : "2. Process & Save", pwShape: "rounded", pwStyle: { fill: THEME_SURFACE, stroke: THEME_SUCCESS, textColor: THEME_INK, strokeWidth: 2, textAlign: "center" } },
    { id: s3, type: "text", x: ox + 530, y: oy + 52, width: 190, height: 90, text: vi ? "3. Nhận kết quả" : "3. Receive Result", pwShape: "rounded", pwStyle: { fill: THEME_SURFACE, stroke: THEME_BORDER, textColor: THEME_INK, strokeWidth: 2, textAlign: "center" } },
  ];
  const edges: JsonCanvasEdge[] = [
    { id: makeId("edge"), fromNode: s1, fromSide: "bottom", toNode: s2, toSide: "left", toEnd: "arrow", pwPathStyle: "orthogonal", pwRounded: true },
    { id: makeId("edge"), fromNode: s2, fromSide: "right", toNode: s3, toSide: "bottom", toEnd: "arrow", pwPathStyle: "orthogonal", pwRounded: true },
  ];
  return { nodes, edges };
}
