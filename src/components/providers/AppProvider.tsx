"use client";

import { apiFetch } from "@/shared/api/http-client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
  useRef,
} from "react";
import { translations, type Locale, type TranslationKey } from "@/lib/i18n/translations";
import type { LearningMode, WorkspaceMode } from "@/contracts";

export type ThemeMode = "light" | "dark" | "sepia";
export type ReaderFont = "serif" | "sans" | "mono";

export interface ReaderTypography {
  fontSize: number;
  lineHeight: number;
  fontFamily: ReaderFont;
}

interface AppContextValue {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode, persist?: boolean) => void;
  setSystemTheme: (theme: ThemeMode | null) => void;
  locale: Locale;
  setLocale: (locale: Locale, persist?: boolean) => void;
  workspaceMode: WorkspaceMode;
  setWorkspaceMode: (mode: WorkspaceMode, persist?: boolean) => void;
  defaultLearningMode: LearningMode;
  setDefaultLearningMode: (mode: LearningMode, persist?: boolean) => void;
  learningModeChosen: boolean;
  typography: ReaderTypography;
  setTypography: (patch: Partial<ReaderTypography>) => void;
  t: (key: TranslationKey) => string;
}

const DEFAULT_TYPOGRAPHY: ReaderTypography = {
  fontSize: 17,
  lineHeight: 1.75,
  fontFamily: "serif",
};

const AppContext = createContext<AppContextValue | null>(null);

function saveLocalStorage(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore
  }
}

function persistAppSetting(payload: Record<string, unknown>) {
  fetch("/api/settings/app", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  }).catch(() => {});
}

interface LocalPrefsResult {
  hasSavedTheme: boolean;
  hasSavedLocale: boolean;
  hasSavedWorkspaceMode: boolean;
  hasSavedLearningMode: boolean;
  theme?: ThemeMode;
  locale?: Locale;
  workspaceMode?: WorkspaceMode;
  learningMode?: LearningMode;
  learningModeChosen?: boolean;
  typography?: ReaderTypography;
}

function readLocalPreferences(): LocalPrefsResult {
  const result: LocalPrefsResult = {
    hasSavedTheme: false,
    hasSavedLocale: false,
    hasSavedWorkspaceMode: false,
    hasSavedLearningMode: false,
  };
  try {
    const savedTheme = localStorage.getItem("pw_theme") as ThemeMode | null;
    const savedLocale = localStorage.getItem("pw_locale") as Locale | null;
    const savedWorkspaceMode = localStorage.getItem("pw_workspace_mode") as WorkspaceMode | null;
    const savedLearningMode = localStorage.getItem("pw_learning_mode") as LearningMode | null;
    const savedLearningChosen = localStorage.getItem("pw_learning_mode_chosen");
    const savedTypo = localStorage.getItem("pw_typography");

    if (savedTheme && ["light", "dark", "sepia"].includes(savedTheme)) {
      result.hasSavedTheme = true;
      result.theme = savedTheme;
      document.documentElement.setAttribute("data-theme", savedTheme);
    } else {
      document.documentElement.setAttribute("data-theme", "dark");
    }
    if (savedLocale && ["vi", "en"].includes(savedLocale)) {
      result.hasSavedLocale = true;
      result.locale = savedLocale;
    }
    if (savedWorkspaceMode === "study" || savedWorkspaceMode === "workspace") {
      result.hasSavedWorkspaceMode = true;
      result.workspaceMode = savedWorkspaceMode;
    }
    if (savedLearningMode === "deep_mastery" || savedLearningMode === "exam_cram") {
      result.hasSavedLearningMode = true;
      result.learningMode = savedLearningMode;
    }
    result.learningModeChosen = savedLearningChosen === "1";
    if (savedTypo) {
      try {
        const parsed = JSON.parse(savedTypo);
        if (parsed && typeof parsed === "object") {
          result.typography = { ...DEFAULT_TYPOGRAPHY, ...parsed };
        }
      } catch {
        // Ignore malformed typography JSON without resetting theme/locale
      }
    }
  } catch {
    document.documentElement.setAttribute("data-theme", "dark");
  }
  return result;
}

function applyServerSettings(
  settings: Record<string, string>,
  local: LocalPrefsResult,
  refs: {
    theme: React.MutableRefObject<boolean>;
    locale: React.MutableRefObject<boolean>;
    workspaceMode: React.MutableRefObject<boolean>;
    learningMode: React.MutableRefObject<boolean>;
  },
  setters: {
    setThemeState: (v: ThemeMode) => void;
    setLocaleState: (v: Locale) => void;
    setWorkspaceModeState: (v: WorkspaceMode) => void;
    setDefaultLearningModeState: (v: LearningMode) => void;
    setLearningModeChosen: (v: boolean) => void;
  }
) {
  const serverTheme = settings.theme;
  if (
    !local.hasSavedTheme &&
    !refs.theme.current &&
    (serverTheme === "light" || serverTheme === "dark" || serverTheme === "sepia")
  ) {
    setters.setThemeState(serverTheme);
    document.documentElement.setAttribute("data-theme", serverTheme);
    saveLocalStorage("pw_theme", serverTheme);
  }
  const serverLocale = settings.locale;
  if (
    !local.hasSavedLocale &&
    !refs.locale.current &&
    (serverLocale === "vi" || serverLocale === "en")
  ) {
    setters.setLocaleState(serverLocale);
    saveLocalStorage("pw_locale", serverLocale);
  }
  const serverWsMode = settings.workspaceMode;
  if (
    !local.hasSavedWorkspaceMode &&
    !refs.workspaceMode.current &&
    (serverWsMode === "study" || serverWsMode === "workspace")
  ) {
    setters.setWorkspaceModeState(serverWsMode);
    saveLocalStorage("pw_workspace_mode", serverWsMode);
  }
  const serverLearnMode = settings.defaultLearningMode;
  if (
    !local.hasSavedLearningMode &&
    !refs.learningMode.current &&
    (serverLearnMode === "deep_mastery" || serverLearnMode === "exam_cram")
  ) {
    setters.setDefaultLearningModeState(serverLearnMode);
    saveLocalStorage("pw_learning_mode", serverLearnMode);
  }
  if (settings.onboardingLearningModeDone === "true" && !refs.learningMode.current) {
    setters.setLearningModeChosen(true);
    saveLocalStorage("pw_learning_mode_chosen", "1");
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [manualTheme, setThemeState] = useState<ThemeMode>("dark");
  const [systemTheme, setSystemTheme] = useState<ThemeMode | null>(null);
  const theme = systemTheme ?? manualTheme;
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme, manualTheme]);
  const [locale, setLocaleState] = useState<Locale>("vi");
  const [workspaceMode, setWorkspaceModeState] = useState<WorkspaceMode>("study");
  const [defaultLearningMode, setDefaultLearningModeState] =
    useState<LearningMode>("deep_mastery");
  const [learningModeChosen, setLearningModeChosen] = useState<boolean>(true);
  const [typography, setTypographyState] = useState<ReaderTypography>(DEFAULT_TYPOGRAPHY);

  const userChangedThemeRef = useRef(false);
  const userChangedLocaleRef = useRef(false);
  const userChangedWorkspaceModeRef = useRef(false);
  const userChangedLearningModeRef = useRef(false);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.cookie = `pw_locale=${locale}; Path=/; Max-Age=31536000; SameSite=Lax`;
  }, [locale]);

  useEffect(() => {
    let cancelled = false;
    const local = readLocalPreferences();
    if (local.theme) setThemeState(local.theme);
    if (local.locale) setLocaleState(local.locale);
    if (local.workspaceMode) setWorkspaceModeState(local.workspaceMode);
    if (local.learningMode) setDefaultLearningModeState(local.learningMode);
    if (local.learningModeChosen !== undefined) setLearningModeChosen(local.learningModeChosen);
    if (local.typography) setTypographyState(local.typography);

    if (
      !local.hasSavedTheme ||
      !local.hasSavedLocale ||
      !local.hasSavedWorkspaceMode ||
      !local.hasSavedLearningMode
    ) {
      apiFetch<{ settings: Record<string, string> }>("/api/settings/app")
        .then((res) => res.settings ?? {})
        .then((settings) => {
          if (cancelled) return;
          applyServerSettings(
            settings,
            local,
            {
              theme: userChangedThemeRef,
              locale: userChangedLocaleRef,
              workspaceMode: userChangedWorkspaceModeRef,
              learningMode: userChangedLearningModeRef,
            },
            {
              setThemeState,
              setLocaleState,
              setWorkspaceModeState,
              setDefaultLearningModeState,
              setLearningModeChosen,
            }
          );
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, []);

  const setTheme = useCallback((next: ThemeMode, persist = true) => {
    userChangedThemeRef.current = true;
    if (persist) setSystemTheme(null);
    setThemeState(next);
    saveLocalStorage("pw_theme", next);
    if (persist) persistAppSetting({ theme: next });
  }, []);

  const setLocale = useCallback((next: Locale, persist = true) => {
    userChangedLocaleRef.current = true;
    setLocaleState(next);
    saveLocalStorage("pw_locale", next);
    if (persist) persistAppSetting({ locale: next });
  }, []);

  const setWorkspaceMode = useCallback((next: WorkspaceMode, persist = true) => {
    userChangedWorkspaceModeRef.current = true;
    setWorkspaceModeState(next);
    saveLocalStorage("pw_workspace_mode", next);
    if (persist) persistAppSetting({ workspaceMode: next });
  }, []);

  const setDefaultLearningMode = useCallback((next: LearningMode, persist = true) => {
    userChangedLearningModeRef.current = true;
    setDefaultLearningModeState(next);
    setLearningModeChosen(true);
    saveLocalStorage("pw_learning_mode", next);
    saveLocalStorage("pw_learning_mode_chosen", "1");
    if (persist) {
      persistAppSetting({
        defaultLearningMode: next,
        onboardingLearningModeDone: true,
      });
    }
  }, []);

  const setTypography = useCallback((patch: Partial<ReaderTypography>) => {
    setTypographyState((prev) => {
      const merged = { ...prev, ...patch };
      saveLocalStorage("pw_typography", JSON.stringify(merged));
      return merged;
    });
  }, []);

  const t = useCallback(
    (key: TranslationKey) => {
      return translations[locale][key] ?? translations.vi[key] ?? key;
    },
    [locale]
  );

  const value = useMemo(
    () => ({
      theme,
      setTheme,
      setSystemTheme,
      locale,
      setLocale,
      workspaceMode,
      setWorkspaceMode,
      defaultLearningMode,
      setDefaultLearningMode,
      learningModeChosen,
      typography,
      setTypography,
      t,
    }),
    [
      theme,
      setTheme,
      locale,
      setLocale,
      workspaceMode,
      setWorkspaceMode,
      defaultLearningMode,
      setDefaultLearningMode,
      learningModeChosen,
      typography,
      setTypography,
      t,
    ]
  );

  return (
    <AppContext.Provider value={value}>
      <div className="min-h-screen">{children}</div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

export function useOptionalApp() {
  return useContext(AppContext);
}
