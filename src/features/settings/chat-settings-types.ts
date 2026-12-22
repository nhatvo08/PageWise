export type ChatSendKeyMode = "enter" | "ctrl_enter";
export type ChatMessageDensity = "comfortable" | "compact";
export type ChatReasoningDefault =
  | "auto"
  | "none"
  | "minimal"
  | "low"
  | "medium"
  | "high";

export type ChatMessageStyle = "bubble" | "flat" | "card";
export type ChatAccentPreset =
  | "default"
  | "emerald"
  | "blue"
  | "indigo"
  | "amber"
  | "rose"
  | "mono";
export type ChatFontFamily = "sans" | "serif" | "mono";
export type ChatContentWidth = "narrow" | "standard" | "wide" | "full";

export interface ChatAppearanceSettings {
  messageStyle: ChatMessageStyle;
  accentPreset: ChatAccentPreset;
  fontFamily: ChatFontFamily;
  fontSize: number; // 13..18
  lineHeight: number; // 1.4..1.9
  contentWidth: ChatContentWidth;
  showAvatars: boolean;
  showModelBadge: boolean;
  showTokenUsage: boolean;
  expandThinkingByDefault: boolean;
}

export const DEFAULT_CHAT_APPEARANCE: ChatAppearanceSettings = {
  messageStyle: "bubble",
  accentPreset: "default",
  fontFamily: "sans",
  fontSize: 14.5,
  lineHeight: 1.65,
  contentWidth: "standard",
  showAvatars: true,
  showModelBadge: true,
  showTokenUsage: true,
  expandThinkingByDefault: false,
};

export interface ChatAccentPaletteItem {
  id: ChatAccentPreset;
  labelVi: string;
  labelEn: string;
  swatch: string;
  light: { accent: string; soft: string; foreground: string };
  dark: { accent: string; soft: string; foreground: string };
}

export const CHAT_ACCENT_PRESETS: readonly ChatAccentPaletteItem[] = [
  {
    id: "default",
    labelVi: "Theo Theme",
    labelEn: "Theme Default",
    swatch: "var(--accent)",
    light: { accent: "", soft: "", foreground: "" },
    dark: { accent: "", soft: "", foreground: "" },
  },
  {
    id: "emerald",
    labelVi: "Lục bảo",
    labelEn: "Emerald",
    swatch: "#10b981",
    light: {
      accent: "#059669",
      soft: "rgba(5, 150, 105, 0.12)",
      foreground: "#ffffff",
    },
    dark: {
      accent: "#34d399",
      soft: "rgba(52, 211, 153, 0.16)",
      foreground: "#052e16",
    },
  },
  {
    id: "blue",
    labelVi: "Xanh dương",
    labelEn: "Ocean Blue",
    swatch: "#2563eb",
    light: {
      accent: "#2563eb",
      soft: "rgba(37, 99, 235, 0.12)",
      foreground: "#ffffff",
    },
    dark: {
      accent: "#60a5fa",
      soft: "rgba(96, 165, 250, 0.16)",
      foreground: "#0f172a",
    },
  },
  {
    id: "indigo",
    labelVi: "Tím Indigo",
    labelEn: "Indigo",
    swatch: "#6366f1",
    light: {
      accent: "#4f46e5",
      soft: "rgba(79, 70, 229, 0.12)",
      foreground: "#ffffff",
    },
    dark: {
      accent: "#818cf8",
      soft: "rgba(129, 140, 248, 0.17)",
      foreground: "#1e1b4b",
    },
  },
  {
    id: "amber",
    labelVi: "Hổ phách",
    labelEn: "Amber",
    swatch: "#d97706",
    light: {
      accent: "#b45309",
      soft: "rgba(180, 83, 9, 0.12)",
      foreground: "#ffffff",
    },
    dark: {
      accent: "#fbbf24",
      soft: "rgba(251, 191, 36, 0.16)",
      foreground: "#451a03",
    },
  },
  {
    id: "rose",
    labelVi: "San hô",
    labelEn: "Rose",
    swatch: "#e11d48",
    light: {
      accent: "#be123c",
      soft: "rgba(190, 18, 60, 0.11)",
      foreground: "#ffffff",
    },
    dark: {
      accent: "#fb7185",
      soft: "rgba(251, 113, 133, 0.16)",
      foreground: "#4c0519",
    },
  },
  {
    id: "mono",
    labelVi: "Đơn sắc",
    labelEn: "Monochrome",
    swatch: "#52525b",
    light: {
      accent: "#27272a",
      soft: "rgba(39, 39, 42, 0.10)",
      foreground: "#fafafa",
    },
    dark: {
      accent: "#e4e4e7",
      soft: "rgba(228, 228, 231, 0.14)",
      foreground: "#18181b",
    },
  },
];

export function getChatAccentCssVars(
  preset: ChatAccentPreset,
  themeMode: "light" | "dark" | "sepia"
): Record<string, string> | undefined {
  if (preset === "default") return undefined;
  const found = CHAT_ACCENT_PRESETS.find((p) => p.id === preset);
  if (!found) return undefined;
  const tokens = themeMode === "dark" ? found.dark : found.light;
  if (!tokens.accent) return undefined;
  return {
    "--accent": tokens.accent,
    "--accent-soft": tokens.soft,
    "--accent-foreground": tokens.foreground,
  };
}

export function getChatFontCssFamily(font: ChatFontFamily): string {
  if (font === "serif") return "Georgia, Cambria, 'Times New Roman', serif";
  if (font === "mono") {
    return "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
  }
  return "inherit";
}

export function getChatWidthClass(width: ChatContentWidth): string {
  if (width === "narrow") return "max-w-2xl";
  if (width === "wide") return "max-w-4xl";
  if (width === "full") return "max-w-6xl";
  return "max-w-3xl";
}

export interface WorkspaceToolPermissions {
  library: boolean;
  notes: boolean;
  courses: boolean;
  proposeWrites: boolean;
}

export const DEFAULT_WORKSPACE_TOOL_PERMISSIONS: WorkspaceToolPermissions = {
  library: true,
  notes: true,
  courses: true,
  proposeWrites: true,
};

export interface ChatCustomRule {
  id: string;
  title: string;
  content: string;
  enabled: boolean;
  updatedAt: number;
}

export interface ChatMemoryItem {
  id: string;
  content: string;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ChatCustomSlashCommand {
  id: string;
  command: string; // e.g. "/review"
  label: string;
  description: string;
  promptTemplate: string; // supports {{input}}, {{selection}}, {{files}}, {{unit}}
  overridesBuiltInId?: string;
  skillSlug?: string;
  category?: "workflow" | "file" | "content" | "system" | "custom";
  surfaces?: "both" | "standalone" | "reader";
  runtimePatch?: {
    webSearch?: boolean;
    urlContext?: boolean;
    codeExecution?: boolean;
    workspaceTools?: boolean;
  };
}

export interface StarterRuleTemplate {
  id: string;
  titleVi: string;
  titleEn: string;
  contentVi: string;
  contentEn: string;
}

export interface BuiltInSlashCommandMeta {
  readonly id: string;
  readonly command: string;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly descVi: string;
  readonly descEn: string;
}

export const BUILTIN_SLASH_COMMAND_META: readonly BuiltInSlashCommandMeta[] = [
  {
    id: "web",
    command: "/web",
    labelVi: "Tìm kiếm Web mới nhất",
    labelEn: "Live Web Search",
    descVi: "Bật Native Web Search để tra cứu thông tin thời gian thực",
    descEn: "Enable native Web Search for up-to-date information",
  },
  {
    id: "artifact",
    command: "/artifact",
    labelVi: "Tạo Artifact tương tác (HTML/SVG)",
    labelEn: "Build Interactive Artifact",
    descVi: "Tạo ứng dụng nhỏ, dashboard hoặc minh họa HTML/SVG chạy trực tiếp ở khung phải",
    descEn: "Generate a self-contained interactive HTML/SVG artifact in the right pane",
  },
  {
    id: "diagram",
    command: "/diagram",
    labelVi: "Vẽ sơ đồ Mermaid",
    labelEn: "Draw Mermaid Diagram",
    descVi: "Vẽ sơ đồ luồng, kiến trúc hoặc mindmap và mở ở khung Canvas",
    descEn: "Generate a Mermaid flowchart, sequence, or architecture diagram",
  },
  {
    id: "code",
    command: "/code",
    labelVi: "Viết / Tối ưu Code",
    labelEn: "Write or Optimize Code",
    descVi: "Viết giải pháp code sạch kèm phân tích độ phức tạp và edge cases",
    descEn: "Write clean, production-grade code with edge cases and complexity notes",
  },
  {
    id: "summarize",
    command: "/summarize",
    labelVi: "Tóm tắt có cấu trúc",
    labelEn: "Structured Summary",
    descVi: "Rút gọn ý chính, điểm hành động và bảng tóm lược",
    descEn: "Distill key points, action items, and a concise overview",
  },
  {
    id: "translate",
    command: "/translate",
    labelVi: "Dịch tự nhiên",
    labelEn: "Natural Translation",
    descVi: "Dịch mượt mà theo ngữ cảnh, giữ nguyên thuật ngữ chuyên môn",
    descEn: "Context-aware natural translation preserving technical terms",
  },
  {
    id: "compare",
    command: "/compare",
    labelVi: "Bảng so sánh chi tiết",
    labelEn: "Comparison Matrix",
    descVi: "So sánh đa tiêu chí bằng bảng Markdown trực quan",
    descEn: "Compare options across key criteria in a Markdown table",
  },
  {
    id: "library",
    command: "/library",
    labelVi: "Tra cứu thư viện & ghi chú PageWise",
    labelEn: "Search PageWise Library & Notes",
    descVi: "Bật Workspace Tools để AI tự tìm trong sách, ghi chú và khóa học của bạn",
    descEn: "Enable Workspace Tools to search your PageWise documents, notes, and courses",
  },
  {
    id: "note",
    command: "/note",
    labelVi: "Đề xuất lưu Ghi chú vào Vault",
    labelEn: "Draft Note for Vault",
    descVi: "Tổng hợp thành thẻ duyệt lưu 1 chạm vào Notes Vault",
    descEn: "Summarize into a 1-click approval card to save into Notes Vault",
  },
  {
    id: "plan",
    command: "/plan",
    labelVi: "Lập kế hoạch từng bước",
    labelEn: "Step-by-Step Plan",
    descVi: "Phân rã mục tiêu thành checklist từng bước trước khi thực hiện",
    descEn: "Break down a complex goal into a structured step-by-step plan",
  },
  {
    id: "grill-me",
    command: "/grill-me",
    labelVi: "Phỏng vấn làm rõ yêu cầu",
    labelEn: "Interview & Clarify",
    descVi: "AI hỏi ngược từng câu một kèm gợi ý để chốt chặt thiết kế trước khi làm",
    descEn: "Have AI interview you one question at a time to clarify requirements",
  },
  {
    id: "research",
    command: "/research",
    labelVi: "Nghiên cứu sâu đa nguồn",
    labelEn: "Deep Multi-Source Research",
    descVi: "Bật Web Search + đọc nhiều URL song song và lập báo cáo có dẫn chứng",
    descEn: "Enable Web Search + parallel URL reading to produce a cited brief",
  },
  {
    id: "analyze",
    command: "/analyze",
    labelVi: "Phân tích File / Thư mục / Bảng tính",
    labelEn: "Analyze Workspace Files & Data",
    descVi: "Duyệt cây tệp, đọc bảng tính/code và chạy JS Sandbox phân tích dữ liệu",
    descEn: "Inspect uploaded folders, code, or spreadsheets with Workspace tools & JS Sandbox",
  },
  {
    id: "export",
    command: "/export",
    labelVi: "Tạo & Xuất tệp tải về (DOCX/XLSX/ZIP)",
    labelEn: "Export Downloadable File",
    descVi: "Xuất trực tiếp kết quả thành tệp DOCX, XLSX, CSV, HTML, MD hoặc ZIP",
    descEn: "Generate and export a downloadable DOCX, XLSX, CSV, HTML, MD, or ZIP file",
  },
  {
    id: "compact",
    command: "/compact",
    labelVi: "Nén & Tóm tắt mạch hội thoại",
    labelEn: "Compact Conversation Context",
    descVi: "Tóm tắt toàn bộ quyết định và ngữ cảnh quan trọng để tiếp tục gọn nhẹ",
    descEn: "Distill conversation decisions and key context into a compact checkpoint",
  },
  {
    id: "memory",
    command: "/memory",
    labelVi: "Lưu / Tra cứu Bộ nhớ dài hạn",
    labelEn: "Save or Search Memory",
    descVi: "Lưu thông tin/sở thích mới vào Memory hoặc liệt kê những gì AI đã nhớ",
    descEn: "Save a new long-term preference to Memory or search saved facts",
  },
  {
    id: "skill",
    command: "/skill",
    labelVi: "Kích hoạt Skill chuyên môn",
    labelEn: "Activate Specialist Skill",
    descVi: "Nạp nhanh một Skill (VD: /skill codebase-reviewer) để AI tuân theo quy trình chuẩn",
    descEn: "Load a specialist Skill (e.g. /skill codebase-reviewer) for structured execution",
  },
  {
    id: "new",
    command: "/new",
    labelVi: "Phiên trò chuyện mới",
    labelEn: "Start New Chat",
    descVi: "Mở ngay một phiên chat mới sạch sẽ",
    descEn: "Start a fresh conversation immediately",
  },
];

export const STARTER_CHAT_RULES: readonly StarterRuleTemplate[] = [
  {
    id: "concise-direct",
    titleVi: "Đi thẳng trọng tâm, ngắn gọn",
    titleEn: "Concise & direct answers",
    contentVi:
      "Trả lời thẳng vào vấn đề, tránh rào đón dư thừa. Ưu tiên gạch đầu dòng ngắn gọn và tóm tắt kết luận ở đầu.",
    contentEn:
      "Answer directly without filler or preamble. Prefer crisp bullet points and lead with the key takeaway.",
  },
  {
    id: "code-edge-cases",
    titleVi: "Code sạch kèm edge cases",
    titleEn: "Clean code with edge cases",
    contentVi:
      "Khi viết code, luôn đảm bảo chuẩn type-safe, xử lý lỗi rõ ràng và liệt kê ngắn gọn các trường hợp biên (edge cases) cần lưu ý.",
    contentEn:
      "When writing code, prioritize type safety, clear error handling, and briefly call out important edge cases.",
  },
  {
    id: "feynman-intuition",
    titleVi: "Giải thích trực quan kiểu Feynman",
    titleEn: "Feynman intuitive explanations",
    contentVi:
      "Luôn giải thích bản chất bằng ví dụ đời thường hoặc phép ẩn dụ trực quan trước khi trình bày định nghĩa hay công thức hàn lâm.",
    contentEn:
      "Always build intuition with a concrete analogy or everyday example before introducing formal definitions or equations.",
  },
  {
    id: "keep-english-terms",
    titleVi: "Giữ nguyên thuật ngữ chuyên ngành tiếng Anh",
    titleEn: "Preserve technical English terms",
    contentVi:
      "Khi giải thích bằng tiếng Việt, giữ nguyên các thuật ngữ kỹ thuật/chuyên ngành tiếng Anh quan trọng kèm chú thích ngắn nếu cần.",
    contentEn:
      "When explaining in Vietnamese, preserve key English technical terminology with brief inline glosses where helpful.",
  },
];

export function clampTtsRate(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return 1.0;
  return Math.min(2.0, Math.max(0.75, Math.round(num * 20) / 20));
}

export function parseSendKeyMode(raw: unknown): ChatSendKeyMode {
  return raw === "ctrl_enter" ? "ctrl_enter" : "enter";
}

export function parseMessageDensity(raw: unknown): ChatMessageDensity {
  return raw === "compact" ? "compact" : "comfortable";
}

export function parseReasoningDefault(raw: unknown): ChatReasoningDefault {
  if (
    raw === "none" ||
    raw === "minimal" ||
    raw === "low" ||
    raw === "medium" ||
    raw === "high" ||
    raw === "auto"
  ) {
    return raw;
  }
  return "auto";
}

export function parseWorkspaceToolPermissions(
  raw: string | undefined
): WorkspaceToolPermissions {
  if (!raw) return { ...DEFAULT_WORKSPACE_TOOL_PERMISSIONS };
  try {
    const parsed = JSON.parse(raw) as Partial<WorkspaceToolPermissions>;
    return {
      library: parsed.library !== false,
      notes: parsed.notes !== false,
      courses: parsed.courses !== false,
      proposeWrites: parsed.proposeWrites !== false,
    };
  } catch {
    return { ...DEFAULT_WORKSPACE_TOOL_PERMISSIONS };
  }
}

export function parseChatCustomRules(raw: string | undefined): ChatCustomRule[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: ChatCustomRule[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      const id = typeof rec.id === "string" && rec.id.trim() ? rec.id.trim() : "";
      const title =
        typeof rec.title === "string" ? rec.title.trim().slice(0, 120) : "";
      const content =
        typeof rec.content === "string" ? rec.content.trim().slice(0, 2000) : "";
      if (!id || (!title && !content)) continue;
      out.push({
        id,
        title: title || content.slice(0, 48),
        content,
        enabled: rec.enabled !== false,
        updatedAt:
          typeof rec.updatedAt === "number" && Number.isFinite(rec.updatedAt)
            ? rec.updatedAt
            : 0,
      });
      if (out.length >= 30) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function parseChatMemoryItems(raw: unknown): ChatMemoryItem[] {
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    if (!raw.trim()) return [];
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  const out: ChatMemoryItem[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const content =
      typeof rec.content === "string" ? rec.content.trim().slice(0, 1200) : "";
    if (!content) continue;
    const createdAt =
      typeof rec.createdAt === "number" && Number.isFinite(rec.createdAt)
        ? rec.createdAt
        : 0;
    const updatedAt =
      typeof rec.updatedAt === "number" && Number.isFinite(rec.updatedAt)
        ? rec.updatedAt
        : createdAt;
    out.push({
      id:
        typeof rec.id === "string" && rec.id.trim()
          ? rec.id.trim()
          : `mem-${createdAt || out.length}`,
      content,
      enabled: rec.enabled !== false,
      createdAt,
      updatedAt,
    });
    if (out.length >= 60) break;
  }
  return out;
}

export function normalizeSlashCommandTrigger(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^\/+/, "")
    .replace(/[^a-z0-9_-]/g, "");
  return cleaned ? `/${cleaned.slice(0, 24)}` : "";
}

export function parseChatCustomSlashCommands(
  raw: string | undefined
): ChatCustomSlashCommand[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: ChatCustomSlashCommand[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      const id = typeof rec.id === "string" && rec.id.trim() ? rec.id.trim() : "";
      const command =
        typeof rec.command === "string"
          ? normalizeSlashCommandTrigger(rec.command)
          : "";
      const label =
        typeof rec.label === "string" ? rec.label.trim().slice(0, 80) : "";
      const description =
        typeof rec.description === "string"
          ? rec.description.trim().slice(0, 200)
          : "";
      const promptTemplate =
        typeof rec.promptTemplate === "string"
          ? rec.promptTemplate.trim().slice(0, 3000)
          : "";
      if (!id || !command || !promptTemplate) continue;
      const rp =
        rec.runtimePatch && typeof rec.runtimePatch === "object"
          ? (rec.runtimePatch as Record<string, unknown>)
          : undefined;
      out.push({
        id,
        command,
        label: label || command,
        description,
        promptTemplate,
        ...(typeof rec.overridesBuiltInId === "string" && rec.overridesBuiltInId.trim()
          ? { overridesBuiltInId: rec.overridesBuiltInId.trim().slice(0, 60) }
          : {}),
        ...(typeof rec.skillSlug === "string" && rec.skillSlug.trim()
          ? { skillSlug: rec.skillSlug.trim().slice(0, 60) }
          : {}),
        ...(rec.category === "workflow" ||
        rec.category === "file" ||
        rec.category === "content" ||
        rec.category === "system" ||
        rec.category === "custom"
          ? { category: rec.category }
          : {}),
        ...(rec.surfaces === "both" ||
        rec.surfaces === "standalone" ||
        rec.surfaces === "reader"
          ? { surfaces: rec.surfaces }
          : {}),
        runtimePatch: rp
          ? {
              ...(rp.webSearch ? { webSearch: true } : {}),
              ...(rp.urlContext ? { urlContext: true } : {}),
              ...(rp.codeExecution ? { codeExecution: true } : {}),
              ...(rp.workspaceTools ? { workspaceTools: true } : {}),
            }
          : undefined,
      });
      if (out.length >= 60) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function parseDisabledSlashCommands(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
      .slice(0, 30);
  } catch {
    return [];
  }
}

export function parseChatAppearance(
  raw: string | undefined
): ChatAppearanceSettings {
  if (!raw) return { ...DEFAULT_CHAT_APPEARANCE };
  try {
    const p = JSON.parse(raw) as Partial<ChatAppearanceSettings>;
    const messageStyle: ChatMessageStyle =
      p.messageStyle === "flat" || p.messageStyle === "card"
        ? p.messageStyle
        : "bubble";
    const accentPreset: ChatAccentPreset =
      p.accentPreset === "emerald" ||
      p.accentPreset === "blue" ||
      p.accentPreset === "indigo" ||
      p.accentPreset === "amber" ||
      p.accentPreset === "rose" ||
      p.accentPreset === "mono"
        ? p.accentPreset
        : "default";
    const fontFamily: ChatFontFamily =
      p.fontFamily === "serif" || p.fontFamily === "mono"
        ? p.fontFamily
        : "sans";
    const contentWidth: ChatContentWidth =
      p.contentWidth === "narrow" ||
      p.contentWidth === "wide" ||
      p.contentWidth === "full"
        ? p.contentWidth
        : "standard";
    const rawSize = Number(p.fontSize);
    const fontSize = Number.isFinite(rawSize)
      ? Math.min(18, Math.max(13, Math.round(rawSize * 2) / 2))
      : DEFAULT_CHAT_APPEARANCE.fontSize;
    const rawLh = Number(p.lineHeight);
    const lineHeight = Number.isFinite(rawLh)
      ? Math.min(1.9, Math.max(1.4, Math.round(rawLh * 20) / 20))
      : DEFAULT_CHAT_APPEARANCE.lineHeight;

    return {
      messageStyle,
      accentPreset,
      fontFamily,
      fontSize,
      lineHeight,
      contentWidth,
      showAvatars: p.showAvatars !== false,
      showModelBadge: p.showModelBadge !== false,
      showTokenUsage: p.showTokenUsage !== false,
      expandThinkingByDefault: p.expandThinkingByDefault === true,
    };
  } catch {
    return { ...DEFAULT_CHAT_APPEARANCE };
  }
}
