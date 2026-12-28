"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/providers/AppProvider";
import { fetchAppSettingsApi, updateAppSettingsApi } from "../api";
import {
  AI_SETTINGS_UPDATED_EVENT, DEFAULT_APP_SETTINGS, emitAiSettingsUpdated, parseAppSettingsRecord, type AppSettingsValues,
} from "../types";
import { applyGlobalAppearanceTokens, getEffectiveKeybindings, matchesShortcut } from "../appearance-keybindings-types";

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
  const router = useRouter();
  const bindings = useMemo(() => getEffectiveKeybindings(settings.keybindingsMap), [settings.keybindingsMap]);

  useEffect(() => {
    let revision = 0;
    const refresh = (event?: Event) => {
      const request = ++revision;
      const detail = (event as CustomEvent<{ patch?: Partial<AppSettingsValues> }> | undefined)?.detail;
      if (detail?.patch) {
        setSettings(prev => ({ ...prev, ...detail.patch }));
        return;
      }
      void fetchAppSettingsApi().then(raw => {
        if (request === revision) setSettings(parseAppSettingsRecord(raw));
      }).catch(() => { /* Keep the last known configuration while offline. */ });
    };
    refresh();
    window.addEventListener(AI_SETTINGS_UPDATED_EVENT, refresh);
    return () => {
      revision++;
      window.removeEventListener(AI_SETTINGS_UPDATED_EVENT, refresh);
    };
  }, []);

  useEffect(() => {
    if (!settings.appAppearanceSettings.followSystemTheme) {
      setSystemTheme(null);
      return;
    }
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemTheme(media.matches ? "dark" : "light");
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [settings.appAppearanceSettings.followSystemTheme, setSystemTheme]);

  useEffect(() => {
    applyGlobalAppearanceTokens(settings.appAppearanceSettings, theme);
  }, [settings.appAppearanceSettings, theme]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (matchesShortcut(event, bindings.newNote)) router.push("/notes?new=1");
      else if (matchesShortcut(event, bindings.newChat)) router.push("/chat?new=1");
      else if (matchesShortcut(event, bindings.startFlashcardReview)) router.push("/flashcards/review");
      else if (matchesShortcut(event, bindings.toggleTheme)) {
        setTheme(theme === "light" ? "dark" : theme === "dark" ? "sepia" : "light");
      } else if (matchesShortcut(event, bindings.toggleSelfStudyFocus)) {
        const nextFocus = !settings.selfStudyFocusMode;
        emitAiSettingsUpdated({ selfStudyFocusMode: nextFocus });
        void updateAppSettingsApi({ selfStudyFocusMode: nextFocus }).catch(() => {});
      } else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [bindings, router, setTheme, theme, settings.selfStudyFocusMode]);

  return <Preferences.Provider value={settings}>{children}</Preferences.Provider>;
}
