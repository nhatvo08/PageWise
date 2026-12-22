import type {
  SettingDefinition,
  SettingsSectionDescriptor,
} from "@/core";
import { DEFAULT_APP_APPEARANCE_SETTINGS } from "./appearance-keybindings-types";

export const PHASE4_SETTINGS_SECTIONS: readonly SettingsSectionDescriptor[] = [
  {
    id: "keybindings",
    category: "appearance",
    labelVi: "Phím tắt",
    labelEn: "Keybindings",
    descVi: "Gán lại phím tắt toàn cục và cảnh báo xung đột phím tự động.",
    descEn: "Remap global shortcuts with automatic conflict detection.",
    order: 61,
    keywords: "keyboard shortcut keybinding remap hotkeys phim tat",
    minTier: "advanced",
  },
  {
    id: "scope-overrides",
    category: "data",
    labelVi: "Theo môn học hoặc tài liệu",
    labelEn: "Course & Document Overrides",
    descVi: "Xem nguồn kế thừa (Default → Global → Course → Document) và ghi đè trực tiếp.",
    descEn: "Inspect layered inheritance and override settings per Course or Document.",
    order: 71,
    keywords: "override scope course document layer inheritance ghi de",
    minTier: "advanced",
  },
];

export const PHASE4_SETTING_DEFINITIONS: readonly SettingDefinition[] = [
  {
    id: "appAppearanceSettings",
    category: "appearance",
    section: "appearance-general",
    labelVi: "Màu nhấn, mật độ, chữ và chuyển động",
    labelEn: "Global appearance tokens",
    descVi: "Chọn màu, phông chữ, giảm chuyển động hoặc theo chủ đề hệ thống.",
    descEn: "Global accent palette or custom hex, UI density, app font, reduced motion & system theme.",
    tier: "basic",
    valueType: "json",
    defaultValue: DEFAULT_APP_APPEARANCE_SETTINGS,
    scopes: ["global"],
    keywords: "accent hex color density compact font reduced motion system theme",
  },
  {
    id: "keybindingsMap",
    category: "appearance",
    section: "keybindings",
    labelVi: "Bản đồ phím tắt tùy chỉnh",
    labelEn: "Custom keybindings map",
    descVi: "Ghi đè tổ hợp phím cho các thao tác chính trên toàn PageWise.",
    descEn: "Custom keyboard shortcut bindings for core PageWise actions.",
    tier: "advanced",
    valueType: "json",
    defaultValue: {},
    scopes: ["global"],
    keywords: "keybinding shortcut hotkey remap",
  },
];
