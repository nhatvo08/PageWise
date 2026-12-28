"use client";

import React from "react";
import {
  CalendarClock,
  Coins,
  Cpu,
  Database,
  Palette,
  Puzzle,
  Shield,
  Slash,
  Sliders,
  Sparkles,
  Wrench,
} from "lucide-react";
import { translations } from "@/lib/i18n/translations";

export type ChatSettingsTabId =
  | "general"
  | "appearance"
  | "models"
  | "usage"
  | "rules"
  | "data"
  | "tools"
  | "schedules"
  | "plugins"
  | "skills"
  | "workflows";

interface TabDef {
  id: ChatSettingsTabId;
  tier: "basic" | "advanced";
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
  keywords: string;
  icon: React.ReactNode;
}

export const TABS: TabDef[] = [
  {
    id: "general",
    tier: "basic",
    labelVi: "Chung & Giọng nói",
    labelEn: "General & Voice",
    descVi: "Hành vi hội thoại, phím gửi, tốc độ đọc TTS và phím tắt nhanh.",
    descEn: "Conversation behavior, send key, TTS speed, and keyboard shortcuts.",
    keywords: "general voice tts speed auto title learner profile artifacts enter shortcut chung giong noi phim tat",
    icon: <Sliders className="h-4 w-4" />,
  },
  {
    id: "appearance",
    tier: "basic",
    labelVi: "Giao diện",
    labelEn: "Appearance",
    descVi: "Tinh chỉnh màu nhấn, kiểu bong bóng, phông chữ, cỡ chữ, độ rộng và chi tiết hiển thị đoạn chat.",
    descEn: "Customize chat accent, message style, typography, column width, and display details.",
    keywords: "appearance visual ui theme color accent bubble flat card font size line height width density avatar giao dien mau chu bong bong",
    icon: <Palette className="h-4 w-4" />,
  },
  {
    id: "models",
    tier: "basic",
    labelVi: "Models & Routing",
    labelEn: "Models & Routing",
    descVi: "Chọn model chính, Smart Auto-Routing (Nhanh/Cân bằng/Chuyên sâu), model so sánh và quản lý Providers.",
    descEn: "Configure primary model, Smart Auto-Routing tiers, compare model, and AI Providers.",
    keywords: "model provider api key openai gemini claude ollama compare reasoning thinking suy luan routing auto",
    icon: <Cpu className="h-4 w-4" />,
  },
  {
    id: "usage",
    tier: "basic",
    labelVi: "Chi phí & Token",
    labelEn: "Usage & Cost",
    descVi: "Theo dõi lưu lượng token, chi phí ước tính theo ngày/model/bề mặt và ngưỡng cảnh báo ngân sách.",
    descEn: "Track token volume, estimated spend by day/model/surface, and soft monthly budget alerts.",
    keywords: "usage cost token budget spend analytics chart chi phi ngan sach thong ke",
    icon: <Coins className="h-4 w-4" />,
  },
  {
    id: "rules",
    tier: "basic",
    labelVi: "Quy tắc, Trợ lý & Dự án",
    labelEn: "Rules, Assistants & Projects",
    descVi: "Global System Prompt, Quy tắc bật/tắt, Bộ nhớ AI, Trợ lý AI và Dự án.",
    descEn: "Global System Prompt, toggleable Custom Rules, AI Memory, Assistants, and Projects.",
    keywords: "rules system prompt custom instructions assistants personas projects memory quy tac tro ly du an bo nho",
    icon: <Shield className="h-4 w-4" />,
  },
  {
    id: "data",
    tier: "basic",
    labelVi: "Dữ liệu & Lịch sử",
    labelEn: "Data & History",
    descVi: "Thống kê, sao lưu toàn bộ hội thoại (.json/.md) và dọn dẹp lịch sử chat ngoài.",
    descEn: "Stats, export all standalone chats (.json/.md), and bulk history cleanup.",
    keywords: "data history export json markdown backup delete clear cleanup du lieu lich su xoa xuat",
    icon: <Database className="h-4 w-4" />,
  },
  {
    id: "tools",
    tier: "advanced",
    labelVi: "Công cụ & Quyền",
    labelEn: "Tools & Permissions",
    descVi: "Bật/tắt công cụ mặc định và phân quyền chi tiết cho kho tri thức PageWise & MCP.",
    descEn: "Configure default tool capabilities and granular PageWise workspace & MCP permissions.",
    keywords: "tools web search url code sandbox workspace permissions library notes courses mcp cong cu quyen",
    icon: <Wrench className="h-4 w-4" />,
  },
  {
    id: "schedules",
    tier: "advanced",
    labelVi: "Lịch tự động (Briefings)",
    labelEn: "Scheduled Briefings",
    descVi: "Lập lịch chạy bản tin ôn tập FSRS/khái niệm yếu định kỳ kèm tự bù lịch khi mở ứng dụng.",
    descEn: "Schedule recurring FSRS & weak-concept study briefings with automatic catch-up on launch.",
    keywords: "schedule cron briefing daily weekly proactive automation lich tu dong ban tin on tap",
    icon: <CalendarClock className="h-4 w-4" />,
  },
  {
    id: "plugins",
    tier: "advanced",
    labelVi: "Extension Studio",
    labelEn: "Extension Studio",
    descVi: translations.vi.pluginSub,
    descEn: translations.en.pluginSub,
    keywords: "plugins extensions mcp json commands skills tools hooks secrets tien ich mo rong",
    icon: <Puzzle className="h-4 w-4" />,
  },
  {
    id: "skills",
    tier: "advanced",
    labelVi: "Kỹ năng AI (Skills)",
    labelEn: "AI Skills",
    descVi: "Tạo, chỉnh sửa toàn bộ Skills (kể cả Built-in), gắn tài liệu tham chiếu & Import/Export SKILL.md / ZIP.",
    descEn: "Create, customize all Skills (including built-in), manage references, and Import/Export SKILL.md / ZIP.",
    keywords: "skills skill.md progressive disclosure template ky nang chuyen mon import export",
    icon: <Sparkles className="h-4 w-4" />,
  },
  {
    id: "workflows",
    tier: "advanced",
    labelVi: "Lệnh nhanh (/)",
    labelEn: "Workflows (/)",
    descVi: "Tạo lệnh / tùy chỉnh kèm mẫu prompt {{input}} và ẩn/hiện các lệnh mặc định.",
    descEn: "Create custom / slash workflows with {{input}} templates and toggle built-in commands.",
    keywords: "slash commands workflows prompt template lenh nhanh /web /code /artifact",
    icon: <Slash className="h-4 w-4" />,
  },
];
