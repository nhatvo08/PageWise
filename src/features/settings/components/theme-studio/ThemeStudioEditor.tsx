"use client";

import { useState } from "react";
import { Check, Eye, Layers, Palette, Sliders, X } from "lucide-react";
import {
  autoFixPaletteContrast,
  isSafeHex6,
  type ThemeAtmosphere,
  type ThemeAtmosphereIntensity,
  type ThemeBaseMode,
  type ThemeBorderContrast,
  type ThemeCategory,
  type ThemeFontChoice,
  type ThemeRadiusScale,
  type ThemeScrollbarStyle,
  type ThemeSurfaceStyle,
  type UiThemeDefinition,
} from "../../theme-studio";
import { ThemePaletteEditor } from "./ThemePaletteEditor";
import { ThemeStudioPreview } from "./ThemeStudioPreview";

type EditorSubTab = "palette" | "surface" | "geometry";

export interface ThemeStudioEditorProps {
  draft: UiThemeDefinition;
  locale: "vi" | "en";
  isEditingExisting: boolean;
  livePreviewOnPage: boolean;
  onToggleLivePreview: (next: boolean) => void;
  onChange: (next: UiThemeDefinition) => void;
  onSave: () => void;
  onCancel: () => void;
}

function OptionPillGroup<T extends string>({
  label,
  value,
  options,
  onSelect,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ id: T; label: string; desc?: string }>;
  onSelect: (id: T) => void;
}) {
  return (
    <div className="space-y-1.5">
      <span className="block text-xs font-semibold">{label}</span>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {options.map((opt) => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(opt.id)}
              className="rounded-lg border px-2.5 py-2 text-left text-xs transition-colors cursor-pointer"
              style={{
                backgroundColor: active ? "var(--accent-soft)" : "var(--bg-primary)",
                borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                color: active ? "var(--accent)" : "var(--text-primary)",
              }}
            >
              <div className="font-semibold truncate">{opt.label}</div>
              {opt.desc && (
                <div
                  className="text-[10px] mt-0.5 truncate"
                  style={{ color: "var(--text-muted)" }}
                >
                  {opt.desc}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ThemeStudioEditor({
  draft,
  locale,
  isEditingExisting,
  livePreviewOnPage,
  onToggleLivePreview,
  onChange,
  onSave,
  onCancel,
}: ThemeStudioEditorProps) {
  const isVi = locale === "vi";
  const [subTab, setSubTab] = useState<EditorSubTab>("palette");

  const patchStyle = (patch: Partial<UiThemeDefinition["style"]>) => {
    onChange({ ...draft, style: { ...draft.style, ...patch } });
  };

  return (
    <div className="space-y-5">
      {/* Editor Header Bar */}
      <div
        className="rounded-xl border p-4 space-y-4"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">
              {isEditingExisting
                ? isVi
                  ? "Chỉnh sửa Theme tùy chỉnh"
                  : "Edit Custom Theme"
                : isVi
                  ? "Tạo Theme mới"
                  : "Create Custom Theme"}
            </h3>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
              {isVi
                ? "Mọi thay đổi đều được kiểm tra độ tương phản WCAG và lưu an toàn bằng design token."
                : "Every token is validated and WCAG-checked with zero raw CSS injection."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              role="switch"
              aria-checked={livePreviewOnPage}
              onClick={() => onToggleLivePreview(!livePreviewOnPage)}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: livePreviewOnPage ? "var(--accent-soft)" : "var(--bg-primary)",
                borderColor: livePreviewOnPage ? "var(--accent)" : "var(--border-subtle)",
                color: livePreviewOnPage ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{isVi ? "Thử trực tiếp toàn app" : "Live-preview on app"}</span>
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <X className="h-3.5 w-3.5" />
              <span>{isVi ? "Hủy" : "Cancel"}</span>
            </button>
            <button
              type="button"
              onClick={onSave}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              <Check className="h-3.5 w-3.5" />
              <span>{isVi ? "Lưu & Áp dụng" : "Save & Apply"}</span>
            </button>
          </div>
        </div>

        {/* Name, Base Mode & Category */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <label className="space-y-1 block">
            <span className="font-semibold block">
              {isVi ? "Tên Theme" : "Theme Name"}
            </span>
            <input
              type="text"
              value={draft.name}
              maxLength={48}
              onChange={(e) => onChange({ ...draft, name: e.target.value })}
              placeholder={isVi ? "VD: Đêm Sương Xanh" : "e.g. Deep Ocean Night"}
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
          </label>

          <label className="space-y-1 block">
            <span className="font-semibold block">
              {isVi ? "Hệ sáng/tối gốc (Reader & Code)" : "Base Polarity (Reader & Code)"}
            </span>
            <select
              value={draft.baseMode}
              onChange={(e) =>
                onChange({ ...draft, baseMode: e.target.value as ThemeBaseMode })
              }
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <option value="dark">{isVi ? "Tối (Dark)" : "Dark"}</option>
              <option value="light">{isVi ? "Sáng (Light)" : "Light"}</option>
              <option value="sepia">{isVi ? "Giấy ấm (Sepia)" : "Sepia"}</option>
            </select>
          </label>

          <label className="space-y-1 block">
            <span className="font-semibold block">
              {isVi ? "Phân nhóm" : "Collection Category"}
            </span>
            <select
              value={draft.category}
              onChange={(e) =>
                onChange({ ...draft, category: e.target.value as ThemeCategory })
              }
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <option value="dark">{isVi ? "Tối" : "Dark"}</option>
              <option value="light">{isVi ? "Sáng" : "Light"}</option>
              <option value="paper">{isVi ? "Giấy & Tự nhiên" : "Paper & Nature"}</option>
              <option value="artistic">{isVi ? "Nghệ thuật" : "Artistic"}</option>
            </select>
          </label>
        </div>

        {/* Live Workspace Preview + Contrast Checker */}
        <ThemeStudioPreview
          theme={draft}
          locale={locale}
          onAutoFixContrast={() =>
            onChange({
              ...draft,
              palette: autoFixPaletteContrast(draft.palette, draft.baseMode),
            })
          }
        />
      </div>

      {/* Editor Dimension Tabs */}
      <div
        className="rounded-xl border p-4 sm:p-5 space-y-5"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap gap-1.5 border-b pb-3" style={{ borderColor: "var(--border-subtle)" }}>
          {(
            [
              { id: "palette", icon: Palette, vi: "Bảng màu", en: "Color Palette" },
              { id: "surface", icon: Layers, vi: "Bề mặt & Không gian nền", en: "Surface & Atmosphere" },
              { id: "geometry", icon: Sliders, vi: "Hình khối & Kiểu chữ", en: "Geometry & Typography" },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "transparent",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{isVi ? tab.vi : tab.en}</span>
              </button>
            );
          })}
        </div>

        {subTab === "palette" && (
          <ThemePaletteEditor
            palette={draft.palette}
            baseMode={draft.baseMode}
            locale={locale}
            onChange={(palette) => onChange({ ...draft, palette })}
          />
        )}

        {subTab === "surface" && (
          <div className="space-y-4">
            <OptionPillGroup<ThemeSurfaceStyle>
              label={isVi ? "Chất liệu bề mặt thẻ (Surface Material)" : "Card Surface Material"}
              value={draft.style.surfaceStyle}
              onSelect={(surfaceStyle) => patchStyle({ surfaceStyle })}
              options={[
                { id: "flat", label: "Flat", desc: isVi ? "Phẳng tối giản" : "Clean minimal" },
                { id: "elevated", label: "Elevated", desc: isVi ? "Bóng nổi sâu" : "Layered shadow" },
                { id: "glass", label: "Glass", desc: isVi ? "Kính mờ Frosted" : "Backdrop blur" },
                { id: "soft", label: "Soft Bento", desc: isVi ? "Tỏa sáng dịu" : "Soft accent glow" },
              ]}
            />

            <OptionPillGroup<ThemeAtmosphere>
              label={isVi ? "Không gian nền (Background Atmosphere)" : "Background Atmosphere"}
              value={draft.style.atmosphere}
              onSelect={(atmosphere) => patchStyle({ atmosphere })}
              options={[
                { id: "none", label: isVi ? "Trơn" : "Solid", desc: isVi ? "Tập trung tuyệt đối" : "Pure canvas" },
                { id: "aurora", label: "Aurora Mesh", desc: isVi ? "Ánh cực quang mềm" : "Ambient glow" },
                { id: "dots", label: isVi ? "Chấm bi" : "Dot Matrix", desc: isVi ? "Chấm lưới tinh tế" : "Subtle dot grid" },
                { id: "grid", label: isVi ? "Lưới kiến trúc" : "Blueprint Grid", desc: isVi ? "Kẻ ô mờ hiện đại" : "Crisp fine grid" },
              ]}
            />

            {draft.style.atmosphere !== "none" && (
              <div className="space-y-3 pt-1">
                <OptionPillGroup<ThemeAtmosphereIntensity>
                  label={isVi ? "Cường độ họa tiết nền" : "Atmosphere Intensity"}
                  value={draft.style.atmosphereIntensity}
                  onSelect={(atmosphereIntensity) => patchStyle({ atmosphereIntensity })}
                  options={[
                    { id: "subtle", label: isVi ? "Nhẹ" : "Subtle" },
                    { id: "medium", label: isVi ? "Vừa" : "Medium" },
                    { id: "vivid", label: isVi ? "Nổi bật" : "Vivid" },
                  ]}
                />

                {draft.style.atmosphere === "aurora" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    {(
                      [
                        { key: "auroraColorA", vi: "Màu cực quang A (Góc trên trái)", en: "Aurora Glow A (Top-left)" },
                        { key: "auroraColorB", vi: "Màu cực quang B (Góc trên phải)", en: "Aurora Glow B (Top-right)" },
                      ] as const
                    ).map((item) => {
                      const val = isSafeHex6(draft.style[item.key])
                        ? draft.style[item.key]
                        : "#38bdf8";
                      return (
                        <label
                          key={item.key}
                          className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2"
                          style={{
                            backgroundColor: "var(--bg-primary)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <span className="font-medium truncate">
                            {isVi ? item.vi : item.en}
                          </span>
                          <span className="flex items-center gap-1.5 shrink-0">
                            <input
                              type="color"
                              value={val}
                              onChange={(e) => patchStyle({ [item.key]: e.target.value })}
                              className="h-5 w-6 rounded border-0 bg-transparent p-0 cursor-pointer"
                            />
                            <span className="font-mono text-[11px] uppercase">{val}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {subTab === "geometry" && (
          <div className="space-y-4">
            <OptionPillGroup<ThemeRadiusScale>
              label={isVi ? "Độ bo góc toàn ứng dụng" : "Global Corner Radius"}
              value={draft.style.radiusScale}
              onSelect={(radiusScale) => patchStyle({ radiusScale })}
              options={[
                { id: "sharp", label: isVi ? "Sắc cạnh" : "Sharp", desc: "4–8px" },
                { id: "balanced", label: isVi ? "Cân bằng" : "Balanced", desc: "8–12px" },
                { id: "rounded", label: isVi ? "Mềm mại" : "Rounded", desc: "12–16px" },
                { id: "pill", label: isVi ? "Bento Bo tròn" : "Soft Pill", desc: "16–22px" },
              ]}
            />

            <OptionPillGroup<ThemeBorderContrast>
              label={isVi ? "Độ rõ đường viền" : "Border Contrast"}
              value={draft.style.borderContrast}
              onSelect={(borderContrast) => patchStyle({ borderContrast })}
              options={[
                { id: "subtle", label: isVi ? "Dịu nhẹ" : "Subtle" },
                { id: "standard", label: isVi ? "Tiêu chuẩn" : "Standard" },
                { id: "crisp", label: isVi ? "Sắc nét" : "Crisp" },
              ]}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <OptionPillGroup<ThemeFontChoice>
                label={isVi ? "Font Tiêu đề (Headings)" : "Heading Font"}
                value={draft.style.headingFont}
                onSelect={(headingFont) => patchStyle({ headingFont })}
                options={[
                  { id: "inherit", label: isVi ? "Mặc định" : "Inherit" },
                  { id: "sans", label: "Sans" },
                  { id: "serif", label: "Serif" },
                  { id: "mono", label: "Mono" },
                ]}
              />

              <OptionPillGroup<ThemeFontChoice>
                label={isVi ? "Font Nội dung (Body)" : "Body Font"}
                value={draft.style.bodyFont}
                onSelect={(bodyFont) => patchStyle({ bodyFont })}
                options={[
                  { id: "inherit", label: isVi ? "Mặc định" : "Inherit" },
                  { id: "sans", label: "Sans" },
                  { id: "serif", label: "Serif" },
                  { id: "mono", label: "Mono" },
                ]}
              />
            </div>

            <OptionPillGroup<ThemeScrollbarStyle>
              label={isVi ? "Phong cách thanh cuộn" : "Scrollbar Style"}
              value={draft.style.scrollbarStyle}
              onSelect={(scrollbarStyle) => patchStyle({ scrollbarStyle })}
              options={[
                { id: "minimal", label: isVi ? "Tối giản" : "Minimal" },
                { id: "accent", label: isVi ? "Phối màu nhấn" : "Accent tinted" },
                { id: "thin", label: isVi ? "Siêu mảnh" : "Ultra thin" },
              ]}
            />
          </div>
        )}
      </div>
    </div>
  );
}
