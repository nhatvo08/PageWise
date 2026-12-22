"use client";

import { useState } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import { ConfirmDialog } from "@/components/ui";
import { useApp } from "@/components/providers/AppProvider";
import { fuzzyMatchesQuery, isSettingModified, searchSettingsDefinitions, type SettingDefinition, type SettingTier } from "@/core";
import { tabFor, type Section } from "../navigation";
import { featureDefinitions } from "../feature-catalog";
import type { useSettingsWorkspace } from "../hooks/useSettingsWorkspace";
import { FeatureField } from "./FeatureFields";

export function SettingsSearchResults({ query, modified, tier, sections, ws, values, select, clear, busy }: {
  query: string; modified: boolean; tier: SettingTier | "all"; sections: Section[];
  ws: ReturnType<typeof useSettingsWorkspace>; values: Record<string, unknown>;
  select: (tab: string) => void; clear: () => void; busy: boolean;
}) {
  const { locale, t } = useApp();
  const label = locale === "vi" ? "labelVi" : "labelEn";
  const desc = locale === "vi" ? "descVi" : "descEn";
  const [reset, setReset] = useState<SettingDefinition>();
  const results = searchSettingsDefinitions(query, { onlyModifiedFrom: modified ? values : undefined })
    .filter(d => !d.secret && (tier === "all" || tier === d.tier));
  const links = modified || tier !== "all" ? [] : sections.filter(s =>
    fuzzyMatchesQuery([s.id, s.labelEn, s.labelVi, s.descEn, s.descVi, s.keywords].join(" "), query)
  );
  const count = links.length + results.length;
  function preview(d: SettingDefinition, value: unknown) {
    if (d.id === "chatGlobalSystemPrompt" || d.id === "customStudyInstructions") return t(value ? "settingsOther" : "settingsDefault");
    if (typeof value === "boolean") return t(value ? "settingsOn" : "settingsOff");
    if (typeof value === "object") return t(isSettingModified(d, value) ? "settingsOther" : "settingsDefault");
    const option = d.enumOptions?.find(o => o.value === value);
    return option?.[label] ?? (String(value || (value === 0 ? "0" : "—")).slice(0, 64) + (d.unit ?? ""));
  }
  return (
    <section className="space-y-3">
      <div className="flex justify-between gap-3 text-sm">
        <h2 aria-live="polite" className="font-semibold">{t("settingsResults")} · {count}</h2>
        <button type="button" onClick={clear} className="text-accent">{t("settingsClear")}</button>
      </div>
      {!count && <p className="py-12 text-sm text-center text-text-secondary">{t("settingsEmpty")}</p>}
      {links.length > 0 && <div className="flex flex-wrap gap-2">
        {links.map(s => <button key={s.id} onClick={() => select(s.tab)}
          className="flex items-center gap-2 px-3 py-2 rounded-lg bg-accent-soft text-accent text-[13px]">
          {s[label]}<ArrowRight size={14} />
        </button>)}
      </div>}
      {results.map(d => {
        const value = values[d.id];
        const changed = isSettingModified(d, value);
        const target = tabFor(d.section);
        const section = sections.find(s => s.tab === target);
        return <div key={d.id} className="flex flex-wrap items-center justify-between gap-4 bg-bg-elevated rounded-xl border border-border-subtle p-4">
          <div className="flex-1 min-w-[min(100%,240px)] space-y-1.5 break-words">
            <button className="text-accent text-xs inline-flex gap-2 items-center text-left" onClick={() => select(target)}>
              {section?.[label]}<ArrowRight size={13}/>
            </button>
            <h3 className="font-semibold text-sm">{d[label]}</h3>
            <p className="text-[13px] text-text-secondary">{d[desc]}</p>
            <p className="text-xs text-text-secondary [overflow-wrap:anywhere]">
              {preview(d, value)} {changed && d.valueType !== "json" && <> · {t("settingsDefault")} {preview(d, d.defaultValue)}</>}
            </p>
          </div>
          {featureDefinitions.some(f => f.id === d.id) ? <FeatureField def={d} ws={ws} /> :
            changed && <button type="button" className="inline-flex items-center gap-1.5 text-xs text-text-secondary hover:text-accent disabled:opacity-50"
              disabled={busy} onClick={() => setReset(d)}><RotateCcw size={14}/>{t("settingsReset")}</button>}
        </div>;
      })}
      <ConfirmDialog open={!!reset} title={reset?.[label] ?? ""} description={t("settingsResetConfirm")}
        confirmLabel={t("settingsReset")} cancelLabel={t("cancel")} onCancel={() => setReset(undefined)}
        onConfirm={() => { if (reset && !busy) void ws.handleResetKey(reset.id); setReset(undefined); }} />
    </section>
  );
}
