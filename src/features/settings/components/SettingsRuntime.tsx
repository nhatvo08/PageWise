"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/providers/AppProvider";
import { fetchAppSettingsApi, updateAppSettingsApi } from "../api";
import {
  AI_SETTINGS_UPDATED_EVENT, DEFAULT_APP_SETTINGS, emitAiSettingsUpdated, parseAppSettingsRecord, type AppSettingsValues,
} from "../types";
import { getEffectiveKeybindings, matchesShortcut } from "../appearance-keybindings-types";
import {
  CLASSIC_THEME_ID,
  applyUiThemeStudioToDom,
  cacheStudioThemeSnapshot,
  resolveActiveStudioTheme,
} from "../theme-studio";

const Preferences = createContext(DEFAULT_APP_SETTINGS);
export function usePreferences() {
  return useContext(Preferences);
}

export function ReaderSettingsScope({ children, preferences }: {
  children: ReactNode; preferences: AppSettingsValues["knowledgeWorkspaceSettings"];
}) {
  const settings = usePreferences();
  const value = useMemo(() => ({ ...settings, knowledgeWorkspaceSettings: preferences }), [settings, preferences]);
  return <Preferences.Provider value={value}>{children}</Preferences.Provider>;
}

// Keep local choices made before the initial settings request completes.
export function usePreferenceDefault<T>(initial: T) {
  const [override, setOverride] = useState<T>();
  const update = useCallback((value: T | ((prev: T) => T)) => {
    setOverride(prev => typeof value === "function" ? (value as (v: T) => T)(prev ?? initial) : value);
  }, [initial]);
  return [override ?? initial, update] as const;
}

export function SettingsRuntime({ children }: { children: ReactNode }) {
  const { theme, setTheme, setSystemTheme } = useApp();
  const [settings, setSettings] = useState(DEFAULT_APP_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [osPrefersDark, setOsPrefersDark] = useState(false);
  const router = useRouter();
  const bindings = useMemo(() => getEffectiveKeybindings(settings.keybindingsMap), [settings.keybindingsMap]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setOsPrefersDark(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    let revision = 0;
    const refresh = (event?: Event) => {
      const request = ++revision;
      const detail = (event as CustomEvent<{ patch?: Partial<AppSettingsValues> }> | undefined)?.detail;
      if (detail?.patch) {
        setSettings(prev => ({ ...prev, ...detail.patch }));
        setLoaded(true);
        return;
      }
      void fetchAppSettingsApi().then(raw => {
        if (request === revision) {
          setSettings(parseAppSettingsRecord(raw));
          setLoaded(true);
        }
      }).catch(() => {
        if (request === revision) setLoaded(true);
      });
    };
    refresh();
    window.addEventListener(AI_SETTINGS_UPDATED_EVENT, refresh);
    return () => {
      revision++;
      window.removeEventListener(AI_SETTINGS_UPDATED_EVENT, refresh);
    };
  }, []);

  const activeStudioTheme = useMemo(
    () =>
      resolveActiveStudioTheme(settings.uiThemeStudio, {
        followSystemTheme: settings.appAppearanceSettings.followSystemTheme,
        osPrefersDark,
      }),
    [settings.uiThemeStudio, settings.appAppearanceSettings.followSystemTheme, osPrefersDark]
  );

  useEffect(() => {
    if (!loaded) return;
    if (activeStudioTheme) {
      setSystemTheme(activeStudioTheme.baseMode);
      return;
    }
    if (settings.appAppearanceSettings.followSystemTheme) {
      setSystemTheme(osPrefersDark ? "dark" : "light");
      return;
    }
    setSystemTheme(null);
  }, [loaded, activeStudioTheme, settings.appAppearanceSettings.followSystemTheme, osPrefersDark, setSystemTheme]);

  useEffect(() => {
    if (!loaded) return;
    const effectiveBase = activeStudioTheme?.baseMode ?? theme;
    applyUiThemeStudioToDom(activeStudioTheme, settings.appAppearanceSettings, effectiveBase);
    cacheStudioThemeSnapshot(activeStudioTheme);
  }, [loaded, activeStudioTheme, settings.appAppearanceSettings, theme]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (matchesShortcut(event, bindings.newNote)) router.push("/notes?new=1");
      else if (matchesShortcut(event, bindings.newChat)) router.push("/chat?new=1");
      else if (matchesShortcut(event, bindings.startFlashcardReview)) router.push("/flashcards/review");
      else if (matchesShortcut(event, bindings.toggleTheme)) {
        const nextMode = theme === "light" ? "dark" : theme === "dark" ? "sepia" : "light";
        if (settings.uiThemeStudio.activeThemeId !== CLASSIC_THEME_ID) {
          const nextStudio = { ...settings.uiThemeStudio, activeThemeId: CLASSIC_THEME_ID };
          emitAiSettingsUpdated({ uiThemeStudio: nextStudio });
          void updateAppSettingsApi({ uiThemeStudio: nextStudio }).catch(() => {});
        }
        setTheme(nextMode);
      } else if (matchesShortcut(event, bindings.toggleSelfStudyFocus)) {
        const nextFocus = !settings.selfStudyFocusMode;
        emitAiSettingsUpdated({ selfStudyFocusMode: nextFocus });
        void updateAppSettingsApi({ selfStudyFocusMode: nextFocus }).catch(() => {});
      } else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [bindings, router, setTheme, theme, settings.selfStudyFocusMode, settings.uiThemeStudio]);

  return <Preferences.Provider value={settings}>{children}</Preferences.Provider>;
}
