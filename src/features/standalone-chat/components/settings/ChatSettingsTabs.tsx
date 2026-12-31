"use client";

import React from "react";
import {
  Activity,
  Bot,
  CalendarClock,
  Coins,
  Cpu,
  Database,
  ExternalLink,
  Gauge,
  Palette,
  Puzzle,
  Shield,
  ShieldCheck,
  Slash,
  Sliders,
  Sparkles,
  Wrench,
  Zap,
} from "lucide-react";
import { translations } from "@/lib/i18n/translations";

export type ChatSettingsTabId =
  | "session"
  | "models"
  | "engine"
  | "tools"
  | "harness"
  | "traces"
  | "assistants"
  | "rules"
  | "skills"
  | "workflows"
  | "plugins"
  | "schedules"
  | "general"
  | "appearance"
  | "usage"
  | "data"
  | "external";

export type ChatSettingsGroupId =
  | "session"
  | "ai_engine"
  | "agent_tools"
  | "personas_rules"
  | "studio_system";

export interface ChatSettingsGroupDef {
  id: ChatSettingsGroupId;
  labelVi: string;
  labelEn: string;
}

export const CHAT_SETTINGS_GROUPS: readonly ChatSettingsGroupDef[] = [
  {
    id: "session",
    labelVi: "Phiên & Ngữ cảnh",
    labelEn: "Session & Context",
  },
  {
    id: "ai_engine",
    labelVi: "AI Engine & Models",
    labelEn: "AI Engine & Models",
  },
  {
    id: "agent_tools",
    labelVi: "Agent, Công cụ & Quyền",
    labelEn: "Agent, Tools & Safety",
  },
  {
    id: "personas_rules",
    labelVi: "Trợ lý, Quy tắc & Bộ nhớ",
    labelEn: "Assistants, Rules & Memory",
  },
  {
    id: "studio_system",
    labelVi: "Mở rộng, Giao diện & Hệ thống",
    labelEn: "Studio, UI & System",
  },
];

export interface ChatSettingsTabDef {
  id: ChatSettingsTabId;
  group: ChatSettingsGroupId;
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
  keywords: string;
  externalTab: string;
  icon: React.ReactNode;
}

export const TABS: ChatSettingsTabDef[] = [
  {
    id: "session",
    group: "session",
    labelVi: "Phiên hiện tại & Ngữ cảnh",
    labelEn: "Active Session & Context",
    descVi: "Tinh chỉnh sâu phiên chat đang mở: System Prompt, tham số suy luận, chế độ tự chủ, domain công cụ, nén ngữ cảnh và xem Prompt Stack.",
    descEn: "Deeply control the active chat session: System Prompt override, sampling & reasoning, autonomy mode, domain packs, compaction, and Prompt Stack.",
    keywords: "session runtime temperature max tokens thinking budget system prompt compact context inspector autonomy guided plan autonomous domains phien hien tai ngu canh nen",
    externalTab: "chat-general",
    icon: <Gauge className="h-4 w-4" />,
  },
  {
    id: "models",
    group: "ai_engine",
    labelVi: "Models & Routing",
    labelEn: "Models & Routing",
    descVi: "Chọn model chính, Smart Auto-Routing (Nhanh/Cân bằng/Chuyên sâu), model so sánh và quản lý AI Providers.",
    descEn: "Configure primary model, Smart Auto-Routing tiers, compare model, and AI Providers.",
    keywords: "model provider api key openai gemini claude ollama compare reasoning thinking suy luan routing auto",
    externalTab: "ai",
    icon: <Cpu className="h-4 w-4" />,
  },
  {
    id: "engine",
    group: "ai_engine",
    labelVi: "Động cơ AI & Tác vụ",
    labelEn: "AI Engine & Tasks",
    descVi: "Cấu hình sâu từng tác vụ chat (standaloneChat, subagent, compaction, followups), maxSteps, chuỗi dự phòng Fallback, retry và timeout.",
    descEn: "Fine-tune individual chat AI tasks (standaloneChat, subagent, compaction, followups), maxSteps, fallback chain, retries, and request timeout.",
    keywords: "engine ai task routing standaloneChat chatSubagent chatCompaction chatFollowups maxSteps fallback chain retry timeout temperature dong co tac vu du phong",
    externalTab: "ai-routing",
    icon: <Zap className="h-4 w-4" />,
  },
  {
    id: "tools",
    group: "agent_tools",
    labelVi: "Công cụ & MCP",
    labelEn: "Tools & MCP",
    descVi: "Bật/tắt công cụ mặc định, phân quyền kho tri thức PageWise, tìm kiếm web và kết nối máy chủ MCP.",
    descEn: "Configure default tool capabilities, PageWise workspace permissions, web search, and MCP servers.",
    keywords: "tools web search url code sandbox workspace permissions library notes courses mcp cong cu quyen",
    externalTab: "chat-tools",
    icon: <Wrench className="h-4 w-4" />,
  },
  {
    id: "harness",
    group: "agent_tools",
    labelVi: "Agent Harness & Quyền",
    labelEn: "Agent Harness & Policies",
    descVi: "Thiết lập luật phân quyền chi tiết (allow/ask/deny theo tool & đối số) ở cấp Global/Project/Session và quản lý hồ sơ Subagent.",
    descEn: "Configure granular tool permission rules (allow/ask/deny by tool & args) across Global/Project/Session scopes and manage custom Subagent profiles.",
    keywords: "harness permission rules allow ask deny tool pattern subagent profile sandbox write agent quyen luat tac tu con",
    externalTab: "scope-overrides",
    icon: <ShieldCheck className="h-4 w-4" />,
  },
  {
    id: "traces",
    group: "agent_tools",
    labelVi: "Traces & Gỡ lỗi",
    labelEn: "Traces & Diagnostics",
    descVi: "Theo dõi dấu vết thực thi từng bước của Agent trong phiên, token/cache hit và cấu hình nhật ký gỡ lỗi hệ thống.",
    descEn: "Inspect live per-step agent execution traces, token & cache metrics, and configure debug payload logging.",
    keywords: "traces waterfall diagnostics debug payload logging retention latency steps tokens go loi nhat ky",
    externalTab: "diagnostics",
    icon: <Activity className="h-4 w-4" />,
  },
  {
    id: "assistants",
    group: "personas_rules",
    labelVi: "Trợ lý AI & Dự án",
    labelEn: "Assistants & Projects",
    descVi: "Quản lý toàn bộ Trợ lý AI (Mặc định & Tùy chỉnh), đặt trợ lý mặc định và quản lý các Dự án kèm tài liệu ghim.",
    descEn: "Manage built-in and custom AI Assistants, set defaults, and organize Projects with pinned references.",
    keywords: "assistants personas bots projects pinned refs system prompt tro ly du an",
    externalTab: "chat-rules",
    icon: <Bot className="h-4 w-4" />,
  },
  {
    id: "rules",
    group: "personas_rules",
    labelVi: "Quy tắc & Bộ nhớ AI",
    labelEn: "Rules & Memory",
    descVi: "Global System Prompt, Quy tắc bật/tắt, Quy tắc phân tầng (Global/Project/Session) và Bộ nhớ AI dài hạn.",
    descEn: "Global System Prompt, toggleable rules, hierarchical instructions (Global/Project/Session), and persistent AI memory.",
    keywords: "rules system prompt custom instructions hierarchical memory auto memory quy tac bo nho",
    externalTab: "chat-rules",
    icon: <Shield className="h-4 w-4" />,
  },
  {
    id: "skills",
    group: "studio_system",
    labelVi: "Kỹ năng AI (Skills)",
    labelEn: "AI Skills",
    descVi: "Tạo, chỉnh sửa toàn bộ Skills (kể cả Built-in), gắn tài liệu tham chiếu & Import/Export SKILL.md / ZIP.",
    descEn: "Create, customize all Skills (including built-in), manage references, and Import/Export SKILL.md / ZIP.",
    keywords: "skills skill.md progressive disclosure template ky nang chuyen mon import export",
    externalTab: "chat-skills",
    icon: <Sparkles className="h-4 w-4" />,
  },
  {
    id: "workflows",
    group: "studio_system",
    labelVi: "Lệnh nhanh (/)",
    labelEn: "Workflows (/)",
    descVi: "Tạo lệnh / tùy chỉnh kèm mẫu prompt {{input}} và ẩn/hiện các lệnh mặc định.",
    descEn: "Create custom / slash workflows with {{input}} templates and toggle built-in commands.",
    keywords: "slash commands workflows prompt template lenh nhanh /web /code /artifact",
    externalTab: "chat-workflows",
    icon: <Slash className="h-4 w-4" />,
  },
  {
    id: "plugins",
    group: "studio_system",
    labelVi: "Extension Studio",
    labelEn: "Extension Studio",
    descVi: translations.vi.pluginSub,
    descEn: translations.en.pluginSub,
    keywords: "plugins extensions mcp json commands skills tools hooks secrets tien ich mo rong",
    externalTab: "chat-tools",
    icon: <Puzzle className="h-4 w-4" />,
  },
  {
    id: "schedules",
    group: "studio_system",
    labelVi: "Lịch tự động (Briefings)",
    labelEn: "Scheduled Briefings",
    descVi: "Lập lịch chạy bản tin ôn tập FSRS/khái niệm yếu định kỳ kèm tự bù lịch khi mở ứng dụng.",
    descEn: "Schedule recurring FSRS & weak-concept study briefings with automatic catch-up on launch.",
    keywords: "schedule cron briefing daily weekly proactive automation lich tu dong ban tin on tap",
    externalTab: "chat-workflows",
    icon: <CalendarClock className="h-4 w-4" />,
  },
  {
    id: "general",
    group: "studio_system",
    labelVi: "Chung & Giọng nói",
    labelEn: "General & Voice",
    descVi: "Hành vi hội thoại, phím gửi, tốc độ đọc TTS và phím tắt nhanh.",
    descEn: "Conversation behavior, send key, TTS speed, and keyboard shortcuts.",
    keywords: "general voice tts speed auto title learner profile artifacts enter shortcut chung giong noi phim tat",
    externalTab: "chat-general",
    icon: <Sliders className="h-4 w-4" />,
  },
  {
    id: "appearance",
    group: "studio_system",
    labelVi: "Giao diện",
    labelEn: "Appearance",
    descVi: "Tinh chỉnh màu nhấn, kiểu bong bóng, phông chữ, cỡ chữ, độ rộng và chi tiết hiển thị đoạn chat.",
    descEn: "Customize chat accent, message style, typography, column width, and display details.",
    keywords: "appearance visual ui theme color accent bubble flat card font size line height width density avatar giao dien mau chu bong bong",
    externalTab: "chat-appearance",
    icon: <Palette className="h-4 w-4" />,
  },
  {
    id: "usage",
    group: "studio_system",
    labelVi: "Chi phí & Token",
    labelEn: "Usage & Cost",
    descVi: "Theo dõi lưu lượng token, chi phí ước tính theo ngày/model/bề mặt và ngưỡng cảnh báo ngân sách.",
    descEn: "Track token volume, estimated spend by day/model/surface, and soft monthly budget alerts.",
    keywords: "usage cost token budget spend analytics chart chi phi ngan sach thong ke",
    externalTab: "diagnostics",
    icon: <Coins className="h-4 w-4" />,
  },
  {
    id: "data",
    group: "studio_system",
    labelVi: "Dữ liệu & Lịch sử",
    labelEn: "Data & History",
    descVi: "Thống kê, sao lưu toàn bộ hội thoại (.json/.md) và dọn dẹp lịch sử chat ngoài.",
    descEn: "Stats, export all standalone chats (.json/.md), and bulk history cleanup.",
    keywords: "data history export json markdown backup delete clear cleanup du lieu lich su xoa xuat",
    externalTab: "chat-data",
    icon: <Database className="h-4 w-4" />,
  },
  {
    id: "external",
    group: "studio_system",
    labelVi: "Cài đặt hệ thống",
    labelEn: "External Settings",
    descVi: "Truy cập nhanh toàn bộ trang Cài đặt ngoài (/settings) kèm nút quay lại phiên chat đang mở.",
    descEn: "Jump directly to any global Settings Hub page (/settings) with one-click return back to this chat.",
    keywords: "external settings hub global system profile fsrs rag keybindings json backup clipper cai dat ngoai he thong",
    externalTab: "overview",
    icon: <ExternalLink className="h-4 w-4" />,
  },
];

const VALID_TAB_IDS = new Set<string>(TABS.map((t) => t.id));

export function isValidChatSettingsTabId(
  value: string | null | undefined
): value is ChatSettingsTabId {
  return typeof value === "string" && VALID_TAB_IDS.has(value);
}
