/**
 * Built-in PageWise Settings Registry bootstrap (client-safe).
 * Populates `settingsRegistry` and `settingsSectionRegistry` from `@/core`.
 */

import {
  settingsRegistry, settingsSectionRegistry, type SettingDefinition,
  type SettingsSectionDescriptor,
} from "@/core";
import { PHASE2_SETTINGS_SECTIONS, PHASE2_SETTING_DEFINITIONS } from "./registry-phase2";
import { PHASE3_SETTINGS_SECTIONS, PHASE3_SETTING_DEFINITIONS } from "./registry-phase3";
import { PHASE4_SETTINGS_SECTIONS, PHASE4_SETTING_DEFINITIONS } from "./registry-phase4";
import { PHASE5_SETTINGS_SECTIONS, PHASE5_SETTING_DEFINITIONS } from "./registry-phase5";
import { featureDefinitions, featureDescriptors } from "./feature-catalog";
import { DEFAULT_APP_SETTINGS } from "./types";
import { GENERAL_DEFINITIONS } from "./general-definitions";
import { CHAT_DEFINITIONS } from "./chat-definitions";
import { TOOL_DEFINITIONS } from "./tool-definitions";

let initialized = false;

export const BUILTIN_SETTINGS_SECTIONS: readonly SettingsSectionDescriptor[] = [
  // AI & Models
  {
    id: "ai-providers",
    category: "ai",
    labelVi: "Nhà cung cấp & vai trò",
    labelEn: "Providers & Roles",
    descVi: "Kết nối AI và chọn mô hình cho từng tác vụ.",
    descEn: "Manage AI API connections, models, and the 4 core roles (Chat, Fast, Vision, Embedding).",
    order: 10,
    keywords: "provider api key openai gemini claude ollama deepseek model routing role",
  },
  // Chat Studio (consolidated from ChatSettingsModal)
  {
    id: "chat-general",
    category: "chat",
    labelVi: "Chung & Giọng nói",
    labelEn: "General & Voice",
    descVi: "Model mặc định, hành vi hội thoại, phím gửi, Artifacts và tốc độ đọc TTS.",
    descEn: "Default models, conversation behavior, send key, artifacts, and TTS playback rate.",
    order: 20,
    keywords: "chat general voice tts speed auto title learner profile artifacts enter shortcut",
  },
  {
    id: "chat-appearance",
    category: "chat",
    labelVi: "Giao diện Chat",
    labelEn: "Chat Appearance",
    descVi: "Màu nhấn, kiểu bong bóng, phông chữ, cỡ chữ, độ rộng cột và chi tiết tin nhắn.",
    descEn: "Chat accent color, message style, font, size, width, and message metadata.",
    order: 21,
    keywords: "chat appearance bubble flat card accent font size line height width density avatar",
  },
  {
    id: "chat-tools",
    category: "chat",
    labelVi: "Công cụ & Quyền",
    labelEn: "Tools & Permissions",
    descVi: "Bật/tắt công cụ mặc định và phân quyền chi tiết trên kho tri thức PageWise.",
    descEn: "Default tool capabilities and granular PageWise workspace permissions.",
    order: 22,
    keywords: "tools web search url code sandbox workspace permissions library notes courses MCP plugin server extension tiện ích",
  },
  {
    id: "chat-rules",
    category: "chat",
    labelVi: "Quy tắc & Bộ nhớ AI",
    labelEn: "Rules & Memory",
    descVi: "Global System Prompt, Custom Rules bật/tắt và Bộ nhớ cá nhân hóa cho Chat AI.",
    descEn: "Global System Prompt, toggleable custom rules, and persistent AI memory items.",
    order: 23,
    keywords: "rules system prompt memory instructions quy tac bo nho",
  },
  {
    id: "chat-workflows",
    category: "chat",
    labelVi: "Lệnh nhanh (/)",
    labelEn: "Slash Workflows (/)",
    descVi: "Tạo lệnh / tùy chỉnh kèm mẫu {{input}} và ẩn/hiện các lệnh mặc định.",
    descEn: "Create custom / slash commands with {{input}} templates and toggle built-ins.",
    order: 24,
    keywords: "slash commands workflows prompt template lenh nhanh",
  },
  { id: "chat-skills", category: "chat", order: 25,
    labelVi: "Kỹ năng AI", labelEn: "AI skills", descVi: "Tạo, nhập và xuất kỹ năng cho trợ lý.", descEn: "Create, import and export assistant skills.", keywords: "skill.md" },
  { id: "chat-data", category: "chat", order: 26,
    labelVi: "Dữ liệu trò chuyện", labelEn: "Chat data", descVi: "Thống kê, xuất và xóa lịch sử chat.", descEn: "Statistics, export and delete conversation history." },
  { id: "canvas", category: "knowledge", order: 48,
    labelVi: "Bảng vẽ Canvas", labelEn: "Notes canvas", descVi: "Chuột, bàn di, bắt dính và bản đồ thu nhỏ.", descEn: "Mouse, trackpad, snapping and minimap." },
  // Quick AI
  {
    id: "quick-ai",
    category: "quick-ai",
    labelVi: "Thẻ AI khi chọn văn bản",
    labelEn: "Selection Quick AI",
    descVi: "Hạn mức token, mức độ chi tiết, ngôn ngữ dịch, giao diện thẻ nổi & nút nhanh.",
    descEn: "Token limits, detail level, translation target, floating card UX, and action buttons.",
    order: 30,
    keywords: "quick ai selection popover highlight translate explain summarize flashcard token",
  },
  // Learning & FSRS
  {
    id: "learner-profile",
    category: "learning",
    labelVi: "Hồ sơ học tập AI",
    labelEn: "AI Learner Profile",
    descVi: "Trình độ nền, phong cách giải thích, thuật ngữ tiếng Anh & hướng dẫn tùy chỉnh.",
    descEn: "Knowledge level, explanation style, English terminology, and custom study instructions.",
    order: 40,
    keywords: "learner profile level beginner intermediate advanced style concise balanced academic",
  },
  {
    id: "fsrs-study",
    category: "learning",
    labelVi: "Lịch ôn & mục tiêu",
    labelEn: "FSRS & Study Goals",
    descVi: "Mục tiêu phút/ngày, giới hạn thẻ mới/ôn, ngưỡng Leech và Bury Siblings.",
    descEn: "Daily goal, new/review card caps, leech threshold, and sibling burying.",
    order: 41,
    keywords: "fsrs spaced repetition flashcard daily goal new review leech bury siblings",
  },
  // Appearance & Input
  {
    id: "appearance-general",
    category: "appearance",
    labelVi: "Hiển thị & ngôn ngữ",
    labelEn: "Theme, Language & Reader",
    descVi: "Chủ đề màu sắc (Light/Dark/Sepia), ngôn ngữ giao diện và kiểu chữ đọc tài liệu.",
    descEn: "Color theme (Light/Dark/Sepia), interface language, and reader typography.",
    order: 60,
    keywords: "theme dark light sepia locale language vietnamese english font serif sans mono reader",
  },
  // Data & Profiles
  {
    id: "json-editor",
    category: "data",
    labelVi: "Bộ cấu hình & JSON",
    labelEn: "JSON Editor & Profiles",
    descVi: "Lưu bộ cấu hình, nhập hoặc xuất JSON và khôi phục mặc định.",
    descEn: "Inspect and edit raw settings JSON (secrets stripped), export/import profiles, and reset.",
    order: 70,
    keywords: "json editor raw config export import profile preset backup reset",
    minTier: "advanced",
  },
];

export const BUILTIN_SETTING_DEFINITIONS: readonly SettingDefinition[] = [
  ...GENERAL_DEFINITIONS,
  ...CHAT_DEFINITIONS,
  ...TOOL_DEFINITIONS,
];

export function ensureBuiltinSettingsRegistered(): void {
  if (initialized) return;
  initialized = true;
  settingsSectionRegistry.registerMany([
    ...BUILTIN_SETTINGS_SECTIONS,
    ...PHASE2_SETTINGS_SECTIONS,
    ...PHASE3_SETTINGS_SECTIONS,
    ...PHASE4_SETTINGS_SECTIONS,
    ...PHASE5_SETTINGS_SECTIONS,
    ...featureDescriptors,
  ]);
  settingsRegistry.registerMany([
    ...BUILTIN_SETTING_DEFINITIONS,
    ...PHASE2_SETTING_DEFINITIONS,
    ...PHASE3_SETTING_DEFINITIONS,
    ...PHASE4_SETTING_DEFINITIONS,
    ...PHASE5_SETTING_DEFINITIONS,
    ...featureDefinitions,
  ].map(def => ({
    ...def,
    defaultValue: DEFAULT_APP_SETTINGS[def.id as keyof typeof DEFAULT_APP_SETTINGS] ?? def.defaultValue,
  })));
}

/** Auto-register on import so client and server always share the same catalog. */
ensureBuiltinSettingsRegistered();
