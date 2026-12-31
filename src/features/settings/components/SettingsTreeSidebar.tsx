"use client";

import { useState } from "react";
import {
  Activity, BookOpen, ChevronDown, Cpu, Database, GraduationCap, HardDrive, LayoutGrid, MessageSquare,
  Palette, ShieldCheck, Sparkles,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { Group } from "../navigation";

export const categoryIcons = {
  ai: Cpu, chat: MessageSquare, "quick-ai": Sparkles, knowledge: BookOpen,
  appearance: Palette, learning: GraduationCap, governance: ShieldCheck,
  data: Database, system: HardDrive, developer: Activity,
};

export function SettingsTreeSidebar({ groups, active, counts, select }: {
  groups: Group[]; active: string; counts: Record<string, number>; select: (tab: string) => void;
}) {
  const { locale, t } = useApp();
  const label = locale === "vi" ? "labelVi" : "labelEn";
  const [expanded, setExpanded] = useState(() => groups.find(g => g.items.some(s => s.tab === active))?.id);
  return (
    <nav aria-label={t("settingsBrowse")} className="min-w-0 md:sticky md:top-16 lg:top-5 md:max-h-[calc(100dvh-5rem)] md:overflow-y-auto md:pr-2">
      <select className="md:hidden w-full rounded-xl border border-border-subtle bg-bg-elevated p-3 text-sm"
        aria-label={t("settingsBrowse")} value={active} onChange={e => select(e.target.value)}>
        <option value="overview">{t("settingsOverview")}</option>
        {groups.map(g => <optgroup key={g.id} label={g[label]}>
          {g.items.map(s => <option key={s.id} value={s.tab}>{s[label]}</option>)}
        </optgroup>)}
      </select>
      <div className="hidden md:block space-y-1">
        <button type="button" onClick={() => select("overview")}
          aria-current={active === "overview" ? "page" : undefined}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold hover:bg-bg-hover aria-[current=page]:bg-accent-soft aria-[current=page]:text-accent">
          <LayoutGrid size={17} />{t("settingsOverview")}
        </button>
        <div className="my-3 border-t border-border-subtle" />
        {groups.map(g => {
          const Icon = categoryIcons[g.id];
          const open = expanded === g.id;
          const selected = g.items.some(s => s.tab === active);
          const count = g.items.reduce((n, s) => n + (counts[s.tab] ?? 0), 0);
          return (
            <div key={g.id}>
              <button type="button" aria-expanded={open} onClick={() => setExpanded(open ? undefined : g.id)}
                className={`flex items-center gap-2.5 w-full rounded-lg px-3 py-2.5 text-[13px] font-medium text-left hover:bg-bg-hover ${selected ? "text-accent" : "text-text-secondary"}`}>
                <Icon size={17} className="shrink-0" />
                <span className="flex-1">{g[label]}</span>
                {count > 0 && <span className="text-xs text-accent">{count}</span>}
                <ChevronDown size={14} className={open ? "rotate-180" : ""} />
              </button>
              {open && <div className="ml-5 border-l border-border-subtle pl-2">
                {g.items.map(s => (
                  <button key={s.id} type="button" onClick={() => select(s.tab)}
                    aria-current={active === s.tab ? "page" : undefined}
                    className="flex items-center justify-between text-left w-full rounded-lg p-2 text-[13px] text-text-secondary hover:bg-bg-hover aria-[current=page]:bg-accent-soft aria-[current=page]:text-accent aria-[current=page]:font-semibold">
                    {s[label]}{counts[s.tab] > 0 && <span className="ml-1 text-xs">{counts[s.tab]}</span>}
                  </button>
                ))}
              </div>}
            </div>
          );
        })}
      </div>
    </nav>
  );
}
