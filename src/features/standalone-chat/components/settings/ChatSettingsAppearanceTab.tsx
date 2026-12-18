"use client";

import React from "react";
import {
  Brain,
  Check,
  Eye,
  LayoutGrid,
  Maximize2,
  Palette,
  RotateCcw,
  Sparkles,
  SunMoon,
  Type,
} from "lucide-react";
import { useApp, type ThemeMode } from "@/components/providers/AppProvider";
import {
  CHAT_ACCENT_PRESETS,
  DEFAULT_CHAT_APPEARANCE,
  getChatAccentCssVars,
  getChatFontCssFamily,
  type AppSettingsValues,
  type ChatAppearanceSettings,
  type ChatContentWidth,
  type ChatFontFamily,
  type ChatMessageStyle,
} from "@/features/settings";

interface ChatSettingsAppearanceTabProps {
  appSettings: AppSettingsValues;
  locale: "vi" | "en";
  onUpdate: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
}

const THEME_OPTIONS: Array<{
  mode: ThemeMode;
  labelVi: string;
  labelEn: string;
  bg: string;
  surface: string;
  border: string;
}> = [
  {
    mode: "light",
    labelVi: "Sáng",
    labelEn: "Light",
    bg: "#fafaf8",
    surface: "#ffffff",
    border: "#e5e2d9",
  },
  {
    mode: "sepia",
    labelVi: "Giấy ấm",
    labelEn: "Sepia",
    bg: "#f5eedf",
    surface: "#fbf6eb",
    border: "#dfd2ba",
  },
  {
    mode: "dark",
    labelVi: "Tối",
    labelEn: "Dark",
    bg: "#141413",
    surface: "#232220",
    border: "#2e2d29",
  },
];

function MiniSwitch({
  icon,
  label,
  checked,
  onToggle,
}: {
  icon: React.ReactNode;
  label: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <span className="inline-flex items-center gap-2 min-w-0">
        <span
          className="shrink-0"
          style={{ color: checked ? "var(--accent)" : "var(--text-muted)" }}
        >
          {icon}
        </span>
        <span className="truncate">{label}</span>
      </span>
      <span
        className="relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors"
        style={{
          backgroundColor: checked ? "var(--accent)" : "var(--border-strong)",
        }}
      >
        <span
          className="inline-block h-3 w-3 rounded-full bg-white shadow-xs transition-transform"
          style={{
            transform: checked ? "translateX(14px)" : "translateX(2px)",
          }}
        />
      </span>
    </button>
  );
}

export function ChatSettingsAppearanceTab({
  appSettings,
  locale,
  onUpdate,
}: ChatSettingsAppearanceTabProps) {
  const { theme, setTheme } = useApp();
  const isVi = locale === "vi";
  const ap = appSettings.chatAppearance;
  const density = appSettings.chatMessageDensity;

  const patchAppearance = (
    patch: Partial<ChatAppearanceSettings>,
    immediate = true
  ) => {
    onUpdate(
      { chatAppearance: { ...ap, ...patch } },
      { immediate }
    );
  };

  const resetAppearance = () => {
    onUpdate(
      {
        chatAppearance: { ...DEFAULT_CHAT_APPEARANCE },
        chatMessageDensity: "comfortable",
      },
      { immediate: true }
    );
  };

  const previewAccentVars = getChatAccentCssVars(ap.accentPreset, theme);
  const previewFont = getChatFontCssFamily(ap.fontFamily);
  const userUsesAccentFill = ap.accentPreset !== "default" && ap.messageStyle === "bubble";

  return (
    <div className="space-y-5">
      {/* Live Mini-Preview */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Eye className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
            <span
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              {isVi ? "Xem trước trực tiếp" : "Live Preview"}
            </span>
          </div>
          <button
            type="button"
            onClick={resetAppearance}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
            style={{ color: "var(--text-muted)" }}
          >
            <RotateCcw className="h-3 w-3" />
            <span>{isVi ? "Đặt lại mặc định" : "Reset defaults"}</span>
          </button>
        </div>

        <div
          className={`rounded-2xl border p-4 ${
            density === "compact" ? "space-y-2.5" : "space-y-4"
          }`}
          style={{
            ...(previewAccentVars as React.CSSProperties | undefined),
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            fontFamily: previewFont,
          }}
        >
          {/* Sample User Message */}
          <div
            className={
              ap.messageStyle === "flat"
                ? "flex flex-col items-start"
                : "flex flex-col items-end"
            }
          >
            <div
              className={
                ap.messageStyle === "flat"
                  ? "w-full rounded-xl px-3 py-2 border-l-2"
                  : ap.messageStyle === "card"
                    ? "max-w-[88%] rounded-2xl border px-3.5 py-2.5 shadow-xs"
                    : "max-w-[85%] rounded-3xl border px-3.5 py-2"
              }
              style={{
                fontSize: `${ap.fontSize}px`,
                lineHeight: ap.lineHeight,
                backgroundColor: userUsesAccentFill
                  ? "var(--accent-soft)"
                  : ap.messageStyle === "flat"
                    ? "var(--bg-secondary)"
                    : "var(--bg-elevated)",
                borderColor:
                  ap.messageStyle === "flat"
                    ? "var(--accent)"
                    : userUsesAccentFill
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              {isVi
                ? "Tóm tắt nguyên lý hoạt động của Spaced Repetition trong 1 câu?"
                : "Summarize how Spaced Repetition works in one sentence?"}
            </div>
          </div>

          {/* Sample Assistant Message */}
          <div
            className={
              ap.messageStyle === "card"
                ? "rounded-2xl border p-3.5 space-y-2 shadow-xs"
                : "space-y-1.5"
            }
            style={
              ap.messageStyle === "card"
                ? {
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }
                : undefined
            }
          >
            {(ap.showAvatars || ap.showModelBadge) && (
              <div className="flex items-center gap-2 text-xs">
                {ap.showAvatars && (
                  <div
                    className="flex h-5 w-5 items-center justify-center rounded-full shrink-0"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    <Sparkles className="h-3 w-3" />
                  </div>
                )}
                {ap.showModelBadge && (
                  <>
                    <span className="font-semibold">gemini-2.5-pro</span>
                    <span
                      className="text-[10.5px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Google AI
                    </span>
                  </>
                )}
              </div>
            )}
            <div
              className={
                ap.showAvatars && ap.messageStyle !== "card" ? "pl-7" : ""
              }
              style={{
                fontSize: `${ap.fontSize}px`,
                lineHeight: ap.lineHeight,
                color: "var(--text-primary)",
              }}
            >
              {isVi
                ? "Ôn tập ngay trước thời điểm não sắp quên giúp củng cố trí nhớ dài hạn với số lần lặp ít nhất."
                : "Reviewing information right before you forget it strengthens long-term retention with minimal repetition."}
            </div>
            {ap.showTokenUsage && (
              <div
                className={`text-[10px] font-mono ${
                  ap.showAvatars && ap.messageStyle !== "card" ? "pl-7" : ""
                }`}
                style={{ color: "var(--text-muted)" }}
              >
                1.2s · 184 tok
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Theme & Chat Accent */}
      <section className="space-y-3">
        <div className="flex items-center gap-1.5">
          <SunMoon className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            {isVi ? "Chủ đề & Màu nhấn khung chat" : "Theme & Chat Accent"}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {THEME_OPTIONS.map((opt) => {
            const active = theme === opt.mode;
            return (
              <button
                key={opt.mode}
                type="button"
                onClick={() => setTheme(opt.mode)}
                className="flex items-center gap-2.5 rounded-2xl border px-3 py-2 text-xs font-medium cursor-pointer transition-all"
                style={{
                  backgroundColor: active
                    ? "var(--accent-soft)"
                    : "var(--bg-primary)",
                  borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                  color: active ? "var(--accent)" : "var(--text-primary)",
                }}
              >
                <span
                  className="h-4 w-4 rounded-full border shrink-0"
                  style={{
                    backgroundColor: opt.bg,
                    borderColor: opt.border,
                  }}
                />
                <span>{isVi ? opt.labelVi : opt.labelEn}</span>
              </button>
            );
          })}
        </div>

        {/* Scoped Chat Accent Swatches */}
        <div
          className="rounded-2xl border p-3.5 space-y-2"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Palette className="h-3.5 w-3.5 opacity-75" />
              <span>
                {isVi
                  ? "Màu nhấn & Bong bóng (riêng khung chat)"
                  : "Accent & Bubble Tint (Chat only)"}
              </span>
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {CHAT_ACCENT_PRESETS.map((preset) => {
              const active = ap.accentPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => patchAppearance({ accentPreset: preset.id })}
                  className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "var(--bg-secondary)",
                    borderColor: active
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  <span
                    className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full"
                    style={{ backgroundColor: preset.swatch }}
                  >
                    {active && <Check className="h-2.5 w-2.5 text-white" />}
                  </span>
                  <span>{isVi ? preset.labelVi : preset.labelEn}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Message Layout Style */}
      <section className="space-y-2.5">
        <div className="flex items-center gap-1.5">
          <LayoutGrid
            className="h-3.5 w-3.5"
            style={{ color: "var(--accent)" }}
          />
          <span
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            {isVi ? "Kiểu hiển thị tin nhắn" : "Message Style"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {(
            [
              {
                id: "bubble",
                titleVi: "Bong bóng hiện đại",
                titleEn: "Modern Bubbles",
                descVi: "User căn phải bo tròn, AI căn trái thoáng sạch",
                descEn: "Right-aligned user pill, clean unboxed AI reply",
              },
              {
                id: "flat",
                titleVi: "Tối giản Antigravity",
                titleEn: "Antigravity Flat",
                descVi: "Căn trái đồng nhất như tài liệu, viền nhấn tinh tế",
                descEn: "Document-like left-aligned stream with accent bar",
              },
              {
                id: "card",
                titleVi: "Thẻ tách biệt",
                titleEn: "Elevated Cards",
                descVi: "Cả User & AI nằm trong thẻ nổi tách rõ từng lượt",
                descEn: "Distinct bordered cards for both user and AI turns",
              },
            ] as Array<{
              id: ChatMessageStyle;
              titleVi: string;
              titleEn: string;
              descVi: string;
              descEn: string;
            }>
          ).map((opt) => {
            const active = ap.messageStyle === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => patchAppearance({ messageStyle: opt.id })}
                className="rounded-2xl border p-3 text-left cursor-pointer transition-all"
                style={{
                  backgroundColor: active
                    ? "var(--accent-soft)"
                    : "var(--bg-primary)",
                  borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                }}
              >
                <div
                  className="text-xs font-semibold"
                  style={{
                    color: active ? "var(--accent)" : "var(--text-primary)",
                  }}
                >
                  {isVi ? opt.titleVi : opt.titleEn}
                </div>
                <div
                  className="mt-0.5 text-[11px] leading-snug"
                  style={{ color: "var(--text-muted)" }}
                >
                  {isVi ? opt.descVi : opt.descEn}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Typography & Layout */}
      <section className="space-y-3">
        <div className="flex items-center gap-1.5">
          <Type className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            {isVi ? "Chữ & Bố cục khung chat" : "Typography & Layout"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Font Family */}
          <div
            className="rounded-2xl border p-3.5 space-y-2"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="text-xs font-semibold">
              {isVi ? "Phông chữ" : "Font Family"}
            </div>
            <div
              className="grid grid-cols-3 gap-1 rounded-xl p-1 text-[11px]"
              style={{ backgroundColor: "var(--bg-secondary)" }}
            >
              {(
                [
                  { id: "sans", label: "Sans" },
                  { id: "serif", label: "Serif" },
                  { id: "mono", label: "Mono" },
                ] as Array<{ id: ChatFontFamily; label: string }>
              ).map((f) => {
                const active = ap.fontFamily === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => patchAppearance({ fontFamily: f.id })}
                    className="rounded-lg py-1.5 font-medium cursor-pointer transition-colors"
                    style={{
                      fontFamily: getChatFontCssFamily(f.id),
                      backgroundColor: active
                        ? "var(--bg-elevated)"
                        : "transparent",
                      color: active ? "var(--accent)" : "var(--text-secondary)",
                    }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Message Density */}
          <div
            className="rounded-2xl border p-3.5 space-y-2"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="text-xs font-semibold">
              {isVi ? "Mật độ tin nhắn" : "Message Density"}
            </div>
            <div
              className="grid grid-cols-2 gap-1 rounded-xl p-1 text-[11px]"
              style={{ backgroundColor: "var(--bg-secondary)" }}
            >
              {(
                [
                  { id: "comfortable", label: isVi ? "Thoải mái" : "Comfortable" },
                  { id: "compact", label: isVi ? "Gọn gàng" : "Compact" },
                ] as const
              ).map((opt) => {
                const active = density === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onUpdate(
                        { chatMessageDensity: opt.id },
                        { immediate: true }
                      )
                    }
                    className="rounded-lg py-1.5 font-medium cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active
                        ? "var(--bg-elevated)"
                        : "transparent",
                      color: active ? "var(--accent)" : "var(--text-secondary)",
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Font Size Slider */}
          <div
            className="rounded-2xl border p-3.5 space-y-1.5"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold">
                {isVi ? "Cỡ chữ" : "Font Size"}
              </span>
              <span
                className="font-mono font-semibold"
                style={{ color: "var(--accent)" }}
              >
                {ap.fontSize}px
              </span>
            </div>
            <input
              type="range"
              min={13}
              max={18}
              step={0.5}
              value={ap.fontSize}
              onChange={(e) =>
                patchAppearance({ fontSize: Number(e.target.value) }, false)
              }
              className="w-full accent-[var(--accent)]"
            />
          </div>

          {/* Line Height Slider */}
          <div
            className="rounded-2xl border p-3.5 space-y-1.5"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold">
                {isVi ? "Giãn dòng" : "Line Height"}
              </span>
              <span
                className="font-mono font-semibold"
                style={{ color: "var(--accent)" }}
              >
                {ap.lineHeight.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min={1.4}
              max={1.9}
              step={0.05}
              value={ap.lineHeight}
              onChange={(e) =>
                patchAppearance({ lineHeight: Number(e.target.value) }, false)
              }
              className="w-full accent-[var(--accent)]"
            />
          </div>
        </div>

        {/* Content Width */}
        <div
          className="rounded-2xl border p-3.5 space-y-2"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Maximize2 className="h-3.5 w-3.5 opacity-75" />
            <span>{isVi ? "Độ rộng khung đọc chat" : "Chat Column Width"}</span>
          </div>
          <div
            className="grid grid-cols-4 gap-1 rounded-xl p-1 text-[11px]"
            style={{ backgroundColor: "var(--bg-secondary)" }}
          >
            {(
              [
                { id: "narrow", labelVi: "Hẹp", labelEn: "Narrow" },
                { id: "standard", labelVi: "Chuẩn", labelEn: "Standard" },
                { id: "wide", labelVi: "Rộng", labelEn: "Wide" },
                { id: "full", labelVi: "Tối đa", labelEn: "Max" },
              ] as Array<{
                id: ChatContentWidth;
                labelVi: string;
                labelEn: string;
              }>
            ).map((w) => {
              const active = ap.contentWidth === w.id;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => patchAppearance({ contentWidth: w.id })}
                  className="rounded-lg py-1.5 font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active
                      ? "var(--bg-elevated)"
                      : "transparent",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  {isVi ? w.labelVi : w.labelEn}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Display Details */}
      <section className="space-y-2">
        <div
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {isVi ? "Chi tiết hiển thị" : "Display Details"}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <MiniSwitch
            icon={<Sparkles className="h-3.5 w-3.5" />}
            label={isVi ? "Hiện Avatar AI" : "Show AI Avatar"}
            checked={ap.showAvatars}
            onToggle={() => patchAppearance({ showAvatars: !ap.showAvatars })}
          />
          <MiniSwitch
            icon={<Type className="h-3.5 w-3.5" />}
            label={isVi ? "Hiện tên Model & Provider" : "Show Model & Provider"}
            checked={ap.showModelBadge}
            onToggle={() =>
              patchAppearance({ showModelBadge: !ap.showModelBadge })
            }
          />
          <MiniSwitch
            icon={<Eye className="h-3.5 w-3.5" />}
            label={
              isVi ? "Hiện thời gian & số token" : "Show latency & token count"
            }
            checked={ap.showTokenUsage}
            onToggle={() =>
              patchAppearance({ showTokenUsage: !ap.showTokenUsage })
            }
          />
          <MiniSwitch
            icon={<Brain className="h-3.5 w-3.5" />}
            label={
              isVi
                ? "Mở sẵn khối Suy luận (Thinking)"
                : "Expand Thinking block by default"
            }
            checked={ap.expandThinkingByDefault}
            onToggle={() =>
              patchAppearance({
                expandThinkingByDefault: !ap.expandThinkingByDefault,
              })
            }
          />
        </div>
      </section>
    </div>
  );
}
