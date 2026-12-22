"use client";

import { RotateCcw } from "lucide-react";
import { isSettingModified, type SettingDefinition } from "@/core";
import { useApp } from "@/components/providers/AppProvider";
import type { Section } from "../navigation";
import type { useSettingsWorkspace } from "../hooks/useSettingsWorkspace";
import { featureDefinitions } from "../feature-catalog";
import { SaveStatusBadge } from "./SaveStatusBadge";

type Workspace = ReturnType<typeof useSettingsWorkspace>;

export function FeatureField({ def, ws }: { def: SettingDefinition; ws: Workspace }) {
  const { locale, t } = useApp();
  const label = locale === "vi" ? "labelVi" : "labelEn";
  const value = ws.appSettings[def.id as keyof typeof ws.appSettings];
  const update = (next: unknown) => ws.updateAppField("profile", { [def.id]: next }, { immediate: def.valueType !== "string" });
  const style = "rounded-lg border border-border-subtle bg-bg-primary px-3 py-2 text-sm max-w-full";
  return (
    <div className="flex items-center gap-2">
      {def.valueType === "boolean" ?
        <button type="button" role="switch" aria-checked={Boolean(value)} aria-label={def[label]} onClick={() => update(!value)}
          className="flex w-10 h-6 p-1 rounded-full bg-text-muted aria-checked:bg-accent aria-checked:justify-end">
          <span className="h-4 w-4 rounded-full bg-white shadow-sm" />
        </button> : def.valueType === "enum" ?
        <select className={style} value={String(value)} aria-label={def[label]} onChange={e => update(e.target.value)}>
          {def.enumOptions?.map(o => <option key={o.value} value={o.value}>{o[label]}</option>)}
        </select> : def.valueType === "number" ?
        <select className={style} value={Number(value)} aria-label={def[label]} onChange={e => update(Number(e.target.value))}>
          {Array.from({ length: def.max! - def.min! + 1 }, (_, n) => <option key={n}>{def.min! + n}</option>)}
        </select> :
        <input className={style + " min-w-0"} value={String(value)} maxLength={def.max} aria-label={def[label]}
          onChange={e => update(e.target.value)} />}
      {isSettingModified(def, value) && <button type="button" className="text-text-secondary p-2 hover:text-accent"
        title={t("settingsReset")} aria-label={t("settingsReset") + " · " + def[label]} onClick={() => update(def.defaultValue)}>
        <RotateCcw size={15}/>
      </button>}
    </div>
  );
}

export function FeatureFields({ section, ws }: { section: Section; ws: Workspace }) {
  const { locale, t } = useApp();
  const label = locale === "vi" ? "labelVi" : "labelEn";
  const desc = locale === "vi" ? "descVi" : "descEn";
  const fields = featureDefinitions.filter(d => d.section === section.id);
  if (!fields.length) return null;
  return (
    <section className="rounded-2xl border border-border-subtle bg-bg-elevated p-5 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">{section[label]}</h2><SaveStatusBadge status={ws.saveStatus.profile} />
      </div>
      <p className="text-sm text-text-secondary mt-1 mb-5">{section[desc]}</p>
      {fields.map(d => <div key={d.id} className="flex flex-wrap items-center gap-3 justify-between py-5 last:pb-0 border-t border-border-subtle">
        <div className="flex-1 min-w-[min(100%,200px)]">
          <h3 className="text-sm font-medium">{d[label]}</h3>
          <p className="text-[13px] mt-1 text-text-secondary">{d[desc]}</p>
          {d.tier !== "basic" && <span className="text-xs text-accent">{t("settingsAdvanced")}</span>}
        </div>
        <FeatureField def={d} ws={ws} />
      </div>)}
    </section>
  );
}
