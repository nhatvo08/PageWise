"use client";

import React from "react";
import { Cpu, Database, Palette, Puzzle, Shield, Slash, Sliders, Sparkles, Wrench } from "lucide-react";
import { translations } from "@/lib/i18n/translations";

export type ChatSettingsTabId =
  | "general"
  | "appearance"
  | "models"
  | "tools"
  | "rules"
  | "skills"
  | "plugins"
  | "workflows"
  | "data";

interface TabDef {
  id: ChatSettingsTabId;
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
    labelVi: "Chung & Giọng nói",
    labelEn: "General & Voice",
    descVi: "Hành vi hội thoại, phím gửi, tốc độ đọc TTS và phím tắt nhanh.",
    descEn: "Conversation behavior, send key, TTS speed, and keyboard shortcuts.",
    keywords: "general voice tts speed auto title learner profile artifacts enter shortcut chung giong noi phim tat",
    icon: <Sliders className="h-4 w-4" />,
  },
  {
    id: "appearance",
    labelVi: "Giao diện",
    labelEn: "Appearance",
    descVi: "Tinh chỉnh màu nhấn, kiểu bong bóng, phông chữ, cỡ chữ, độ rộng và chi tiết hiển thị đoạn chat.",
    descEn: "Customize chat accent, message style, typography, column width, and display details.",
    keywords: "appearance visual ui theme color accent bubble flat card font size line height width density avatar giao dien mau chu bong bong",
    icon: <Palette className="h-4 w-4" />,
  },
  {
    id: "models",
    labelVi: "Models & Providers",
    labelEn: "Models & Providers",
    descVi: "Chọn model chính, model so sánh, mức suy luận và quản lý toàn bộ AI Providers.",
    descEn: "Configure primary/compare models, default reasoning effort, and manage AI Providers.",
    keywords: "model provider api key openai gemini claude ollama compare reasoning thinking suy luan",
    icon: <Cpu className="h-4 w-4" />,
  },
  {
    id: "tools",
    labelVi: "Công cụ & Quyền",
    labelEn: "Tools & Permissions",
    descVi: "Bật/tắt công cụ mặc định và phân quyền chi tiết cho kho tri thức PageWise.",
    descEn: "Configure default tool capabilities and granular PageWise workspace permissions.",
    keywords: "tools web search url code sandbox workspace permissions library notes courses cong cu quyen",
    icon: <Wrench className="h-4 w-4" />,
  },
  {
    id: "rules",
    labelVi: "Quy tắc, Trợ lý & Dự án",
    labelEn: "Rules, Assistants & Projects",
    descVi: "Global System Prompt, Quy tắc bật/tắt kiểu Antigravity, quản lý Trợ lý AI và Dự án.",
    descEn: "Global System Prompt, toggleable Custom Rules, AI Assistants, and Projects.",
    keywords: "rules system prompt custom instructions assistants personas projects quy tac tro ly du an",
    icon: <Shield className="h-4 w-4" />,
  },
  {
    id: "plugins",
    labelVi: "Extension Studio",
    labelEn: "Extension Studio",
    descVi: translations.vi.pluginSub,
    descEn: translations.en.pluginSub,
    keywords: "plugins extensions mcp json commands skills tools tien ich mo rong",
    icon: <Puzzle className="h-4 w-4" />,
  },
  {
    id: "skills",
    labelVi: "Kỹ năng AI (Skills)",
    labelEn: "AI Skills",
    descVi: "Tạo, chỉnh sửa toàn bộ Skills (kể cả Built-in), gắn tài liệu tham chiếu & Import/Export SKILL.md / ZIP.",
    descEn: "Create, customize all Skills (including built-in), manage references, and Import/Export SKILL.md / ZIP.",
    keywords: "skills skill.md progressive disclosure template ky nang chuyen mon import export",
    icon: <Sparkles className="h-4 w-4" />,
  },
  {
    id: "workflows",
    labelVi: "Lệnh nhanh (/)",
    labelEn: "Workflows (/)",
    descVi: "Tạo lệnh / tùy chỉnh kèm mẫu prompt {{input}} và ẩn/hiện các lệnh mặc định.",
    descEn: "Create custom / slash workflows with {{input}} templates and toggle built-in commands.",
    keywords: "slash commands workflows prompt template lenh nhanh /web /code /artifact",
    icon: <Slash className="h-4 w-4" />,
  },
  {
    id: "data",
    labelVi: "Dữ liệu & Lịch sử",
    labelEn: "Data & History",
    descVi: "Thống kê, sao lưu toàn bộ hội thoại (.json/.md) và dọn dẹp lịch sử chat ngoài.",
    descEn: "Stats, export all standalone chats (.json/.md), and bulk history cleanup.",
    keywords: "data history export json markdown backup delete clear cleanup du lieu lich su xoa xuat",
    icon: <Database className="h-4 w-4" />,
  },
];
