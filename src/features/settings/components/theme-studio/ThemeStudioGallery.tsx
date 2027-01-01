"use client";

import { useMemo, useState } from "react";
import { Check, Plus } from "lucide-react";
import type { ThemeMode } from "@/components/providers/AppProvider";
import type { AppAppearanceSettings } from "../../appearance-keybindings-types";
import {
  CURATED_UI_THEMES,
  findStudioThemeById,
  type ThemeCategory,
  type UiThemeDefinition,
  type UiThemeStudioSettings,
} from "../../theme-studio";
import { ThemePresetCard } from "./ThemePresetCard";
import { ThemeStudioPreview } from "./ThemeStudioPreview";

type CategoryFilter = "all" | ThemeCategory | "custom";

const CLASSIC_QUICK_CARDS: ReadonlyArray<{
  mode: ThemeMode;
  vi: string;
  en: string;
  bg: string;
  accent: string;
}> = [
  { mode: "dark", vi: "Tối cổ điển", en: "Classic Dark", bg: "#0b0d11", accent: "#8db4ff" },
  { mode: "light", vi: "Sáng cổ điển", en: "Classic Light", bg: "#fbfcfd", accent: "#1d4ed8" },
  { mode: "sepia", vi: "Sepia cổ điển", en: "Classic Sepia", bg: "#f5eedf", accent: "#7a4b2a" },
];

interface ThemeStudioGalleryProps {
  locale: "vi" | "en";
  theme: ThemeMode;
  studio: UiThemeStudioSettings;
  appearance: AppAppearanceSettings;
  activeStudioTheme: UiThemeDefinition | null;
  activeName: string;
  onSelectStudioTheme: (themeId: string) => void;
  onSelectClassicMode: (mode: ThemeMode) => void;
  onOpenNewThemeEditor: (source: UiThemeDefinition | ThemeMode) => void;
  onOpenEditThemeEditor: (item: UiThemeDefinition) => void;
  onDeleteCustom: (id: string) => void;
}

export function ThemeStudioGallery({
  locale,
  theme,
  studio,
  appearance,
  activeStudioTheme,
  activeName,
  onSelectStudioTheme,
  onSelectClassicMode,
  onOpenNewThemeEditor,
  onOpenEditThemeEditor,
  onDeleteCustom,
}: ThemeStudioGalleryProps) {
  const isVi = locale === "vi";
  const [filter, setFilter] = useState<CategoryFilter>("all");

  const visibleThemes = useMemo(() => {
    if (filter === "custom") return studio.customThemes;
    const all = [...CURATED_UI_THEMES, ...studio.customThemes];
    return filter === "all" ? all : all.filter((t) => t.category === filter);
  }, [filter, studio.customThemes]);

  return (
    <>
      {activeStudioTheme && (
        <section
          className="rounded-xl border p-4 sm:p-5 space-y-3"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold">
              {isVi ? "Đang áp dụng:" : "Currently active:"}{" "}
              <span style={{ color: "var(--accent)" }}>{activeName}</span>
            </div>
            <button
              type="button"
              onClick={() =>
                activeStudioTheme.builtin
                  ? onOpenNewThemeEditor(activeStudioTheme)
                  : onOpenEditThemeEditor(activeStudioTheme)
              }
              className="text-xs font-medium cursor-pointer hover:underline"
              style={{ color: "var(--accent)" }}
            >
              {activeStudioTheme.builtin
                ? isVi
                  ? "Tùy biến bản sao (Remix) →"
                  : "Customize a remix →"
                : isVi
                  ? "Chỉnh sửa Theme này →"
                  : "Edit this theme →"}
            </button>
          </div>
          <ThemeStudioPreview theme={activeStudioTheme} locale={locale} />
        </section>
      )}

      {/* Classic 3 Quick Strip */}
      <section
        className="rounded-xl border p-4 sm:p-5 space-y-3"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <h3
          className="text-xs font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {isVi ? "3 Giao diện Cơ bản (Classic)" : "Classic Essentials"}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {CLASSIC_QUICK_CARDS.map((card) => {
            const isClassicActive = !activeStudioTheme && theme === card.mode;
            return (
              <button
                key={card.mode}
                type="button"
                aria-pressed={isClassicActive}
                onClick={() => onSelectClassicMode(card.mode)}
                className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: isClassicActive ? "var(--accent-soft)" : "var(--bg-primary)",
                  borderColor: isClassicActive ? "var(--accent)" : "var(--border-subtle)",
                  color: isClassicActive ? "var(--accent)" : "var(--text-primary)",
                }}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border"
                    style={{ backgroundColor: card.bg, borderColor: card.accent }}
                  >
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: card.accent }} />
                  </span>
                  <span className="truncate">{isVi ? card.vi : card.en}</span>
                </span>
                {isClassicActive && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      </section>

      {/* Filter Pills + Curated & Custom Theme Grid */}
      <section
        className="rounded-xl border p-4 sm:p-5 space-y-4"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", vi: "Tất cả", en: "All" },
              { id: "dark", vi: "Tối", en: "Dark" },
              { id: "light", vi: "Sáng", en: "Light" },
              { id: "paper", vi: "Giấy & Tự nhiên", en: "Paper & Nature" },
              { id: "artistic", vi: "Nghệ thuật", en: "Artistic" },
              {
                id: "custom",
                vi: `Của tôi (${studio.customThemes.length})`,
                en: `Custom (${studio.customThemes.length})`,
              },
            ] as ReadonlyArray<{ id: CategoryFilter; vi: string; en: string }>
          ).map((pill) => {
            const active = filter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilter(pill.id)}
                className="rounded-full border px-3 py-1 text-xs font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "var(--bg-primary)",
                  borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                {isVi ? pill.vi : pill.en}
              </button>
            );
          })}
        </div>

        {visibleThemes.length === 0 ? (
          <div
            className="rounded-xl border border-dashed p-6 text-center space-y-2"
            style={{ borderColor: "var(--border-strong)" }}
          >
            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
              {isVi
                ? "Bạn chưa có theme tự tạo nào. Hãy nhấn Tạo Theme mới hoặc Remix từ bất kỳ mẫu nào!"
                : "You haven't created any custom themes yet. Click New Theme or Remix any preset!"}
            </p>
            <button
              type="button"
              onClick={() => onOpenNewThemeEditor(activeStudioTheme ?? theme)}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{isVi ? "Tạo Theme đầu tiên" : "Create your first theme"}</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {visibleThemes.map((item) => {
              const isActive =
                activeStudioTheme?.id === item.id ||
                (!appearance.followSystemTheme &&
                  findStudioThemeById(studio, studio.activeThemeId)?.id === item.id);
              return (
                <ThemePresetCard
                  key={item.id}
                  theme={item}
                  locale={locale}
                  active={isActive}
                  onSelect={() => onSelectStudioTheme(item.id)}
                  onRemix={() => onOpenNewThemeEditor(item)}
                  onEdit={item.builtin ? undefined : () => onOpenEditThemeEditor(item)}
                  onDelete={item.builtin ? undefined : () => onDeleteCustom(item.id)}
                />
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
