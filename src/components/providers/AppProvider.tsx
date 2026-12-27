"use client";

import { fetchAppSettingsApi } from "@/features/settings";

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
    let hasSavedTheme = false;
    let hasSavedLocale = false;
    let hasSavedWorkspaceMode = false;
    let hasSavedLearningMode = false;
    try {
      const savedTheme = localStorage.getItem("pw_theme") as ThemeMode | null;
      const savedLocale = localStorage.getItem("pw_locale") as Locale | null;
      const savedWorkspaceMode = localStorage.getItem("pw_workspace_mode") as WorkspaceMode | null;
      const savedLearningMode = localStorage.getItem("pw_learning_mode") as LearningMode | null;
      const savedLearningChosen = localStorage.getItem("pw_learning_mode_chosen");
      const savedTypo = localStorage.getItem("pw_typography");
      if (savedTheme && ["light", "dark", "sepia"].includes(savedTheme)) {
        hasSavedTheme = true;
        setThemeState(savedTheme);
        document.documentElement.setAttribute("data-theme", savedTheme);
      } else {
        document.documentElement.setAttribute("data-theme", "dark");
      }
      if (savedLocale && ["vi", "en"].includes(savedLocale)) {
        hasSavedLocale = true;
        setLocaleState(savedLocale);
      }
      if (savedWorkspaceMode === "study" || savedWorkspaceMode === "workspace") {
        hasSavedWorkspaceMode = true;
        setWorkspaceModeState(savedWorkspaceMode);
      }
      if (savedLearningMode === "deep_mastery" || savedLearningMode === "exam_cram") {
        hasSavedLearningMode = true;
        setDefaultLearningModeState(savedLearningMode);
      }
      setLearningModeChosen(savedLearningChosen === "1");
      if (savedTypo) {
        try {
          const parsed = JSON.parse(savedTypo);
          if (parsed && typeof parsed === "object") {
            setTypographyState({ ...DEFAULT_TYPOGRAPHY, ...parsed });
          }
        } catch {
          // Ignore malformed typography JSON without resetting theme/locale
        }
      }
    } catch {
      document.documentElement.setAttribute("data-theme", "dark");
    }

    // Hydrate from server settings when local preferences are missing
    if (
      !hasSavedTheme ||
      !hasSavedLocale ||
      !hasSavedWorkspaceMode ||
      !hasSavedLearningMode
    ) {
      fetchAppSettingsApi()
        .then((settings) => {
          if (cancelled) return;
          const serverTheme = settings.theme;
          if (
            !hasSavedTheme &&
            !userChangedThemeRef.current &&
            (serverTheme === "light" ||
              serverTheme === "dark" ||
              serverTheme === "sepia")
          ) {
            setThemeState(serverTheme);
            document.documentElement.setAttribute("data-theme", serverTheme);
            try {
              localStorage.setItem("pw_theme", serverTheme);
            } catch {
              // ignore
            }
          }
          const serverLocale = settings.locale;
          if (
            !hasSavedLocale &&
            !userChangedLocaleRef.current &&
            (serverLocale === "vi" || serverLocale === "en")
          ) {
            setLocaleState(serverLocale);
            try {
              localStorage.setItem("pw_locale", serverLocale);
            } catch {
              // ignore
            }
          }
          const serverWsMode = settings.workspaceMode;
          if (
            !hasSavedWorkspaceMode &&
            !userChangedWorkspaceModeRef.current &&
            (serverWsMode === "study" || serverWsMode === "workspace")
          ) {
            setWorkspaceModeState(serverWsMode);
            try {
              localStorage.setItem("pw_workspace_mode", serverWsMode);
            } catch {
              // ignore
            }
          }
          const serverLearnMode = settings.defaultLearningMode;
          if (
            !hasSavedLearningMode &&
            !userChangedLearningModeRef.current &&
            (serverLearnMode === "deep_mastery" || serverLearnMode === "exam_cram")
          ) {
            setDefaultLearningModeState(serverLearnMode);
            try {
              localStorage.setItem("pw_learning_mode", serverLearnMode);
            } catch {
              // ignore
            }
          }
          if (
            settings.onboardingLearningModeDone === "true" &&
            !userChangedLearningModeRef.current
          ) {
            setLearningModeChosen(true);
            try {
              localStorage.setItem("pw_learning_mode_chosen", "1");
            } catch {
              // ignore
            }
          }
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

    try {
      localStorage.setItem("pw_theme", next);
    } catch {
      // ignore
    }
    if (persist) {
      fetch("/api/settings/app", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme: next }),
      }).catch(() => {});
    }
  }, []);

  const setLocale = useCallback((next: Locale, persist = true) => {
    userChangedLocaleRef.current = true;
    setLocaleState(next);
    try {
      localStorage.setItem("pw_locale", next);
    } catch {
      // ignore
    }
    if (persist) fetch("/api/settings/app", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locale: next }),
    }).catch(() => {});
  }, []);

  const setWorkspaceMode = useCallback((next: WorkspaceMode, persist = true) => {
    userChangedWorkspaceModeRef.current = true;
    setWorkspaceModeState(next);
    try {
      localStorage.setItem("pw_workspace_mode", next);
    } catch {
      // ignore
    }
    if (persist) {
      fetch("/api/settings/app", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceMode: next }),
      }).catch(() => {});
    }
  }, []);

  const setDefaultLearningMode = useCallback(
    (next: LearningMode, persist = true) => {
      userChangedLearningModeRef.current = true;
      setDefaultLearningModeState(next);
      setLearningModeChosen(true);
      try {
        localStorage.setItem("pw_learning_mode", next);
        localStorage.setItem("pw_learning_mode_chosen", "1");
      } catch {
        // ignore
      }
      if (persist) {
        fetch("/api/settings/app", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            defaultLearningMode: next,
            onboardingLearningModeDone: true,
          }),
        }).catch(() => {});
      }
    },
    []
  );

  const setTypography = useCallback((patch: Partial<ReaderTypography>) => {
    setTypographyState((prev) => {
      const merged = { ...prev, ...patch };
      try {
        localStorage.setItem("pw_typography", JSON.stringify(merged));
      } catch {
        // ignore
      }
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
