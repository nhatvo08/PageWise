export type QuickAiDetailLevel = "concise" | "complete" | "deep";
export type QuickAiTranslateLang =
  | "auto"
  | "vi"
  | "en"
  | "ja"
  | "zh"
  | "fr"
  | "ko";
export type QuickAiPopoverAction =
  | "explain"
  | "summarize"
  | "translate"
  | "ask"
  | "flashcard";

export interface QuickAiActionMaxTokens {
  explain: number | null;
  summarize: number | null;
  translate: number | null;
  ask: number | null;
  flashcard: number | null;
}

export interface QuickAiSettings {
  defaultMaxTokens: number;
  actionMaxTokens: QuickAiActionMaxTokens;
  detailLevel: QuickAiDetailLevel;
  translateTargetLang: QuickAiTranslateLang;
  maxSelectedChars: number;
  maxContextChars: number;
  closeOnEscape: boolean;
  fontSize: number;
  bgOpacity: number;
  bgBlur: boolean;
  visibleActions: Record<QuickAiPopoverAction, boolean>;
}

export const QUICK_AI_LIMITS = {
  MIN_MAX_TOKENS: 512,
  MAX_MAX_TOKENS: 16384,
  MIN_SELECTED_CHARS: 1000,
  MAX_SELECTED_CHARS: 24000,
  MIN_CONTEXT_CHARS: 0,
  MAX_CONTEXT_CHARS: 20000,
  MIN_FONT_SIZE: 12,
  MAX_FONT_SIZE: 18,
  MIN_BG_OPACITY: 75,
  MAX_BG_OPACITY: 100,
} as const;

export const DEFAULT_QUICK_AI_SETTINGS: QuickAiSettings = {
  defaultMaxTokens: 4096,
  actionMaxTokens: {
    explain: null,
    summarize: null,
    translate: null,
    ask: null,
    flashcard: null,
  },
  detailLevel: "complete",
  translateTargetLang: "auto",
  maxSelectedChars: 8000,
  maxContextChars: 6000,
  closeOnEscape: false,
  fontSize: 13.5,
  bgOpacity: 98,
  bgBlur: true,
  visibleActions: {
    explain: true,
    summarize: true,
    translate: true,
    ask: true,
    flashcard: true,
  },
};

function clampInt(
  raw: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function clampHalf(
  raw: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n * 2) / 2));
}

function parseOptionalTokens(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(
    QUICK_AI_LIMITS.MAX_MAX_TOKENS,
    Math.max(QUICK_AI_LIMITS.MIN_MAX_TOKENS, Math.round(n))
  );
}

export function parseQuickAiSettings(raw: string | undefined): QuickAiSettings {
  if (!raw || !raw.trim()) {
    return {
      ...DEFAULT_QUICK_AI_SETTINGS,
      actionMaxTokens: { ...DEFAULT_QUICK_AI_SETTINGS.actionMaxTokens },
      visibleActions: { ...DEFAULT_QUICK_AI_SETTINGS.visibleActions },
    };
  }
  try {
    const p = JSON.parse(raw) as Partial<QuickAiSettings>;
    const detailLevel: QuickAiDetailLevel =
      p.detailLevel === "concise" ||
      p.detailLevel === "complete" ||
      p.detailLevel === "deep"
        ? p.detailLevel
        : DEFAULT_QUICK_AI_SETTINGS.detailLevel;

    const translateTargetLang: QuickAiTranslateLang =
      p.translateTargetLang === "auto" ||
      p.translateTargetLang === "vi" ||
      p.translateTargetLang === "en" ||
      p.translateTargetLang === "ja" ||
      p.translateTargetLang === "zh" ||
      p.translateTargetLang === "fr" ||
      p.translateTargetLang === "ko"
        ? p.translateTargetLang
        : DEFAULT_QUICK_AI_SETTINGS.translateTargetLang;

    const rawActionTokens = (p.actionMaxTokens ?? {}) as Partial<
      Record<QuickAiPopoverAction, unknown>
    >;
    const rawVisible = (p.visibleActions ?? {}) as Partial<
      Record<QuickAiPopoverAction, unknown>
    >;

    return {
      defaultMaxTokens: clampInt(
        p.defaultMaxTokens,
        QUICK_AI_LIMITS.MIN_MAX_TOKENS,
        QUICK_AI_LIMITS.MAX_MAX_TOKENS,
        DEFAULT_QUICK_AI_SETTINGS.defaultMaxTokens
      ),
      actionMaxTokens: {
        explain: parseOptionalTokens(rawActionTokens.explain),
        summarize: parseOptionalTokens(rawActionTokens.summarize),
        translate: parseOptionalTokens(rawActionTokens.translate),
        ask: parseOptionalTokens(rawActionTokens.ask),
        flashcard: parseOptionalTokens(rawActionTokens.flashcard),
      },
      detailLevel,
      translateTargetLang,
      maxSelectedChars: clampInt(
        p.maxSelectedChars,
        QUICK_AI_LIMITS.MIN_SELECTED_CHARS,
        QUICK_AI_LIMITS.MAX_SELECTED_CHARS,
        DEFAULT_QUICK_AI_SETTINGS.maxSelectedChars
      ),
      maxContextChars: clampInt(
        p.maxContextChars,
        QUICK_AI_LIMITS.MIN_CONTEXT_CHARS,
        QUICK_AI_LIMITS.MAX_CONTEXT_CHARS,
        DEFAULT_QUICK_AI_SETTINGS.maxContextChars
      ),
      closeOnEscape: p.closeOnEscape === true,
      fontSize: clampHalf(
        p.fontSize,
        QUICK_AI_LIMITS.MIN_FONT_SIZE,
        QUICK_AI_LIMITS.MAX_FONT_SIZE,
        DEFAULT_QUICK_AI_SETTINGS.fontSize
      ),
      bgOpacity: clampInt(
        p.bgOpacity,
        QUICK_AI_LIMITS.MIN_BG_OPACITY,
        QUICK_AI_LIMITS.MAX_BG_OPACITY,
        DEFAULT_QUICK_AI_SETTINGS.bgOpacity
      ),
      bgBlur: p.bgBlur !== false,
      visibleActions: {
        explain: rawVisible.explain !== false,
        summarize: rawVisible.summarize !== false,
        translate: rawVisible.translate !== false,
        ask: rawVisible.ask !== false,
        flashcard: rawVisible.flashcard !== false,
      },
    };
  } catch {
    return {
      ...DEFAULT_QUICK_AI_SETTINGS,
      actionMaxTokens: { ...DEFAULT_QUICK_AI_SETTINGS.actionMaxTokens },
      visibleActions: { ...DEFAULT_QUICK_AI_SETTINGS.visibleActions },
    };
  }
}

export function resolveQuickAiMaxTokens(
  settings: QuickAiSettings,
  action: QuickAiPopoverAction
): number {
  const override = settings.actionMaxTokens[action];
  if (typeof override === "number" && Number.isFinite(override) && override > 0) {
    return Math.min(
      QUICK_AI_LIMITS.MAX_MAX_TOKENS,
      Math.max(QUICK_AI_LIMITS.MIN_MAX_TOKENS, Math.round(override))
    );
  }
  return Math.min(
    QUICK_AI_LIMITS.MAX_MAX_TOKENS,
    Math.max(QUICK_AI_LIMITS.MIN_MAX_TOKENS, Math.round(settings.defaultMaxTokens))
  );
}
