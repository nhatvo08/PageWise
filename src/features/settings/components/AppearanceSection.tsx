"use client";

import { ArrowRight, BookOpen, Check, RotateCcw, Sliders, Sparkles } from "lucide-react";
import {
  useApp,
  type ReaderFont,
  type ThemeMode,
} from "@/components/providers/AppProvider";

const THEME_CARDS: Array<{
  mode: ThemeMode;
  bg: string;
  surface: string;
  text: string;
  accent: string;
  border: string;
}> = [
  {
    mode: "dark",
    bg: "#0b0d11",
    surface: "#141821",
    text: "#f2f4f8",
    accent: "#8db4ff",
    border: "#1c2230",
  },
  {
    mode: "light",
    bg: "#fbfcfd",
    surface: "#ffffff",
    text: "#0f172a",
    accent: "#2563eb",
    border: "#e4e8f0",
  },
  {
    mode: "sepia",
    bg: "#f5eedf",
    surface: "#fbf6eb",
    text: "#2d2419",
    accent: "#7a4b2a",
    border: "#dfd2ba",
  },
];

const FONT_OPTIONS: Array<{
  id: ReaderFont;
  label: string;
  cssFamily: string;
}> = [
  { id: "serif", label: "Serif", cssFamily: "Georgia, Cambria, serif" },
  {
    id: "sans",
    label: "Sans-serif",
    cssFamily: "ui-sans-serif, system-ui, sans-serif",
  },
  {
    id: "mono",
    label: "Monospace",
    cssFamily: "ui-monospace, SFMono-Regular, monospace",
  },
];

function ThemeAndLanguageSection({
  onManualTheme,
  onOpenThemeStudio,
}: {
  onManualTheme?: () => void;
  onOpenThemeStudio?: () => void;
}) {
  const { theme, setTheme, locale, setLocale, t } = useApp();

  return (
    <section
      className="rounded-xl border p-5 sm:p-6 space-y-5"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-start gap-2.5">
        <Sliders
          className="h-5 w-5 mt-0.5 shrink-0"
          style={{ color: "var(--accent)" }}
        />
        <div>
          <h2 className="text-base font-semibold">{t("appearanceSection")}</h2>
          <p className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
            {t("appearanceSubtitle")}
          </p>
        </div>
      </div>

      {/* Theme Preview Cards */}
      <div className="space-y-2">
        <label className="block text-xs font-semibold">
          {t("themeSectionLabel")}
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {THEME_CARDS.map((card) => {
            const active = theme === card.mode;
            const label =
              card.mode === "light"
                ? t("themeLight")
                : card.mode === "sepia"
                  ? t("themeSepia")
                  : t("themeDark");
            return (
              <button
                key={card.mode}
                type="button"
                onClick={() => {
                  onManualTheme?.();
                  setTheme(card.mode);
                }}
                className="text-left rounded-xl border p-3 cursor-pointer transition-all"
                style={{
                  backgroundColor: active
                    ? "var(--accent-soft)"
                    : "var(--bg-primary)",
                  borderColor: active
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                }}
              >
                {/* Mini UI Swatch */}
                <div
                  className="rounded-lg border p-2.5 mb-2.5 space-y-1.5"
                  style={{
                    backgroundColor: card.bg,
                    borderColor: card.border,
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="h-2 w-12 rounded-full"
                      style={{ backgroundColor: card.text, opacity: 0.75 }}
                    />
                    <span
                      className="h-2.5 w-6 rounded-full"
                      style={{ backgroundColor: card.accent }}
                    />
                  </div>
                  <div
                    className="rounded p-1.5 space-y-1"
                    style={{ backgroundColor: card.surface }}
                  >
                    <div
                      className="h-1.5 w-4/5 rounded-full"
                      style={{ backgroundColor: card.text, opacity: 0.45 }}
                    />
                    <div
                      className="h-1.5 w-3/5 rounded-full"
                      style={{ backgroundColor: card.text, opacity: 0.25 }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span
                    className="text-xs font-semibold"
                    style={{
                      color: active ? "var(--accent)" : "var(--text-primary)",
                    }}
                  >
                    {label}
                  </span>
                  {active && (
                    <Check
                      className="h-3.5 w-3.5"
                      style={{ color: "var(--accent)" }}
                    />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Theme Studio Shortcut Banner */}
      {onOpenThemeStudio && (
        <div
          className="rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <span
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-semibold">
                {locale === "vi"
                  ? "Muốn giao diện sáng tạo & cá tính hơn?"
                  : "Want more creative & custom UI themes?"}
              </div>
              <p className="text-[11px] mt-0.5" style={{ color: "var(--text-secondary)" }}>
                {locale === "vi"
                  ? "Mở Studio Giao diện với 12 chủ đề nghệ thuật, hiệu ứng kính mờ, không gian nền & trình tạo theme riêng."
                  : "Open UI Theme Studio with 12 handcrafted presets, glass/bento surfaces, backdrops & custom palette builder."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenThemeStudio}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer shrink-0"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            <span>{locale === "vi" ? "Mở Studio Giao diện" : "Open Theme Studio"}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Language */}
      <div className="space-y-2">
        <label className="block text-xs font-semibold">
          {t("languageLabel")}
        </label>
        <div className="grid grid-cols-2 max-w-sm gap-2.5">
          {(["vi", "en"] as const).map((lang) => {
            const active = locale === lang;
            return (
              <button
                key={lang}
                type="button"
                onClick={() => setLocale(lang)}
                className="rounded-lg border px-3 py-2.5 text-xs font-semibold cursor-pointer transition-colors"
                style={{
                  backgroundColor: active
                    ? "var(--accent-soft)"
                    : "var(--bg-primary)",
                  borderColor: active
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                {lang === "vi" ? "Tiếng Việt" : "English"}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function ReaderTypographySection() {
  const { typography, setTypography, t } = useApp();

  const previewFontFamily =
    FONT_OPTIONS.find((f) => f.id === typography.fontFamily)?.cssFamily ??
    FONT_OPTIONS[0].cssFamily;

  return (
    <section
      className="rounded-xl border p-5 sm:p-6 space-y-5"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <BookOpen
            className="h-5 w-5 mt-0.5 shrink-0"
            style={{ color: "var(--accent)" }}
          />
          <div>
            <h2 className="text-base font-semibold">
              {t("readerTypographyTitle")}
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
              {t("readerTypographySubtitle")}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            setTypography({ fontFamily: "serif", fontSize: 17, lineHeight: 1.75 })
          }
          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:opacity-80"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{t("readerResetBtn")}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Font Family */}
        <div className="space-y-1.5">
          <label className="block text-xs font-medium">
            {t("readerFontLabel")}
          </label>
          <div className="flex gap-1.5">
            {FONT_OPTIONS.map((opt) => {
              const active = typography.fontFamily === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTypography({ fontFamily: opt.id })}
                  className="flex-1 rounded-lg border px-2 py-2 text-xs font-medium cursor-pointer"
                  style={{
                    fontFamily: opt.cssFamily,
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "var(--bg-primary)",
                    borderColor: active
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Font Size */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label className="font-medium">{t("readerFontSizeLabel")}</label>
            <span className="font-mono" style={{ color: "var(--accent)" }}>
              {typography.fontSize}px
            </span>
          </div>
          <input
            type="range"
            min={14}
            max={22}
            step={1}
            value={typography.fontSize}
            onChange={(e) =>
              setTypography({ fontSize: parseInt(e.target.value, 10) || 17 })
            }
            className="w-full accent-[var(--accent)] mt-2"
          />
        </div>

        {/* Line Height */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label className="font-medium">{t("readerLineHeightLabel")}</label>
            <span className="font-mono" style={{ color: "var(--accent)" }}>
              {typography.lineHeight.toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            min={1.4}
            max={2.1}
            step={0.05}
            value={typography.lineHeight}
            onChange={(e) =>
              setTypography({ lineHeight: parseFloat(e.target.value) || 1.75 })
            }
            className="w-full accent-[var(--accent)] mt-2"
          />
        </div>
      </div>

      {/* Live Reading Preview */}
      <div
        className="rounded-xl border p-5 space-y-2"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div
          className="text-[10px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {t("readerPreviewLabel")}
        </div>
        <div
          style={{
            fontFamily: previewFontFamily,
            fontSize: `${typography.fontSize}px`,
            lineHeight: typography.lineHeight,
          }}
        >
          <h3 className="font-semibold mb-1">{t("readerPreviewHeading")}</h3>
          <p style={{ color: "var(--text-secondary)" }}>
            {t("readerPreviewBody")}
          </p>
        </div>
      </div>
    </section>
  );
}

export function AppearanceSection({
  onManualTheme,
  onOpenThemeStudio,
}: {
  onManualTheme?: () => void;
  onOpenThemeStudio?: () => void;
} = {}) {
  return (
    <div className="space-y-6">
      <ThemeAndLanguageSection
        onManualTheme={onManualTheme}
        onOpenThemeStudio={onOpenThemeStudio}
      />
      <ReaderTypographySection />
    </div>
  );
}
