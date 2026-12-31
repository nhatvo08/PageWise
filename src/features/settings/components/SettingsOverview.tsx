"use client";

import { ArrowUpRight, Check, ChevronRight, Languages, Monitor, Moon, Sparkles, Sun, BookOpen } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { CLASSIC_THEME_ID } from "../theme-studio";
import type { Group } from "../navigation";
import type { useSettingsWorkspace } from "../hooks/useSettingsWorkspace";
import { ControlCenterOverviewBand } from "./ControlCenterOverviewBand";
import { categoryIcons } from "./SettingsTreeSidebar";

const themes = [
  { mode: "light", label: "themeLight", icon: Sun, bg: "#fff", rail: "#e8eef7", ink: "#2563eb" },
  { mode: "dark", label: "themeDark", icon: Moon, bg: "#182131", rail: "#303c51", ink: "#93b6ff" },
  { mode: "sepia", label: "themeSepia", icon: BookOpen, bg: "#fff7e7", rail: "#eae0c7", ink: "#945d24" },
] as const;

export function SettingsOverview({ ws, groups, select }: {
  ws: ReturnType<typeof useSettingsWorkspace>; groups: Group[]; select: (tab: string) => void;
}) {
  const { t, locale, setLocale, theme, setTheme } = useApp();
  const { appAppearanceSettings: appearance, uiThemeStudio: studio } = ws.appSettings;
  const follow = (followSystemTheme: boolean) => ws.updateAppField("profile", {
    appAppearanceSettings: { ...appearance, followSystemTheme },
  }, { immediate: true });
  const label = locale === "vi" ? "labelVi" : "labelEn";
  const sections = groups.flatMap(g => g.items);
  const pins = sections.filter(section => ws.appSettings[("pin." + section.tab) as keyof typeof ws.appSettings] === true);
  const shortcuts = Array.from(
    new Set([
      ...pins.map((section) => section.tab),
      "ai",
      "theme-studio",
      "ai-governance",
      "security-policies",
      "system-engine",
      "audit-health",
      "study",
      "knowledge-workspace",
      "json-editor",
    ])
  );
  return (
    <div className="space-y-7">
      <ControlCenterOverviewBand
        locale={locale}
        onSelectTab={select}
        onRefreshSettings={() => ws.loadData(false)}
      />
      <section className="rounded-2xl border border-border-subtle bg-bg-elevated px-4 py-5 sm:px-6">
        <div className="flex flex-wrap justify-between gap-3 items-center">
          <h2 className="text-base font-semibold">{t("settingsTheme")}</h2>
          <button type="button" role="switch" aria-checked={appearance.followSystemTheme}
            onClick={() => follow(!appearance.followSystemTheme)}
            className="flex items-center gap-2 text-xs text-text-secondary">
            <Monitor size={15} />{t("settingsSystem")}
            <span className={`inline-flex w-8 h-5 rounded-full p-1 ${appearance.followSystemTheme ? "bg-accent justify-end" : "bg-text-muted"}`}>
              <span className="w-3 h-3 bg-white rounded-full" />
            </span>
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:gap-4 mt-4">
          {themes.map(({ mode, label, icon: Icon, bg, rail, ink }) => (
            <button key={mode} type="button" aria-pressed={studio.activeThemeId === CLASSIC_THEME_ID && theme === mode}
              onClick={() => {
                const patch: Partial<typeof ws.appSettings> = {};
                if (appearance.followSystemTheme) {
                  patch.appAppearanceSettings = { ...appearance, followSystemTheme: false };
                }
                if (studio.activeThemeId !== CLASSIC_THEME_ID) {
                  patch.uiThemeStudio = { ...studio, activeThemeId: CLASSIC_THEME_ID };
                }
                if (Object.keys(patch).length > 0) {
                  ws.updateAppField("profile", patch, { immediate: true });
                }
                setTheme(mode);
              }}
              className="rounded-xl border border-border-subtle p-1.5 text-xs sm:text-sm hover:border-accent aria-pressed:ring-1 aria-pressed:ring-accent aria-pressed:border-accent">
              <span className="flex h-16 sm:h-20 rounded-lg overflow-hidden border border-black/10" style={{ background: bg }}>
                <span className="w-1/4 px-1.5 py-3 space-y-2" style={{ background: rail }}>
                  <span className="block rounded h-1.5" style={{ background: ink }} />
                  {[1,2].map(i => <span key={i} className="block rounded h-1 opacity-30" style={{ background: ink }} />)}
                </span>
                <span className="flex-1 p-3 space-y-2">
                  <span className="block rounded w-2/3 h-2" style={{ background: ink }} />
                  {[1,2,3].map(i => <span key={i} className="block rounded h-1 last:w-1/2" style={{ background: rail }} />)}
                </span>
              </span>
              <span className="flex items-center justify-center gap-1.5 pt-2 pb-1">
                <Icon size={14} className="hidden sm:block" />{t(label)}{theme === mode && <Check size={14} className="text-accent" />}
              </span>
            </button>
          ))}
        </div>
        {appearance.followSystemTheme && <p className="mt-2 text-xs text-text-secondary">{t("settingsManual")}</p>}
        <div className="flex flex-wrap gap-3 items-center justify-between mt-5 pt-4 border-t border-border-subtle text-sm">
          <label className="flex items-center gap-2"><Languages size={16} className="text-text-secondary" />
            <select value={locale} aria-label={t("settingsLanguage")} onChange={e => setLocale(e.target.value === "vi" ? "vi" : "en")}
              className="rounded-lg py-1 bg-bg-elevated"><option value="vi">Tiếng Việt</option><option value="en">English</option></select>
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => select("theme-studio")} className="flex items-center gap-1 text-accent font-semibold cursor-pointer">
              <Sparkles size={14} />{sections.find(s => s.tab === "theme-studio")?.[label]}<ChevronRight size={16} />
            </button>
            <button type="button" onClick={() => select("appearance")} className="flex items-center gap-1 text-text-secondary hover:text-accent font-medium cursor-pointer">
              {sections.find(s => s.tab === "appearance")?.[label]}<ChevronRight size={16} />
            </button>
          </div>
        </div>
      </section>
      <section>
        <h2 className="font-semibold mb-3">{t("settingsQuick")}</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          {shortcuts.map(tab => {
            const section = sections.find(s => s.tab === tab);
            if (!section) return null;
            const Icon = categoryIcons[section.category];
            return <button key={tab} type="button" onClick={() => select(tab)}
              className="group flex gap-3 border border-border-subtle rounded-xl bg-bg-elevated p-4 items-center text-left hover:border-accent">
              <span className="rounded-xl p-2.5 bg-accent-soft text-accent"><Icon size={18}/></span>
              <span className="flex-1 text-sm font-semibold">{section[label]}
                <span className="block mt-1 text-xs font-normal text-text-secondary">
                  {tab === "study" ? `${t("settingsStudy")} · ${ws.appSettings.dailyGoalMinutes} ${t("settingsMinutes")}`
                    : section[locale === "vi" ? "descVi" : "descEn"]}
                </span>
              </span>
              <ArrowUpRight size={15} className="shrink-0 text-text-muted group-hover:text-accent"/>
            </button>;
          })}
        </div>
      </section>
      <section>
        <h2 className="font-semibold mb-3">{t("settingsBrowse")}</h2>
        <div className="rounded-2xl border border-border-subtle bg-bg-elevated divide-y divide-border-subtle">
          {groups.map(group => {
            const Icon = categoryIcons[group.id];
            return <div key={group.id} className="p-4 sm:p-5 flex flex-col xl:flex-row gap-2 xl:gap-5">
              <h3 className="flex items-center gap-2 text-sm font-semibold xl:w-44 shrink-0"><Icon size={16} className="text-accent"/>{group[label]}</h3>
              <div className="flex flex-wrap gap-1.5">
                {group.items.map(item => <button key={item.tab} type="button" onClick={() => select(item.tab)}
                  className="rounded-lg bg-bg-secondary text-text-secondary text-[13px] px-2.5 py-1.5 hover:bg-accent-soft hover:text-accent">{item[label]}</button>)}
              </div>
            </div>;
          })}
        </div>
      </section>
    </div>
  );
}
