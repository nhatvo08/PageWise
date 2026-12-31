"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Plus } from "lucide-react";
import { useApp, type ThemeMode } from "@/components/providers/AppProvider";
import type { AppAppearanceSettings } from "../../appearance-keybindings-types";
import type { SaveIndicatorState } from "../../types";
import {
  CLASSIC_THEME_ID,
  CURATED_UI_THEMES,
  MAX_CUSTOM_THEMES,
  applyUiThemeStudioToDom,
  createCustomThemeFromSource,
  findStudioThemeById,
  parseImportedThemePayload,
  resolveActiveStudioTheme,
  serializeThemeExport,
  type ThemeCategory,
  type UiThemeDefinition,
  type UiThemeStudioSettings,
} from "../../theme-studio";
import { ThemePresetCard } from "./ThemePresetCard";
import { ThemeStudioEditor } from "./ThemeStudioEditor";
import { ThemeStudioHeader, type StudioViewMode } from "./ThemeStudioHeader";
import { ThemeStudioPreview } from "./ThemeStudioPreview";
import { ThemeSystemPairingPanel } from "./ThemeSystemPairingPanel";

type CategoryFilter = "all" | ThemeCategory | "custom";

export interface ThemeStudioSectionProps {
  locale: "vi" | "en";
  studio: UiThemeStudioSettings;
  appearance: AppAppearanceSettings;
  saveStatus: SaveIndicatorState;
  onUpdateStudio: (
    nextStudio: UiThemeStudioSettings,
    options?: { immediate?: boolean; disableFollowSystem?: boolean }
  ) => void;
  onUpdateAppearance: (next: AppAppearanceSettings) => void;
}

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

export function ThemeStudioSection({
  locale,
  studio,
  appearance,
  saveStatus,
  onUpdateStudio,
  onUpdateAppearance,
}: ThemeStudioSectionProps) {
  const { theme, setTheme } = useApp();
  const isVi = locale === "vi";

  const [view, setView] = useState<StudioViewMode>("gallery");
  const [filter, setFilter] = useState<CategoryFilter>("all");
  const [draft, setDraft] = useState<UiThemeDefinition | null>(null);
  const [editingExistingId, setEditingExistingId] = useState<string | null>(null);
  const [livePreviewOnPage, setLivePreviewOnPage] = useState(true);
  const [statusNotice, setStatusNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const activeStudioTheme = useMemo(() => {
    const osDark =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    return resolveActiveStudioTheme(studio, {
      followSystemTheme: appearance.followSystemTheme,
      osPrefersDark: osDark,
    });
  }, [studio, appearance.followSystemTheme]);

  useEffect(() => {
    if (view === "editor" && draft && livePreviewOnPage) {
      document.documentElement.setAttribute("data-theme", draft.baseMode);
      applyUiThemeStudioToDom(draft, appearance, draft.baseMode);
      return () => {
        const restoreBase = activeStudioTheme?.baseMode ?? theme;
        document.documentElement.setAttribute("data-theme", restoreBase);
        applyUiThemeStudioToDom(activeStudioTheme, appearance, restoreBase);
      };
    }
    return undefined;
  }, [view, draft, livePreviewOnPage, appearance, activeStudioTheme, theme]);

  const selectStudioTheme = (themeId: string) => {
    setStatusNotice(null);
    onUpdateStudio(
      { ...studio, activeThemeId: themeId },
      { immediate: true, disableFollowSystem: true }
    );
  };

  const selectClassicMode = (mode: ThemeMode) => {
    setStatusNotice(null);
    setTheme(mode);
    onUpdateStudio(
      { ...studio, activeThemeId: CLASSIC_THEME_ID },
      { immediate: true, disableFollowSystem: true }
    );
  };

  const openNewThemeEditor = (source: UiThemeDefinition | ThemeMode) => {
    const existingIds = studio.customThemes.map((t) => t.id);
    const defaultName =
      typeof source === "string"
        ? isVi
          ? "Theme Tùy Chỉnh Mới"
          : "New Custom Theme"
        : `${isVi && source.nameVi ? source.nameVi : source.name} Remix`;
    const created = createCustomThemeFromSource(source, defaultName, existingIds);
    setDraft(created);
    setEditingExistingId(null);
    setView("editor");
    setStatusNotice(null);
  };

  const openEditThemeEditor = (item: UiThemeDefinition) => {
    setDraft({
      ...item,
      palette: { ...item.palette },
      style: { ...item.style },
    });
    setEditingExistingId(item.id);
    setView("editor");
    setStatusNotice(null);
  };

  const handleSaveDraft = () => {
    if (!draft) return;
    const cleanName = draft.name.trim() || (isVi ? "Theme Tùy Chỉnh" : "Custom Theme");
    const finalId = editingExistingId
      ? editingExistingId
      : createCustomThemeFromSource(
          draft,
          cleanName,
          studio.customThemes.map((t) => t.id)
        ).id;
    const savedTheme: UiThemeDefinition = {
      ...draft,
      id: finalId,
      name: cleanName,
      builtin: false,
    };
    const nextCustom = editingExistingId
      ? studio.customThemes.map((item) => (item.id === editingExistingId ? savedTheme : item))
      : [...studio.customThemes.slice(0, MAX_CUSTOM_THEMES - 1), savedTheme];

    onUpdateStudio(
      { ...studio, activeThemeId: savedTheme.id, customThemes: nextCustom },
      { immediate: true, disableFollowSystem: true }
    );
    setDraft(null);
    setEditingExistingId(null);
    setView("gallery");
    setStatusNotice({
      kind: "ok",
      text: isVi ? `Đã lưu và áp dụng "${cleanName}".` : `Saved and applied "${cleanName}".`,
    });
  };

  const handleDeleteCustom = (id: string) => {
    const nextCustom = studio.customThemes.filter((t) => t.id !== id);
    onUpdateStudio(
      {
        ...studio,
        activeThemeId: studio.activeThemeId === id ? CLASSIC_THEME_ID : studio.activeThemeId,
        systemLightThemeId: studio.systemLightThemeId === id ? CLASSIC_THEME_ID : studio.systemLightThemeId,
        systemDarkThemeId: studio.systemDarkThemeId === id ? CLASSIC_THEME_ID : studio.systemDarkThemeId,
        customThemes: nextCustom,
      },
      { immediate: true }
    );
  };

  const handleExportThemes = () => {
    const targets =
      studio.customThemes.length > 0
        ? studio.customThemes
        : activeStudioTheme
          ? [activeStudioTheme]
          : [CURATED_UI_THEMES[0]];
    const json = serializeThemeExport(targets);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pagewise-ui-themes.json";
    a.click();
    URL.revokeObjectURL(url);
    setStatusNotice({
      kind: "ok",
      text: isVi
        ? `Đã xuất ${targets.length} theme ra tệp JSON.`
        : `Exported ${targets.length} theme(s) to JSON.`,
    });
  };

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseImportedThemePayload(
        text,
        studio.customThemes.map((t) => t.id)
      );
      if (!parsed.ok) {
        setStatusNotice({ kind: "err", text: parsed.error });
        return;
      }
      const merged = [...studio.customThemes, ...parsed.themes].slice(0, MAX_CUSTOM_THEMES);
      const firstImported = parsed.themes[0];
      onUpdateStudio(
        { ...studio, activeThemeId: firstImported.id, customThemes: merged },
        { immediate: true, disableFollowSystem: true }
      );
      setStatusNotice({
        kind: "ok",
        text: isVi
          ? `Đã nhập ${parsed.themes.length} theme và áp dụng "${firstImported.name}".`
          : `Imported ${parsed.themes.length} theme(s) and applied "${firstImported.name}".`,
      });
    } catch {
      setStatusNotice({
        kind: "err",
        text: isVi ? "Không thể đọc tệp JSON." : "Failed to read theme JSON file.",
      });
    }
  };

  const visibleThemes = useMemo(() => {
    if (filter === "custom") return studio.customThemes;
    const all = [...CURATED_UI_THEMES, ...studio.customThemes];
    return filter === "all" ? all : all.filter((t) => t.category === filter);
  }, [filter, studio.customThemes]);

  const activeName = activeStudioTheme
    ? isVi && activeStudioTheme.nameVi
      ? activeStudioTheme.nameVi
      : activeStudioTheme.name
    : theme === "light"
      ? isVi ? "Sáng cổ điển" : "Classic Light"
      : theme === "sepia"
        ? isVi ? "Sepia cổ điển" : "Classic Sepia"
        : isVi ? "Tối cổ điển" : "Classic Dark";

  return (
    <div className="space-y-5 min-w-0">
      <ThemeStudioHeader
        locale={locale}
        activeName={activeName}
        activeThemeId={studio.activeThemeId}
        view={view}
        saveStatus={saveStatus}
        statusNotice={statusNotice}
        onSelectView={(nextView) => {
          setView(nextView);
          setDraft(null);
        }}
        onCreateNew={() => openNewThemeEditor(activeStudioTheme ?? theme)}
        onImportFile={(file) => void handleImportFile(file)}
        onExport={handleExportThemes}
        onResetClassic={() => selectStudioTheme(CLASSIC_THEME_ID)}
      />

      {view === "editor" && draft && (
        <ThemeStudioEditor
          draft={draft}
          locale={locale}
          isEditingExisting={Boolean(editingExistingId)}
          livePreviewOnPage={livePreviewOnPage}
          onToggleLivePreview={setLivePreviewOnPage}
          onChange={setDraft}
          onSave={handleSaveDraft}
          onCancel={() => {
            setDraft(null);
            setEditingExistingId(null);
            setView("gallery");
          }}
        />
      )}

      {view === "pairing" && (
        <ThemeSystemPairingPanel
          locale={locale}
          followSystemTheme={appearance.followSystemTheme}
          studio={studio}
          onToggleFollowSystem={(next) =>
            onUpdateAppearance({ ...appearance, followSystemTheme: next })
          }
          onChangePairing={(patch) =>
            onUpdateStudio({ ...studio, ...patch }, { immediate: true })
          }
        />
      )}

      {view === "gallery" && (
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
                      ? openNewThemeEditor(activeStudioTheme)
                      : openEditThemeEditor(activeStudioTheme)
                  }
                  className="text-xs font-medium cursor-pointer hover:underline"
                  style={{ color: "var(--accent)" }}
                >
                  {activeStudioTheme.builtin
                    ? isVi ? "Tùy biến bản sao (Remix) →" : "Customize a remix →"
                    : isVi ? "Chỉnh sửa Theme này →" : "Edit this theme →"}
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
            <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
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
                    onClick={() => selectClassicMode(card.mode)}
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
                  { id: "custom", vi: `Của tôi (${studio.customThemes.length})`, en: `Custom (${studio.customThemes.length})` },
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
                  onClick={() => openNewThemeEditor(activeStudioTheme ?? theme)}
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
                      onSelect={() => selectStudioTheme(item.id)}
                      onRemix={() => openNewThemeEditor(item)}
                      onEdit={item.builtin ? undefined : () => openEditThemeEditor(item)}
                      onDelete={item.builtin ? undefined : () => handleDeleteCustom(item.id)}
                    />
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
