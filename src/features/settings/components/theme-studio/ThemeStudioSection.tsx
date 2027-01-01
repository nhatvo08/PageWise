"use client";

import { useEffect, useMemo, useState } from "react";
import { useApp, type ThemeMode } from "@/components/providers/AppProvider";
import type { AppAppearanceSettings } from "../../appearance-keybindings-types";
import type { SaveIndicatorState } from "../../types";
import {
  CLASSIC_THEME_ID,
  CURATED_UI_THEMES,
  MAX_CUSTOM_THEMES,
  applyUiThemeStudioToDom,
  createCustomThemeFromSource,
  parseImportedThemePayload,
  resolveActiveStudioTheme,
  serializeThemeExport,
  type UiThemeDefinition,
  type UiThemeStudioSettings,
} from "../../theme-studio";
import { ThemeStudioEditor } from "./ThemeStudioEditor";
import { ThemeStudioGallery } from "./ThemeStudioGallery";
import { ThemeStudioHeader, type StudioViewMode } from "./ThemeStudioHeader";
import { ThemeSystemPairingPanel } from "./ThemeSystemPairingPanel";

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
        <ThemeStudioGallery
          locale={locale}
          theme={theme}
          studio={studio}
          appearance={appearance}
          activeStudioTheme={activeStudioTheme}
          activeName={activeName}
          onSelectStudioTheme={selectStudioTheme}
          onSelectClassicMode={selectClassicMode}
          onOpenNewThemeEditor={openNewThemeEditor}
          onOpenEditThemeEditor={openEditThemeEditor}
          onDeleteCustom={handleDeleteCustom}
        />
      )}
    </div>
  );
}
