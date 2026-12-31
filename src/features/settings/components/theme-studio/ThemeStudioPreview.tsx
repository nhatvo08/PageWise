"use client";

import { AlertTriangle, BookOpen, CheckCircle2, Sparkles, Wand2 } from "lucide-react";
import {
  deriveAccentSoft,
  evaluatePaletteContrast,
  hexToRgba,
  type ContrastCheckItem,
  type UiThemeDefinition,
} from "../../theme-studio";

function fontCss(choice: UiThemeDefinition["style"]["headingFont"]): string | undefined {
  if (choice === "serif") return "var(--font-serif), Georgia, serif";
  if (choice === "mono") return "var(--font-mono), ui-monospace, monospace";
  if (choice === "sans") return "var(--font-sans), ui-sans-serif, system-ui, sans-serif";
  return undefined;
}

function radiusCss(scale: UiThemeDefinition["style"]["radiusScale"]): number {
  if (scale === "sharp") return 4;
  if (scale === "rounded") return 14;
  if (scale === "pill") return 18;
  return 10;
}

function atmosphereCss(theme: UiThemeDefinition): {
  backgroundImage?: string;
  backgroundSize?: string;
} {
  const { atmosphere, atmosphereIntensity, auroraColorA, auroraColorB } = theme.style;
  const factor =
    atmosphereIntensity === "vivid" ? 1.55 : atmosphereIntensity === "medium" ? 1.2 : 0.85;
  if (atmosphere === "aurora") {
    return {
      backgroundImage: `radial-gradient(24rem 14rem at 12% 0%, ${hexToRgba(auroraColorA, Math.min(0.42, 0.2 * factor))}, transparent 62%), radial-gradient(22rem 14rem at 92% 100%, ${hexToRgba(auroraColorB, Math.min(0.38, 0.16 * factor))}, transparent 60%)`,
    };
  }
  if (atmosphere === "dots") {
    return {
      backgroundImage: `radial-gradient(${hexToRgba(theme.palette.borderStrong, Math.min(0.75, 0.42 * factor))} 1.2px, transparent 1.2px)`,
      backgroundSize: "16px 16px",
    };
  }
  if (atmosphere === "grid") {
    const c = hexToRgba(theme.palette.borderStrong, Math.min(0.55, 0.28 * factor));
    return {
      backgroundImage: `linear-gradient(to right, ${c} 1px, transparent 1px), linear-gradient(to bottom, ${c} 1px, transparent 1px)`,
      backgroundSize: "20px 20px",
    };
  }
  return {};
}

const CHECK_LABELS: Record<ContrastCheckItem["id"], { vi: string; en: string }> = {
  textOnPrimary: { vi: "Chữ chính / Nền", en: "Text / Bg" },
  textOnElevated: { vi: "Chữ chính / Thẻ", en: "Text / Card" },
  secondaryOnPrimary: { vi: "Chữ phụ / Nền", en: "Subtext / Bg" },
  accentButton: { vi: "Nút nhấn (Accent)", en: "Accent Btn" },
};

export interface ThemeStudioPreviewProps {
  theme: UiThemeDefinition;
  locale: "vi" | "en";
  onAutoFixContrast?: () => void;
}

export function ThemeStudioPreview({
  theme,
  locale,
  onAutoFixContrast,
}: ThemeStudioPreviewProps) {
  const isVi = locale === "vi";
  const { palette, style } = theme;
  const checks = evaluatePaletteContrast(palette);
  const hasFail = checks.some((c) => !c.passed);
  const radius = radiusCss(style.radiusScale);
  const accentSoft = deriveAccentSoft(palette.accent, theme.baseMode);
  const atm = atmosphereCss(theme);
  const borderCol =
    style.borderContrast === "crisp" ? palette.borderStrong : palette.borderSubtle;
  const cardBg =
    style.surfaceStyle === "glass"
      ? hexToRgba(palette.bgElevated, theme.baseMode === "dark" ? 0.72 : 0.8)
      : palette.bgElevated;
  const cardShadow =
    style.surfaceStyle === "elevated"
      ? "0 8px 20px -8px rgba(0, 0, 0, 0.35)"
      : style.surfaceStyle === "soft"
        ? `0 10px 24px -10px ${hexToRgba(palette.accent, 0.28)}`
        : style.surfaceStyle === "glass"
          ? "0 8px 24px -12px rgba(0, 0, 0, 0.3)"
          : "none";

  return (
    <div className="space-y-3 min-w-0">
      {/* Interactive Miniature Workspace Mockup */}
      <div
        className="overflow-hidden border p-3 sm:p-4 transition-all"
        style={{
          borderRadius: `${radius + 2}px`,
          backgroundColor: palette.bgPrimary,
          borderColor: borderCol,
          color: palette.textPrimary,
          fontFamily: fontCss(style.bodyFont),
          ...atm,
        }}
      >
        <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-3">
          {/* Mini Sidebar */}
          <div
            className="border p-2.5 flex sm:flex-col gap-1.5 items-center sm:items-stretch justify-between sm:justify-start"
            style={{
              borderRadius: `${radius}px`,
              backgroundColor:
                style.surfaceStyle === "glass"
                  ? hexToRgba(palette.sidebarBg, theme.baseMode === "dark" ? 0.78 : 0.84)
                  : palette.sidebarBg,
              borderColor: borderCol,
              backdropFilter: style.surfaceStyle === "glass" ? "blur(10px)" : undefined,
            }}
          >
            <div className="flex items-center gap-2">
              <span
                className="inline-flex h-6 w-6 items-center justify-center shrink-0"
                style={{
                  borderRadius: `${Math.max(4, radius - 4)}px`,
                  backgroundColor: palette.accent,
                  color: palette.accentForeground,
                }}
              >
                <BookOpen className="h-3.5 w-3.5" />
              </span>
              <span
                className="text-xs font-bold tracking-tight truncate"
                style={{ fontFamily: fontCss(style.headingFont) }}
              >
                PageWise
              </span>
            </div>

            <div className="flex sm:flex-col gap-1 text-[11px]">
              <div
                className="px-2 py-1 font-medium truncate"
                style={{
                  borderRadius: `${Math.max(4, radius - 4)}px`,
                  backgroundColor: palette.navActiveBg,
                  color: palette.accent,
                }}
              >
                {isVi ? "Thư viện" : "Library"}
              </div>
              <div
                className="px-2 py-1 truncate hidden sm:block"
                style={{ color: palette.textSecondary }}
              >
                {isVi ? "Ghi chú Vault" : "Notes Vault"}
              </div>
              <div
                className="px-2 py-1 truncate hidden sm:block"
                style={{ color: palette.textMuted }}
              >
                Flashcards
              </div>
            </div>
          </div>

          {/* Mini Reading & Study Card */}
          <div
            className="border p-3.5 space-y-2.5 min-w-0"
            style={{
              borderRadius: `${radius}px`,
              backgroundColor: cardBg,
              borderColor: borderCol,
              boxShadow: cardShadow,
              backdropFilter: style.surfaceStyle === "glass" ? "blur(12px)" : undefined,
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div
                  className="text-[10px] font-semibold uppercase tracking-wider"
                  style={{ color: palette.textMuted }}
                >
                  {isVi ? "Xem trước trực tiếp" : "Live Workspace Preview"}
                </div>
                <h3
                  className="text-sm font-bold leading-snug"
                  style={{ fontFamily: fontCss(style.headingFont) }}
                >
                  {isVi
                    ? "Học chủ động & Ghi chú tri thức"
                    : "Active Learning & Knowledge Notes"}
                </h3>
              </div>
              <span
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold shrink-0"
                style={{
                  borderRadius: `${Math.max(4, radius - 2)}px`,
                  backgroundColor: palette.accent,
                  color: palette.accentForeground,
                }}
              >
                <Sparkles className="h-3 w-3" />
                <span>{isVi ? "Hỏi AI" : "Ask AI"}</span>
              </span>
            </div>

            <p className="text-xs leading-relaxed" style={{ color: palette.textSecondary }}>
              {isVi ? "Đánh dấu " : "Highlight "}
              <span
                className="px-1 rounded"
                style={{ backgroundColor: palette.hlYellow, color: palette.textPrimary }}
              >
                {isVi ? "ý chính" : "key ideas"}
              </span>{" "}
              {isVi ? "và liên kết " : "and link "}
              <span
                className="px-1 rounded"
                style={{ backgroundColor: palette.hlBlue, color: palette.textPrimary }}
              >
                {isVi ? "khái niệm" : "concepts"}
              </span>{" "}
              {isVi ? "với thẻ nhớ FSRS." : "to FSRS flashcards."}
            </p>

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span
                className="px-2 py-0.5 text-[10px] font-semibold"
                style={{
                  borderRadius: `${Math.max(4, radius - 4)}px`,
                  backgroundColor: accentSoft,
                  color: palette.accent,
                }}
              >
                {style.surfaceStyle} · {style.atmosphere}
              </span>
              <span
                className="px-2 py-0.5 text-[10px] font-mono border"
                style={{
                  borderRadius: `${Math.max(4, radius - 4)}px`,
                  backgroundColor: palette.bgSecondary,
                  borderColor: borderCol,
                  color: palette.textPrimary,
                }}
              >
                R(t) = e^(-t/S)
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Live WCAG 2.1 Contrast Monitor */}
      <div
        className="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: hasFail ? "var(--warning)" : "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {checks.map((c) => (
            <span
              key={c.id}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium"
              style={{
                backgroundColor: c.passed ? "var(--success-soft)" : "var(--warning-soft)",
                color: c.passed ? "var(--success)" : "var(--warning)",
              }}
            >
              {c.passed ? (
                <CheckCircle2 className="h-3 w-3 shrink-0" />
              ) : (
                <AlertTriangle className="h-3 w-3 shrink-0" />
              )}
              <span>{isVi ? CHECK_LABELS[c.id].vi : CHECK_LABELS[c.id].en}</span>
              <span className="font-mono font-semibold">
                {c.ratio}:1 ({c.level})
              </span>
            </span>
          ))}
        </div>

        {onAutoFixContrast && (
          <button
            type="button"
            onClick={onAutoFixContrast}
            className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer shrink-0 hover:opacity-85"
            style={{
              backgroundColor: hasFail ? "var(--accent)" : "var(--bg-elevated)",
              borderColor: hasFail ? "var(--accent)" : "var(--border-subtle)",
              color: hasFail ? "var(--accent-foreground)" : "var(--text-primary)",
            }}
          >
            <Wand2 className="h-3.5 w-3.5" />
            <span>{isVi ? "Tự động chuẩn hóa WCAG" : "Auto-fix WCAG Contrast"}</span>
          </button>
        )}
      </div>
    </div>
  );
}
