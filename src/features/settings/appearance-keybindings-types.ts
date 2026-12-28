/**
 * Client-safe types, design-token helpers, keybinding catalog, conflict detection,
 * and built-in Settings Profile presets for Phase 4.
 * Zero raw CSS injection — only validated design token variables.
 */

export type GlobalAccentMode =
  | "default"
  | "blue"
  | "emerald"
  | "indigo"
  | "amber"
  | "rose"
  | "custom";

export type UiDensityMode = "comfortable" | "compact";

export type AppFontFamilyMode = "system" | "inter" | "serif" | "mono";

export interface AppAppearanceSettings {
  accentMode: GlobalAccentMode;
  customAccentHex: string;
  uiDensity: UiDensityMode;
  appFontFamily: AppFontFamilyMode;
  reducedMotion: boolean;
  followSystemTheme: boolean;
}

export const DEFAULT_APP_APPEARANCE_SETTINGS: AppAppearanceSettings = {
  accentMode: "default",
  customAccentHex: "#2563eb",
  uiDensity: "comfortable",
  appFontFamily: "system",
  reducedMotion: false,
  followSystemTheme: false,
};

export const GLOBAL_ACCENT_PRESETS: ReadonlyArray<{
  id: Exclude<GlobalAccentMode, "custom">;
  labelVi: string;
  labelEn: string;
  swatch: string;
  light: string;
  dark: string;
}> = [
  { id: "default", labelVi: "Mặc định Theme", labelEn: "Theme default", swatch: "#64748b", light: "", dark: "" },
  { id: "blue", labelVi: "Xanh dương", labelEn: "Blue", swatch: "#2563eb", light: "#2563eb", dark: "#60a5fa" },
  { id: "emerald", labelVi: "Lục bảo", labelEn: "Emerald", swatch: "#10b981", light: "#059669", dark: "#34d399" },
  { id: "indigo", labelVi: "Indigo", labelEn: "Indigo", swatch: "#6366f1", light: "#4f46e5", dark: "#818cf8" },
  { id: "amber", labelVi: "Hổ phách", labelEn: "Amber", swatch: "#d97706", light: "#b45309", dark: "#fbbf24" },
  { id: "rose", labelVi: "San hô", labelEn: "Rose", swatch: "#e11d48", light: "#be123c", dark: "#fb7185" },
];

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function isValidHexColor(raw: unknown): raw is string {
  return typeof raw === "string" && HEX_COLOR_RE.test(raw.trim());
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function pickContrastForeground(hex: string): string {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? "#0f172a" : "#ffffff";
}

export function parseAppAppearanceSettings(
  raw: string | undefined
): AppAppearanceSettings {
  if (!raw || !raw.trim()) return { ...DEFAULT_APP_APPEARANCE_SETTINGS };
  try {
    const p = JSON.parse(raw) as Partial<AppAppearanceSettings>;
    const accentMode: GlobalAccentMode =
      p.accentMode === "blue" ||
      p.accentMode === "emerald" ||
      p.accentMode === "indigo" ||
      p.accentMode === "amber" ||
      p.accentMode === "rose" ||
      p.accentMode === "custom"
        ? p.accentMode
        : "default";
    const appFontFamily: AppFontFamilyMode =
      p.appFontFamily === "inter" ||
      p.appFontFamily === "serif" ||
      p.appFontFamily === "mono"
        ? p.appFontFamily
        : "system";
    return {
      accentMode,
      customAccentHex: isValidHexColor(p.customAccentHex)
        ? p.customAccentHex.trim().toLowerCase()
        : DEFAULT_APP_APPEARANCE_SETTINGS.customAccentHex,
      uiDensity: p.uiDensity === "compact" ? "compact" : "comfortable",
      appFontFamily,
      reducedMotion: p.reducedMotion === true,
      followSystemTheme: p.followSystemTheme === true,
    };
  } catch {
    return { ...DEFAULT_APP_APPEARANCE_SETTINGS };
  }
}

export function buildGlobalAccentVars(
  settings: AppAppearanceSettings,
  themeMode: "light" | "dark" | "sepia"
): Record<string, string> | null {
  if (settings.accentMode === "default") return null;
  let accent = "";
  if (settings.accentMode === "custom") {
    accent = isValidHexColor(settings.customAccentHex)
      ? settings.customAccentHex
      : DEFAULT_APP_APPEARANCE_SETTINGS.customAccentHex;
  } else {
    const found = GLOBAL_ACCENT_PRESETS.find((p) => p.id === settings.accentMode);
    if (!found) return null;
    accent = themeMode === "dark" ? found.dark : found.light;
  }
  if (!isValidHexColor(accent)) return null;
  return {
    "--accent": accent,
    "--accent-soft": hexToRgba(accent, themeMode === "dark" ? 0.18 : 0.12),
    "--accent-foreground": pickContrastForeground(accent),
  };
}

export function applyGlobalAppearanceTokens(
  settings: AppAppearanceSettings,
  themeMode: "light" | "dark" | "sepia"
): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (settings.reducedMotion) {
    root.setAttribute("data-reduced-motion", "true");
  } else {
    root.removeAttribute("data-reduced-motion");
  }
  if (settings.uiDensity === "compact") {
    root.setAttribute("data-ui-density", "compact");
  } else {
    root.removeAttribute("data-ui-density");
  }
  if (settings.appFontFamily !== "inter") {
    root.setAttribute("data-app-font", settings.appFontFamily);
  } else {
    root.removeAttribute("data-app-font");
  }
  const vars = buildGlobalAccentVars(settings, themeMode);
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      root.style.setProperty(k, v);
    }
  } else {
    root.style.removeProperty("--accent");
    root.style.removeProperty("--accent-soft");
    root.style.removeProperty("--accent-foreground");
  }
}

export type KeybindingActionId =
  | "openCommandPalette"
  | "toggleQuickChat"
  | "focusSettingsSearch"
  | "toggleSidebar"
  | "newNote"
  | "newChat"
  | "startFlashcardReview"
  | "toggleTheme"
  | "toggleSelfStudyFocus";

export interface KeybindingDescriptor {
  readonly id: KeybindingActionId;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly descVi: string;
  readonly descEn: string;
  readonly defaultShortcut: string;
}

export const KEYBINDING_CATALOG: readonly KeybindingDescriptor[] = [
  {
    id: "openCommandPalette",
    labelVi: "Mở Command Palette",
    labelEn: "Open Command Palette",
    descVi: "Tìm nhanh tài liệu, ghi chú và điều hướng toàn ứng dụng.",
    descEn: "Jump to documents, notes, and actions anywhere.",
    defaultShortcut: "Ctrl+K",
  },
  {
    id: "toggleQuickChat",
    labelVi: "Mở/đóng Quick Chat",
    labelEn: "Toggle Quick Chat",
    descVi: "Mở ngăn kéo AI Chat nhanh từ mọi trang.",
    descEn: "Open or hide the floating Quick Chat drawer.",
    defaultShortcut: "Alt+C",
  },
  {
    id: "focusSettingsSearch",
    labelVi: "Tìm trong Cài đặt",
    labelEn: "Focus Settings Search",
    descVi: "Đưa con trỏ vào ô tìm kiếm fuzzy ở trang /settings.",
    descEn: "Focus the fuzzy search input on /settings.",
    defaultShortcut: "/",
  },
  {
    id: "toggleSidebar",
    labelVi: "Ẩn/hiện thanh bên",
    labelEn: "Toggle Sidebar",
    descVi: "Mở rộng vùng đọc/soạn thảo bằng cách ẩn thanh bên.",
    descEn: "Toggle workspace sidebar visibility.",
    defaultShortcut: "Ctrl+B",
  },
  {
    id: "newNote",
    labelVi: "Tạo ghi chú mới",
    labelEn: "Create New Note",
    descVi: "Mở ngay trình soạn thảo ghi chú trống trong Vault.",
    descEn: "Create a blank Markdown note in the Vault.",
    defaultShortcut: "Alt+N",
  },
  {
    id: "newChat",
    labelVi: "Tạo cuộc trò chuyện AI mới",
    labelEn: "New Standalone Chat",
    descVi: "Bắt đầu phiên hội thoại mới trong AI Chat Studio.",
    descEn: "Start a fresh conversation in AI Chat Studio.",
    defaultShortcut: "Alt+Shift+C",
  },
  {
    id: "startFlashcardReview",
    labelVi: "Bắt đầu ôn Flashcards",
    labelEn: "Start Flashcard Review",
    descVi: "Chuyển nhanh vào phiên ôn tập FSRS đến hạn.",
    descEn: "Jump straight into due FSRS flashcards.",
    defaultShortcut: "Alt+R",
  },
  {
    id: "toggleTheme",
    labelVi: "Đổi Theme Sáng / Tối / Sepia",
    labelEn: "Cycle Theme Mode",
    descVi: "Xoay vòng nhanh giữa Dark, Light và Sepia.",
    descEn: "Cycle between Dark, Light, and Sepia themes.",
    defaultShortcut: "Alt+T",
  },
  {
    id: "toggleSelfStudyFocus",
    labelVi: "Bật/tắt Chế độ Tự học thuần (Tắt AI)",
    labelEn: "Toggle Self-Study Focus Mode (AI-Off)",
    descVi: "Chuyển nhanh giữa tự học 0-AI và chế độ có trợ lý AI.",
    descEn: "Quickly switch between 0-AI focus mode and AI-assisted study.",
    defaultShortcut: "Alt+Shift+F",
  },
];

export type KeybindingsMap = Partial<Record<KeybindingActionId, string>>;

const VALID_KEYBINDING_IDS = new Set<string>(KEYBINDING_CATALOG.map((k) => k.id));

export function normalizeShortcutLabel(raw: string): string {
  return raw
    .split("+")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const lower = part.toLowerCase();
      if (lower === "control" || lower === "ctrl" || lower === "cmdorctrl") return "Ctrl";
      if (lower === "meta" || lower === "cmd" || lower === "command") return "Meta";
      if (lower === "alt" || lower === "option") return "Alt";
      if (lower === "shift") return "Shift";
      if (part.length === 1) return part.toUpperCase();
      return part;
    })
    .join("+");
}

export function parseKeybindingsMap(raw: string | undefined): KeybindingsMap {
  if (!raw || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: KeybindingsMap = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (!VALID_KEYBINDING_IDS.has(key) || typeof val !== "string") continue;
      const norm = normalizeShortcutLabel(val).slice(0, 32);
      if (norm) out[key as KeybindingActionId] = norm;
    }
    return out;
  } catch {
    return {};
  }
}

export function getEffectiveKeybindings(overrides: KeybindingsMap): Record<KeybindingActionId, string> {
  const result = {} as Record<KeybindingActionId, string>;
  for (const item of KEYBINDING_CATALOG) {
    result[item.id] = overrides[item.id] || item.defaultShortcut;
  }
  return result;
}

export function findKeybindingConflicts(
  overrides: KeybindingsMap
): Array<{ shortcut: string; actionIds: KeybindingActionId[] }> {
  const effective = getEffectiveKeybindings(overrides);
  const byShortcut = new Map<string, KeybindingActionId[]>();
  for (const [id, shortcut] of Object.entries(effective) as Array<[KeybindingActionId, string]>) {
    const key = shortcut.toLowerCase();
    const list = byShortcut.get(key) ?? [];
    list.push(id);
    byShortcut.set(key, list);
  }
  const conflicts: Array<{ shortcut: string; actionIds: KeybindingActionId[] }> = [];
  for (const list of byShortcut.values()) {
    if (list.length > 1) {
      conflicts.push({ shortcut: effective[list[0]], actionIds: list });
    }
  }
  return conflicts;
}

export interface BuiltinProfilePreset {
  readonly id: string;
  readonly nameVi: string;
  readonly nameEn: string;
  readonly descVi: string;
  readonly descEn: string;
  readonly settings: Record<string, string | number | boolean>;
}

export const BUILTIN_PROFILE_PRESETS: readonly BuiltinProfilePreset[] = [
  {
    id: "exam-crunch",
    nameVi: "Ôn thi nước rút",
    nameEn: "Exam Crunch",
    descVi: "90 phút/ngày, thẻ mới 40, retention FSRS 94%, giải thích ngắn gọn & trọng tâm.",
    descEn: "90 min/day, 40 new cards, 94% FSRS retention, concise exam-focused explanations.",
    settings: {
      dailyGoalMinutes: 90,
      explanationStyle: "concise",
      fsrsDailyNewLimit: 40,
      fsrsDailyReviewLimit: 300,
      fsrsLeechThreshold: 4,
      fsrsAdvancedSettings: JSON.stringify({
        requestRetention: 0.94,
        maximumInterval: 180,
        enableFuzz: true,
        enableShortTerm: true,
        leechAction: "flag",
        customWeights: "",
        quizDecayGraceDays: 7,
        quizDecayRatePerDay: 0.015,
        quizDecayFloor: 0.65,
        studyPlanMaxSteps: 6,
        studyPlanMinutesPerCard: 0.6,
        quizDefaultCount: 12,
        quizDefaultDifficulty: "hard",
      }),
    },
  },
  {
    id: "deep-research",
    nameVi: "Đọc nghiên cứu sâu",
    nameEn: "Deep Research",
    descVi: "RAG mở rộng (10 đoạn, rerank + query rewrite + neighbor), phong cách học thuật.",
    descEn: "Expanded RAG context (10 chunks, rerank + rewrite + neighbors), academic style.",
    settings: {
      explanationStyle: "academic",
      preserveEnglishTerms: true,
      ragSettings: JSON.stringify({
        rrfK: 60,
        vectorWeight: 1.3,
        ftsWeight: 1.0,
        retrievalLimit: 10,
        crossDocLimit: 14,
        maxPerDocument: 5,
        enableRerank: true,
        enableQueryRewrite: true,
        expandNeighbors: true,
        chunkSizeChars: 1600,
        chunkOverlapChars: 250,
        autoEmbedOnUpload: true,
        ocrLanguage: "auto",
        ocrAutoFallback: true,
      }),
      quickAiSettings: JSON.stringify({
        defaultMaxTokens: 6144,
        actionMaxTokens: { explain: null, summarize: null, translate: null, ask: null, flashcard: null },
        detailLevel: "deep",
        translateTargetLang: "auto",
        maxSelectedChars: 12000,
        maxContextChars: 10000,
        closeOnEscape: false,
        fontSize: 13.5,
        bgOpacity: 98,
        bgBlur: true,
        visibleActions: { explain: true, summarize: true, translate: true, ask: true, flashcard: true },
      }),
    },
  },
  {
    id: "token-saver",
    nameVi: "Tiết kiệm token",
    nameEn: "Token Saver",
    descVi: "Ngắn gọn, giảm đoạn RAG & tắt rerank/query rewrite phụ để tối ưu tốc độ và chi phí.",
    descEn: "Concise replies, tighter RAG pool, and fewer helper calls for speed and lower cost.",
    settings: {
      explanationStyle: "concise",
      ragSettings: JSON.stringify({
        rrfK: 60,
        vectorWeight: 1.15,
        ftsWeight: 1.0,
        retrievalLimit: 4,
        crossDocLimit: 6,
        maxPerDocument: 3,
        enableRerank: false,
        enableQueryRewrite: false,
        expandNeighbors: false,
        chunkSizeChars: 1200,
        chunkOverlapChars: 150,
        autoEmbedOnUpload: true,
        ocrLanguage: "auto",
        ocrAutoFallback: true,
      }),
      quickAiSettings: JSON.stringify({
        defaultMaxTokens: 1536,
        actionMaxTokens: { explain: null, summarize: null, translate: null, ask: null, flashcard: null },
        detailLevel: "concise",
        translateTargetLang: "auto",
        maxSelectedChars: 4000,
        maxContextChars: 2000,
        closeOnEscape: false,
        fontSize: 13.5,
        bgOpacity: 98,
        bgBlur: true,
        visibleActions: { explain: true, summarize: true, translate: true, ask: true, flashcard: true },
      }),
    },
  },
];

export function shortcutFromEvent(e: KeyboardEvent): string | null {
  if (e.key === "Control" || e.key === "Shift" || e.key === "Alt" || e.key === "Meta") {
    return null;
  }
  const parts: string[] = [];
  if (e.ctrlKey) parts.push("Ctrl");
  if (e.metaKey) parts.push("Meta");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey && e.key.length > 1) parts.push("Shift");
  else if (e.shiftKey && parts.length > 0) parts.push("Shift");
  const key = e.key === " " ? "Space" : e.key.length === 1 ? e.key.toUpperCase() : e.key;
  parts.push(key);
  return normalizeShortcutLabel(parts.join("+"));
}

export function matchesShortcut(event: KeyboardEvent, shortcut: string) {
  if (event.defaultPrevented || event.isComposing || event.repeat) return false;
  if (
    event.target instanceof HTMLElement &&
    event.target.closest(
      'input, textarea, select, [contenteditable="true"], [role="textbox"], [role="dialog"], .cm-editor'
    )
  ) {
    return false;
  }
  const label = shortcutFromEvent(event);
  return label === shortcut || (label === "Meta+K" && shortcut === "Ctrl+K");
}
