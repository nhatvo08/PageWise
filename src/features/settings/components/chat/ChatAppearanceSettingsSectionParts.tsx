"use client";

import {
  Brain, Check, Eye, LayoutGrid, Maximize2, Palette, Sparkles, SunMoon, Type,
} from "lucide-react";
import type { ThemeMode } from "@/components/providers/AppProvider";
import {
  CHAT_ACCENT_PRESETS, getChatFontCssFamily,
  type ChatAppearanceSettings, type ChatContentWidth, type ChatFontFamily,
  type ChatMessageStyle,
} from "../../chat-settings-types";
import type { AppSettingsValues } from "../../types";
import { MiniSwitch } from "./AppearanceSwitch";

const THEME_OPTIONS: Array<{
  mode: ThemeMode;
  labelVi: string;
  labelEn: string;
  bg: string;
  border: string;
}> = [
  { mode: "light", labelVi: "Sáng", labelEn: "Light", bg: "#fafaf8", border: "#e5e2d9" },
  { mode: "sepia", labelVi: "Giấy ấm", labelEn: "Sepia", bg: "#f5eedf", border: "#dfd2ba" },
  { mode: "dark", labelVi: "Tối", labelEn: "Dark", bg: "#141413", border: "#2e2d29" },
];

const MESSAGE_STYLES: Array<{
  id: ChatMessageStyle;
  titleVi: string;
  titleEn: string;
  descVi: string;
  descEn: string;
}> = [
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
];

const FONT_OPTIONS: Array<{ id: ChatFontFamily; label: string }> = [
  { id: "sans", label: "Sans" },
  { id: "serif", label: "Serif" },
  { id: "mono", label: "Mono" },
];

const WIDTH_OPTIONS: Array<{ id: ChatContentWidth; labelVi: string; labelEn: string }> = [
  { id: "narrow", labelVi: "Hẹp", labelEn: "Narrow" },
  { id: "standard", labelVi: "Chuẩn", labelEn: "Standard" },
  { id: "wide", labelVi: "Rộng", labelEn: "Wide" },
  { id: "full", labelVi: "Tối đa", labelEn: "Max" },
];

export function ThemeAccentSection({
  isVi,
  theme,
  ap,
  onThemeChange,
  onPatch,
}: {
  isVi: boolean;
  theme: ThemeMode;
  ap: ChatAppearanceSettings;
  onThemeChange: (mode: ThemeMode) => void;
  onPatch: (patch: Partial<ChatAppearanceSettings>, immediate?: boolean) => void;
}) {
  return (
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
              onClick={() => onThemeChange(opt.mode)}
              className="flex items-center gap-2.5 rounded-2xl border px-3 py-2 text-xs font-medium cursor-pointer transition-all"
              style={{
                backgroundColor: active ? "var(--accent-soft)" : "var(--bg-primary)",
                borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                color: active ? "var(--accent)" : "var(--text-primary)",
              }}
            >
              <span
                className="h-4 w-4 rounded-full border shrink-0"
                style={{ backgroundColor: opt.bg, borderColor: opt.border }}
              />
              <span>{isVi ? opt.labelVi : opt.labelEn}</span>
            </button>
          );
        })}
      </div>

      <div
        className="rounded-2xl border p-3.5 space-y-2"
        style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
          <Palette className="h-3.5 w-3.5 opacity-75" />
          <span>
            {isVi ? "Màu nhấn & Bong bóng (riêng khung chat)" : "Accent & Bubble Tint (Chat only)"}
          </span>
        </span>
        <div className="flex flex-wrap gap-2">
          {CHAT_ACCENT_PRESETS.map((preset) => {
            const active = ap.accentPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onPatch({ accentPreset: preset.id })}
                className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "var(--bg-secondary)",
                  borderColor: active ? "var(--accent)" : "var(--border-subtle)",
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
  );
}

export function MessageStyleSection({
  isVi,
  messageStyle,
  onPatch,
}: {
  isVi: boolean;
  messageStyle: ChatMessageStyle;
  onPatch: (patch: Partial<ChatAppearanceSettings>, immediate?: boolean) => void;
}) {
  return (
    <section className="space-y-2.5">
      <div className="flex items-center gap-1.5">
        <LayoutGrid className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
        <span
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {isVi ? "Kiểu hiển thị tin nhắn" : "Message Style"}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {MESSAGE_STYLES.map((opt) => {
          const active = messageStyle === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onPatch({ messageStyle: opt.id })}
              className="rounded-2xl border p-3 text-left cursor-pointer transition-all"
              style={{
                backgroundColor: active ? "var(--accent-soft)" : "var(--bg-primary)",
                borderColor: active ? "var(--accent)" : "var(--border-subtle)",
              }}
            >
              <div
                className="text-xs font-semibold"
                style={{ color: active ? "var(--accent)" : "var(--text-primary)" }}
              >
                {isVi ? opt.titleVi : opt.titleEn}
              </div>
              <div className="mt-0.5 text-[11px] leading-snug" style={{ color: "var(--text-muted)" }}>
                {isVi ? opt.descVi : opt.descEn}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function TypographyLayoutSection({
  isVi,
  ap,
  density,
  onPatch,
  onDensityChange,
}: {
  isVi: boolean;
  ap: ChatAppearanceSettings;
  density: AppSettingsValues["chatMessageDensity"];
  onPatch: (patch: Partial<ChatAppearanceSettings>, immediate?: boolean) => void;
  onDensityChange: (density: AppSettingsValues["chatMessageDensity"]) => void;
}) {
  return (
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
        <div
          className="rounded-2xl border p-3.5 space-y-2"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        >
          <div className="text-xs font-semibold">{isVi ? "Phông chữ" : "Font Family"}</div>
          <div
            className="grid grid-cols-3 gap-1 rounded-xl p-1 text-[11px]"
            style={{ backgroundColor: "var(--bg-secondary)" }}
          >
            {FONT_OPTIONS.map((f) => {
              const active = ap.fontFamily === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onPatch({ fontFamily: f.id })}
                  className="rounded-lg py-1.5 font-medium cursor-pointer transition-colors"
                  style={{
                    fontFamily: getChatFontCssFamily(f.id),
                    backgroundColor: active ? "var(--bg-elevated)" : "transparent",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        <div
          className="rounded-2xl border p-3.5 space-y-2"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        >
          <div className="text-xs font-semibold">{isVi ? "Mật độ tin nhắn" : "Message Density"}</div>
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
                  onClick={() => onDensityChange(opt.id)}
                  className="rounded-lg py-1.5 font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? "var(--bg-elevated)" : "transparent",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div
          className="rounded-2xl border p-3.5 space-y-1.5"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold">{isVi ? "Cỡ chữ" : "Font Size"}</span>
            <span className="font-mono font-semibold" style={{ color: "var(--accent)" }}>
              {ap.fontSize}px
            </span>
          </div>
          <input
            type="range"
            min={13}
            max={18}
            step={0.5}
            value={ap.fontSize}
            onChange={(e) => onPatch({ fontSize: Number(e.target.value) }, false)}
            className="w-full accent-[var(--accent)]"
          />
        </div>

        <div
          className="rounded-2xl border p-3.5 space-y-1.5"
          style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold">{isVi ? "Giãn dòng" : "Line Height"}</span>
            <span className="font-mono font-semibold" style={{ color: "var(--accent)" }}>
              {ap.lineHeight.toFixed(2)}
            </span>
          </div>
          <input
            type="range"
            min={1.4}
            max={1.9}
            step={0.05}
            value={ap.lineHeight}
            onChange={(e) => onPatch({ lineHeight: Number(e.target.value) }, false)}
            className="w-full accent-[var(--accent)]"
          />
        </div>
      </div>

      <div
        className="rounded-2xl border p-3.5 space-y-2"
        style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <Maximize2 className="h-3.5 w-3.5 opacity-75" />
          <span>{isVi ? "Độ rộng khung đọc chat" : "Chat Column Width"}</span>
        </div>
        <div
          className="grid grid-cols-4 gap-1 rounded-xl p-1 text-[11px]"
          style={{ backgroundColor: "var(--bg-secondary)" }}
        >
          {WIDTH_OPTIONS.map((w) => {
            const active = ap.contentWidth === w.id;
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => onPatch({ contentWidth: w.id })}
                className="rounded-lg py-1.5 font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? "var(--bg-elevated)" : "transparent",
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
  );
}

export function DisplayDetailsSection({
  isVi,
  ap,
  onPatch,
}: {
  isVi: boolean;
  ap: ChatAppearanceSettings;
  onPatch: (patch: Partial<ChatAppearanceSettings>, immediate?: boolean) => void;
}) {
  return (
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
          onToggle={() => onPatch({ showAvatars: !ap.showAvatars })}
        />
        <MiniSwitch
          icon={<Type className="h-3.5 w-3.5" />}
          label={isVi ? "Hiện tên Model & Provider" : "Show Model & Provider"}
          checked={ap.showModelBadge}
          onToggle={() => onPatch({ showModelBadge: !ap.showModelBadge })}
        />
        <MiniSwitch
          icon={<Eye className="h-3.5 w-3.5" />}
          label={isVi ? "Hiện thời gian & số token" : "Show latency & token count"}
          checked={ap.showTokenUsage}
          onToggle={() => onPatch({ showTokenUsage: !ap.showTokenUsage })}
        />
        <MiniSwitch
          icon={<Brain className="h-3.5 w-3.5" />}
          label={isVi ? "Mở sẵn khối Suy luận (Thinking)" : "Expand Thinking block by default"}
          checked={ap.expandThinkingByDefault}
          onToggle={() => onPatch({ expandThinkingByDefault: !ap.expandThinkingByDefault })}
        />
      </div>
    </section>
  );
}
