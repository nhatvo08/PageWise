"use client";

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

export type ThemeMode = "light" | "dark" | "sepia";
export type ReaderFont = "serif" | "sans" | "mono";

export interface ReaderTypography {
  fontSize: number;
  lineHeight: number;
  fontFamily: ReaderFont;
}

interface AppContextValue {
  accountEmail?: string;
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

export function AppProvider({ children, accountEmail }: { children: React.ReactNode; accountEmail?: string }) {
  const [theme, setThemeState] = useState<ThemeMode>("light");
  const [locale, setLocaleState] = useState<Locale>("vi");
  const [typography, setTypographyState] = useState<ReaderTypography>(DEFAULT_TYPOGRAPHY);
  useEffect(() => {
    const reload = () => window.location.reload();
    const restore = (event: PageTransitionEvent) => { if (event.persisted) reload(); };
    window.addEventListener("pageshow", restore);
    const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("pw_session") : null;
    channel?.addEventListener("message", reload);
    return () => {
      channel?.close();
      window.removeEventListener("pageshow", restore);
    };
  }, []);

  const userChangedThemeRef = useRef(false);
  const userChangedLocaleRef = useRef(false);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    let cancelled = false;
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
      document.documentElement.setAttribute("data-theme", "light");
    }

    // Only hit server settings API if localStorage has no saved preference yet
    if (accountEmail && (!hasSavedTheme || !hasSavedLocale)) {
      fetch("/api/settings/app")
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (cancelled || !data?.settings) return;
          const serverTheme = data.settings.theme;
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
          const serverLocale = data.settings.locale;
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
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [accountEmail]);

  const setTheme = useCallback((next: ThemeMode) => {
    userChangedThemeRef.current = true;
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
    userChangedLocaleRef.current = true;
    setLocaleState(next);
    try {
      localStorage.setItem("pw_locale", next);
    } catch {
      // ignore
    }
    if (accountEmail) fetch("/api/settings/app", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locale: next }),
    }).catch(() => {});
  }, [accountEmail]);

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
      accountEmail,
      theme,
      setTheme,
      locale,
      setLocale,
      typography,
      setTypography,
      t,
    }),
    [accountEmail, theme, setTheme, locale, setLocale, typography, setTypography, t]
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
