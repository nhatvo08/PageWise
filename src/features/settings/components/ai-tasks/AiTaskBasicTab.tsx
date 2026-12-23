import { useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { ArrowDownToLine, Brain, Check, GraduationCap, Lightbulb, Scale, WandSparkles, Zap, type LucideIcon } from "lucide-react";
import { ModelCombobox } from "../ModelCombobox";
import { discoverModelsApi } from "../../api";
import { PROVIDER_PRESETS } from "../../catalog";
import type { DiscoveredModelOption, ProviderRow } from "../../types";
import { presets, applyPreset, AI_TASK_PRESETS, getPresetPatchForTask, hasPresetSettings, recommendedSettings } from "../../ai-tasks";
import { taskModel, compatible, type Editor, type Entry } from "./shared";
import { Choice } from "./Fields";

function Picker({
  provider,
  embedding,
  value,
  change,
  placeholder,
}: {
  provider?: ProviderRow;
  embedding: boolean;
  value?: string;
  change: (model: string) => void;
  placeholder: string;
}) {
  const { t } = useApp();
  const [models, setModels] = useState<DiscoveredModelOption[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const discover = async () => {
    if (!provider) return;
    setBusy(true);
    setError("");
    try {
      const result = await discoverModelsApi({ providerId: provider.id });
      if (result.ok) setModels(result.models);
      else setError(result.error || t("discoverModelsFailed"));
    } catch {
      setError(t("discoverModelsFailed"));
    } finally {
      setBusy(false);
    }
  };
  const curated = PROVIDER_PRESETS.filter((p) => p.providerType === provider?.providerType).flatMap((p) =>
    embedding ? p.recommendedEmbeddingModels : p.recommendedModels,
  );
  const configured =
    provider?.models
      .filter((m) => m.kind === (embedding ? "embedding" : "chat"))
      .map((m) => ({ id: m.id, label: m.id })) ?? [];
  return (
    <ModelCombobox
      label={t("taskModel")}
      value={value ?? ""}
      placeholder={placeholder}
      curatedModels={Array.from(new Map([...curated, ...configured].map((m) => [m.id, m])).values())}
      discoveredModels={models}
      discovering={busy}
      discoverError={error}
      onDiscover={provider ? discover : undefined}
      onChange={change}
    />
  );
}

const presetIcons: Record<string, LucideIcon> = {
  inherit: ArrowDownToLine, academic: GraduationCap, balanced: Scale, creative: Lightbulb,
  "fast-eco": Zap, "deep-thinking": Brain,
};

export function AiTaskBasicTab({
  task, value, update, providers, resolved, replace, inherited,
}: Editor & { replace: (entry: Entry) => void; inherited: Entry }) {
  const { t, locale } = useApp();
  const available = providers.filter((p) => compatible(p, task));
  const parent = taskModel(task, providers, inherited);
  const { provider, model } = taskModel(task, providers, { ...inherited, ...value });
  const active = value.presetId ?? (hasPresetSettings(value) ? undefined : "inherit");
  const availablePresets = AI_TASK_PRESETS.filter((p) => getPresetPatchForTask(p.id, task));
  const selected = availablePresets.find((p) => p.id === active);
  const missing = available.some((p) => p.id === value.providerId) ? undefined : value.providerId;
  return (
    <>
      {available.length > 0 && (
        <div className="space-y-3">
          <Choice
            label={t("taskprovider")}
            options={[
              ...(missing ? [[missing, t("taskNoProvider")] as const] : []),
              ...available.map((p) => [p.id, p.name] as const),
            ]}
            value={value.providerId}
            placeholder={[t("taskInherit"), parent.provider?.name].filter(Boolean).join(" · ")}
            change={(id) => update({ providerId: id || undefined, model: undefined })}
          />
          {missing && <p role="alert" className="text-danger">{t("taskMissingProvider")}</p>}
          <Picker
            key={provider?.id}
            provider={provider}
            embedding={task.kind === "embedding"}
            value={value.model}
            placeholder={model || t("taskInherit")}
            change={(model) => update({ model: model || undefined })}
          />
        </div>
      )}
      {task.kind === "vision" && resolved?.supportsVision === false && (
        <p className="rounded-lg bg-amber-500/10 p-3 text-amber-600">{t("taskVision")}</p>
      )}
      {task.kind !== "embedding" && (
        <section className="space-y-2">
          <h4 className="text-[13px] font-semibold">{t("taskPreset")}</h4>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,142px),1fr))] gap-2">
            {presets.map(([id, vi, en]) => {
              const preset = availablePresets.find((p) => p.id === id);
              if (id !== "inherit" && !preset) return null;
              const Icon = presetIcons[id] ?? WandSparkles;
              return (
                <button
                  key={id}
                  aria-pressed={active === id}
                  title={preset ? preset[locale === "vi" ? "descVi" : "descEn"] : t("taskInheritPreset")}
                  className="flex items-center gap-2 rounded-lg border border-border-subtle px-2.5 py-3 text-left font-medium transition-colors hover:bg-bg-hover aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent"
                  onClick={() => replace(applyPreset(value, id, task))}
                >
                  <Icon size={15} className="shrink-0" />
                  {locale === "vi" ? vi : en}
                  {active === id && <Check size={14} className="ml-auto shrink-0" />}
                </button>
              );
            })}
          </div>
          {(selected || active === "inherit") && (
            <p className="leading-5 text-text-secondary">
              {selected ? selected[locale === "vi" ? "descVi" : "descEn"] : t("taskInheritPreset")}
            </p>
          )}
        </section>
      )}
      {task.recommendedDefaults && (
        <button
          className="inline-flex items-center gap-1.5 font-medium text-accent hover:underline"
          onClick={() => update({ ...recommendedSettings(task), presetId: undefined })}
        >
          <WandSparkles size={14} />{t("taskRecommend")}
        </button>
      )}
    </>
  );
}
