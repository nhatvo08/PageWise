import { useApp } from "@/components/providers/AppProvider";
import type { SettingTier } from "@/core";
import type { ProviderRow } from "../../types";
import { input, button, grid, type Editor } from "./shared";

export function NumberField({
  label,
  value,
  onChange,
  min = 0,
  max,
  step = 1,
  placeholder,
}: {
  label: string;
  value?: number | null;
  onChange: (n?: number) => void;
  min?: number;
  max: number;
  step?: number;
  placeholder?: string;
}) {
  const { t } = useApp();
  return (
    <label className="block space-y-1">
      {label}
      <input
        className={input}
        type="number"
        min={min}
        max={max}
        step={step}
        value={value ?? ""}
        placeholder={placeholder ?? t("taskInherit")}
        onChange={(e) => onChange(e.target.value === "" ? undefined : e.target.valueAsNumber)}
        onBlur={() => {
          if (value == null) return;
          const bounded = Math.min(max, Math.max(min, step === 1 ? Math.round(value) : value));
          if (bounded !== value) onChange(bounded);
        }}
      />
    </label>
  );
}

export function Choice({
  label,
  value,
  options,
  change,
  placeholder,
}: {
  label: string;
  value?: string;
  options: readonly (readonly [string, string])[];
  change: (v: string) => void;
  placeholder?: string;
}) {
  const { t } = useApp();
  return (
    <label className="block min-w-0 space-y-1">
      {label}
      <select className={input} value={value ?? ""} onChange={(e) => change(e.target.value)}>
        <option value="">{placeholder ?? t("taskInherit")}</option>
        {options.map(([v, name]) => (
          <option key={v} value={v}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Chain({
  providers,
  chain,
  change,
}: {
  providers: ProviderRow[];
  chain: string[];
  change: (ids: string[]) => void;
}) {
  const { t } = useApp();
  return (
    <div className="space-y-2">
      <Choice
        label={t("taskFallback")}
        placeholder={t("taskAdd")}
        options={providers.filter((p) => !chain.includes(p.id) && chain.length < 10).map((p) => [p.id, p.name])}
        change={(id) => id && change([...chain, id])}
      />
      {chain.map((id, i) => (
        <div key={id} className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate">
            {i + 1}. {providers.find((p) => p.id === id)?.name ?? id}
          </span>
          <button
            className={button}
            disabled={!i}
            aria-label={t("taskMove")}
            onClick={() => {
              const next = chain.slice();
              next.splice(i, 1);
              next.splice(i - 1, 0, id);
              change(next);
            }}
          >
            ↑
          </button>
          <button
            className={button}
            aria-label={t("taskRemove")}
            onClick={() => change(chain.filter((x) => x !== id))}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

export function Params({ task, value, update, tier }: Editor & { tier: SettingTier }) {
  const { t, locale } = useApp();
  const params = task.taskParams?.filter((p) => p.tier === tier);
  if (!params?.length) return null;
  const name = locale === "vi" ? "labelVi" : "labelEn";
  return (
    <section className="space-y-2">
      <h4 className="font-semibold">{t("taskParams")}</h4>
      <div className={grid}>
        {params.map((p) => {
          const v = value.taskParams?.[p.key];
          const change = (next?: string | number | boolean) => {
            const taskParams = { ...value.taskParams };
            if (next === undefined) delete taskParams[p.key];
            else taskParams[p.key] = next;
            update({ taskParams: Object.keys(taskParams).length ? taskParams : undefined });
          };
          const label = p[name] + (p.unit ? " (" + p.unit + ")" : "");
          const placeholder =
            t("taskInherit") +
            " · " +
            (typeof p.defaultValue === "boolean" ? t(p.defaultValue ? "taskOn" : "taskOff") : p.defaultValue);
          if (p.type === "number")
            return (
              <NumberField
                key={p.key}
                {...{ label, placeholder, min: p.min, max: p.max ?? 2000000, step: p.step }}
                value={typeof v === "number" ? v : undefined}
                onChange={change}
              />
            );
          if (p.type === "string")
            return (
              <label key={p.key}>
                {label}
                <input
                  className={input}
                  placeholder={placeholder}
                  value={String(v ?? "")}
                  onChange={(e) => change(e.target.value || undefined)}
                />
              </label>
            );
          return (
            <Choice
              key={p.key}
              {...{ label, placeholder }}
              value={String(v ?? "")}
              options={
                p.type === "boolean"
                  ? [
                      ["true", t("taskOn")],
                      ["false", t("taskOff")],
                    ]
                  : (p.options ?? []).map((o) => [o.value, o[name]])
              }
              change={(x) => change(!x ? undefined : p.type === "boolean" ? x === "true" : x)}
            />
          );
        })}
      </div>
    </section>
  );
}
