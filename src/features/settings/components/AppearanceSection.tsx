"use client";

import { Sliders } from "lucide-react";
import { useApp, type ThemeMode } from "@/components/providers/AppProvider";

interface AppearanceSectionProps {
  dailyGoalMinutes: number;
  goalSaved: boolean;
  onDailyGoalChange: (val: number) => void;
  onSaveGoal: () => void;
}

export function AppearanceSection({
  dailyGoalMinutes,
  goalSaved,
  onDailyGoalChange,
  onSaveGoal,
}: AppearanceSectionProps) {
  const { theme, setTheme, locale, setLocale, t } = useApp();

  return (
    <section
      className="rounded-xl border p-5 sm:p-6 space-y-5"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center gap-2.5">
        <Sliders className="h-5 w-5" style={{ color: "var(--accent)" }} />
        <h2 className="text-base font-semibold">{t("appearanceSection")}</h2>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div>
          <label className="block text-xs font-medium mb-2">Theme</label>
          <div className="flex gap-2">
            {(["light", "sepia", "dark"] as ThemeMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTheme(mode)}
                className="flex-1 rounded-lg border px-2.5 py-2 text-xs font-medium capitalize cursor-pointer transition-colors"
                style={{
                  backgroundColor:
                    theme === mode ? "var(--accent-soft)" : "var(--bg-primary)",
                  borderColor:
                    theme === mode ? "var(--accent)" : "var(--border-subtle)",
                  color:
                    theme === mode ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                {mode === "light"
                  ? t("themeLight")
                  : mode === "sepia"
                    ? t("themeSepia")
                    : t("themeDark")}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium mb-2">
            {t("languageLabel")}
          </label>
          <div className="flex gap-2">
            {(["vi", "en"] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => setLocale(lang)}
                className="flex-1 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor:
                    locale === lang
                      ? "var(--accent-soft)"
                      : "var(--bg-primary)",
                  borderColor:
                    locale === lang ? "var(--accent)" : "var(--border-subtle)",
                  color:
                    locale === lang ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                {lang === "vi" ? "Tiếng Việt" : "English"}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium mb-2">
            {t("dailyGoalLabel")}
          </label>
          <div className="flex gap-2">
            <input
              type="number"
              min={5}
              max={600}
              value={dailyGoalMinutes}
              onChange={(e) =>
                onDailyGoalChange(parseInt(e.target.value, 10) || 30)
              }
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            />
            <button
              type="button"
              onClick={onSaveGoal}
              className="rounded-lg px-3 py-2 text-xs font-medium shrink-0 cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {goalSaved ? t("saved") : t("save")}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
