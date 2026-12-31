"use client";

import { Check, Copy, Pencil, Sparkles, Trash2 } from "lucide-react";
import {
  deriveAccentSoft,
  hexToRgba,
  type ThemeCategory,
  type UiThemeDefinition,
} from "../../theme-studio";

function getRadiusPx(scale: UiThemeDefinition["style"]["radiusScale"]): number {
  if (scale === "sharp") return 4;
  if (scale === "rounded") return 11;
  if (scale === "pill") return 14;
  return 8;
}

function getPreviewBackdrop(theme: UiThemeDefinition): string | undefined {
  const { atmosphere, auroraColorA, auroraColorB } = theme.style;
  if (atmosphere === "aurora") {
    return `radial-gradient(circle at 12% 10%, ${hexToRgba(auroraColorA, 0.28)}, transparent 58%), radial-gradient(circle at 92% 85%, ${hexToRgba(auroraColorB, 0.24)}, transparent 56%)`;
  }
  if (atmosphere === "dots") {
    return `radial-gradient(${hexToRgba(theme.palette.borderStrong, 0.55)} 1px, transparent 1px)`;
  }
  if (atmosphere === "grid") {
    const line = hexToRgba(theme.palette.borderStrong, 0.32);
    return `linear-gradient(to right, ${line} 1px, transparent 1px), linear-gradient(to bottom, ${line} 1px, transparent 1px)`;
  }
  return undefined;
}

const CATEGORY_BADGE: Record<ThemeCategory, { vi: string; en: string }> = {
  dark: { vi: "Tối", en: "Dark" },
  light: { vi: "Sáng", en: "Light" },
  paper: { vi: "Giấy", en: "Paper" },
  artistic: { vi: "Nghệ thuật", en: "Artistic" },
};

export interface ThemePresetCardProps {
  theme: UiThemeDefinition;
  locale: "vi" | "en";
  active: boolean;
  onSelect: () => void;
  onRemix: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

export function ThemePresetCard({
  theme,
  locale,
  active,
  onSelect,
  onRemix,
  onEdit,
  onDelete,
}: ThemePresetCardProps) {
  const isVi = locale === "vi";
  const displayName = isVi && theme.nameVi ? theme.nameVi : theme.name;
  const displayDesc =
    isVi && theme.descriptionVi ? theme.descriptionVi : theme.description ?? "";
  const radius = getRadiusPx(theme.style.radiusScale);
  const backdrop = getPreviewBackdrop(theme);
  const { palette, style } = theme;
  const accentSoft = deriveAccentSoft(palette.accent, theme.baseMode);
  const surfaceBg =
    style.surfaceStyle === "glass"
      ? hexToRgba(palette.bgElevated, theme.baseMode === "dark" ? 0.78 : 0.84)
      : palette.bgElevated;
  const surfaceShadow =
    style.surfaceStyle === "elevated"
      ? "0 4px 10px -4px rgba(0,0,0,0.35)"
      : style.surfaceStyle === "soft"
        ? `0 6px 14px -6px ${hexToRgba(palette.accent, 0.28)}`
        : "none";

  return (
    <div
      className="group flex flex-col rounded-xl border p-3 transition-all min-w-0"
      style={{
        backgroundColor: active ? "var(--accent-soft)" : "var(--bg-primary)",
        borderColor: active ? "var(--accent)" : "var(--border-subtle)",
      }}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={active}
        className="w-full text-left cursor-pointer focus-visible:outline-2"
      >
        {/* Miniature Workspace Swatch */}
        <div
          className="relative h-24 w-full overflow-hidden border p-2 flex gap-2"
          style={{
            borderRadius: `${radius}px`,
            backgroundColor: palette.bgPrimary,
            borderColor: palette.borderSubtle,
            backgroundImage: backdrop,
            backgroundSize:
              style.atmosphere === "dots"
                ? "10px 10px"
                : style.atmosphere === "grid"
                  ? "14px 14px"
                  : undefined,
          }}
        >
          {/* Mini Sidebar */}
          <div
            className="w-1/4 shrink-0 border p-1.5 flex flex-col gap-1"
            style={{
              borderRadius: `${Math.max(3, radius - 3)}px`,
              backgroundColor: palette.sidebarBg,
              borderColor: palette.borderSubtle,
            }}
          >
            <div
              className="h-2 w-3/4 rounded-full"
              style={{ backgroundColor: palette.accent }}
            />
            <div
              className="h-2.5 w-full rounded"
              style={{ backgroundColor: palette.navActiveBg }}
            />
            <div
              className="h-1.5 w-4/5 rounded-full"
              style={{ backgroundColor: palette.textMuted, opacity: 0.5 }}
            />
            <div
              className="h-1.5 w-2/3 rounded-full"
              style={{ backgroundColor: palette.textMuted, opacity: 0.35 }}
            />
          </div>

          {/* Mini Content Area */}
          <div className="flex-1 min-w-0 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-1">
              <span
                className="h-2 w-14 rounded-full"
                style={{ backgroundColor: palette.textPrimary, opacity: 0.85 }}
              />
              <span
                className="px-1.5 py-0.5 text-[8px] font-semibold leading-none"
                style={{
                  borderRadius: `${Math.max(3, radius - 3)}px`,
                  backgroundColor: palette.accent,
                  color: palette.accentForeground,
                }}
              >
                Aa
              </span>
            </div>

            <div
              className="flex-1 border p-1.5 flex flex-col justify-between"
              style={{
                borderRadius: `${Math.max(3, radius - 3)}px`,
                backgroundColor: surfaceBg,
                borderColor: palette.borderSubtle,
                boxShadow: surfaceShadow,
              }}
            >
              <div className="space-y-1">
                <div
                  className="h-1.5 w-4/5 rounded-full"
                  style={{ backgroundColor: palette.textPrimary, opacity: 0.7 }}
                />
                <div
                  className="h-1.5 w-3/5 rounded-full"
                  style={{ backgroundColor: palette.textSecondary, opacity: 0.55 }}
                />
              </div>
              <div className="flex items-center gap-1 pt-1">
                <span
                  className="h-2 w-7 rounded-full"
                  style={{ backgroundColor: accentSoft }}
                />
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: palette.hlYellow }}
                />
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: palette.hlGreen }}
                />
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: palette.hlBlue }}
                />
              </div>
            </div>
          </div>

          {active && (
            <span
              className="absolute right-1.5 top-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full shadow-sm"
              style={{
                backgroundColor: palette.accent,
                color: palette.accentForeground,
              }}
            >
              <Check className="h-3 w-3" />
            </span>
          )}
        </div>

        {/* Title & Metadata */}
        <div className="mt-2.5 flex items-center justify-between gap-2 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="text-xs font-semibold truncate"
                style={{ color: active ? "var(--accent)" : "var(--text-primary)" }}
              >
                {displayName}
              </span>
              {!theme.builtin && (
                <Sparkles className="h-3 w-3 shrink-0" style={{ color: "var(--accent)" }} />
              )}
            </div>
            {displayDesc && (
              <p
                className="mt-0.5 text-[11px] line-clamp-2 leading-snug"
                style={{ color: "var(--text-secondary)" }}
              >
                {displayDesc}
              </p>
            )}
          </div>
        </div>
      </button>

      {/* Footer Tags + Quick Actions */}
      <div className="mt-2.5 pt-2 border-t flex items-center justify-between gap-1.5" style={{ borderColor: "var(--border-subtle)" }}>
        <div className="flex items-center gap-1 min-w-0 flex-wrap">
          <span
            className="rounded-md px-1.5 py-0.5 text-[10px] font-medium"
            style={{
              backgroundColor: "var(--bg-secondary)",
              color: "var(--text-secondary)",
            }}
          >
            {isVi ? CATEGORY_BADGE[theme.category].vi : CATEGORY_BADGE[theme.category].en}
          </span>
          <span
            className="rounded-md px-1.5 py-0.5 text-[10px] capitalize"
            style={{
              backgroundColor: "var(--bg-secondary)",
              color: "var(--text-muted)",
            }}
          >
            {style.surfaceStyle}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onRemix}
            title={isVi ? "Tạo bản sao & tùy biến (Remix)" : "Remix into custom theme"}
            className="inline-flex items-center gap-1 rounded-md border px-1.5 py-1 text-[10px] font-medium cursor-pointer hover:opacity-85"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <Copy className="h-2.5 w-2.5" />
            <span>Remix</span>
          </button>

          {!theme.builtin && onEdit && (
            <button
              type="button"
              onClick={onEdit}
              aria-label={isVi ? `Chỉnh sửa ${displayName}` : `Edit ${displayName}`}
              title={isVi ? "Chỉnh sửa" : "Edit"}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <Pencil className="h-3 w-3" />
            </button>
          )}

          {!theme.builtin && onDelete && (
            <button
              type="button"
              onClick={onDelete}
              aria-label={isVi ? `Xóa ${displayName}` : `Delete ${displayName}`}
              title={isVi ? "Xóa" : "Delete"}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--danger)",
              }}
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
