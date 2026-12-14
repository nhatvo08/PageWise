"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
} from "react";
import { translations, type Locale, type TranslationKey } from "@/lib/i18n/translations";

export type ThemeMode = "light" | "dark" | "sepia";
export type ReaderFont = "serif" | "sans" | "mono";

export interface ReaderTypography {
  fontSize: number;
  lineHeight: number;
  fontFamily: ReaderFont;
}

interface AppContextValue {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  locale: Locale;
  setLocale: (locale: Locale) => void;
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
  const [theme, setThemeState] = useState<ThemeMode>("light");
  const [locale, setLocaleState] = useState<Locale>("vi");
  const [typography, setTypographyState] = useState<ReaderTypography>(DEFAULT_TYPOGRAPHY);

  useEffect(() => {
    let hasSavedTheme = false;
    let hasSavedLocale = false;
    try {
      const savedTheme = localStorage.getItem("pw_theme") as ThemeMode | null;
      const savedLocale = localStorage.getItem("pw_locale") as Locale | null;
      const savedTypo = localStorage.getItem("pw_typography");
      if (savedTheme && ["light", "dark", "sepia"].includes(savedTheme)) {
        hasSavedTheme = true;
        setThemeState(savedTheme);
        document.documentElement.setAttribute("data-theme", savedTheme);
      } else {
        document.documentElement.setAttribute("data-theme", "light");
      }
      if (savedLocale && ["vi", "en"].includes(savedLocale)) {
        hasSavedLocale = true;
        setLocaleState(savedLocale);
      }
      if (savedTypo) {
        setTypographyState({ ...DEFAULT_TYPOGRAPHY, ...JSON.parse(savedTypo) });
      }
    } catch {
      document.documentElement.setAttribute("data-theme", "light");
    }

    // Only hit server settings API if localStorage has no saved preference yet
    if (!hasSavedTheme || !hasSavedLocale) {
      fetch("/api/settings/app")
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data?.settings) return;
          if (!hasSavedTheme && data.settings.theme) {
            setThemeState(data.settings.theme);
            document.documentElement.setAttribute("data-theme", data.settings.theme);
          }
          if (!hasSavedLocale && data.settings.locale) {
            setLocaleState(data.settings.locale);
          }
        })
        .catch(() => {});
    }
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("pw_theme", next);
    } catch {
      // ignore
    }
    fetch("/api/settings/app", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: next }),
    }).catch(() => {});
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      localStorage.setItem("pw_locale", next);
    } catch {
      // ignore
    }
    fetch("/api/settings/app", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locale: next }),
    }).catch(() => {});
  }, []);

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
      locale,
      setLocale,
      typography,
      setTypography,
      t,
    }),
    [theme, setTheme, locale, setLocale, typography, setTypography, t]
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
