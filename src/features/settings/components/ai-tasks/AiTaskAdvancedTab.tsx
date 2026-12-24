import { useEffect, useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { getDefaultPromptTemplate, renderPromptTemplate } from "../../prompt-template-types";
import { Chain, Choice, NumberField } from "./Fields";
import { input, button, grid, compatible, type Editor, type Entry } from "./shared";

const fields = [
  ["temperature", 0, 2, 0.05],
  ["maxTokens", 128, 2000000, 1],
  ["topP", 0, 1, 0.01],
  ["topK", 0, 1000, 1],
  ["frequencyPenalty", -2, 2, 0.1],
  ["presencePenalty", -2, 2, 0.1],
  ["seed", 0, 2147483647, 1],
] as const;
function Prompt({
  task,
  value,
  update,
  resolved,
  focusPrompt,
  variables,
}: Editor & { focusPrompt?: boolean; variables: Record<string, string> }) {
  const { t, locale } = useApp();
  const [preview, setPreview] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const original = getDefaultPromptTemplate(task.id, locale);
  const template = value.promptTemplate ?? resolved?.effectiveConfig.promptTemplate ?? original;
  useEffect(() => {
    if (focusPrompt) ref.current?.focus();
  }, [focusPrompt]);
  const insert = (key: string) => {
    const el = ref.current;
    if (!el) return;
    const start = el.selectionStart;
    const token = "{{" + key + "}}";
    update({ promptTemplate: template.slice(0, start) + token + template.slice(el.selectionEnd) });
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  };
  return (
    <section className="space-y-2">
      <h4 className="font-semibold">{t("taskTemplate")}</h4>
      <div className="flex flex-wrap gap-1" aria-label={t("taskVariables")}>
        {task.promptTemplate?.variables.map((v) => (
          <button
            className="rounded bg-accent-soft p-1 text-accent font-mono text-[11px]"
            key={v}
            onClick={() => insert(v)}
          >
            {"{{" + v + "}}"}
          </button>
        ))}
      </div>
      <textarea
        ref={ref}
        aria-label={t("taskTemplate")}
        rows={6}
        maxLength={6000}
        className={input + " leading-5"}
        value={template}
        onChange={(e) => update({ promptTemplate: e.target.value })}
        onBlur={() => {
          if (!value.promptTemplate?.trim() && value.promptTemplate !== undefined)
            update({ promptTemplate: undefined });
        }}
      />
      <div className="flex flex-wrap gap-2">
        <button className={button} onClick={() => setPreview(!preview)}>
          {t("taskPreview")}
        </button>
        <button className={button} onClick={() => update({ promptTemplate: undefined })}>
          {t("taskInherit")}
        </button>
        <button className={button} onClick={() => update({ promptTemplate: original })}>
          {t("taskRestore")}
        </button>
      </div>
      {preview && (
        <p className="rounded-lg bg-bg-secondary p-3 whitespace-pre-wrap leading-5">
          {renderPromptTemplate(template, variables)}
        </p>
      )}
    </section>
  );
}

export function AiTaskAdvancedTab(props: Editor & { focusPrompt?: boolean; variables: Record<string, string> }) {
  const { t } = useApp();
  const { task, value, providers, update, resolved } = props;
  const gen = task.kind !== "embedding";
  const effective = resolved?.effectiveConfig;
  const effort = ["auto", "none", "minimal", "low", "medium", "high"];
  const choice = (key: keyof Entry, v: string) => update({ [key]: v || undefined, presetId: undefined });
  return (
    <>
      {task.promptTemplate && <Prompt {...props} />}
      {gen && (
        <section className="space-y-3">
          <h4 className="font-semibold">{t("taskSampling")}</h4>
          <input
            type="range"
            className="w-full accent-accent"
            aria-label="Temperature"
            min={0}
            max={2}
            step={0.05}
            value={value.temperature ?? effective?.temperature ?? 0.4}
            onChange={(e) => update({ temperature: e.target.valueAsNumber, presetId: undefined })}
          />
          <div className={grid}>
            {fields.map(([key, min, max, step]) => (
              <NumberField
                key={key}
                label={key === "temperature" ? t("taskTemperature") : key === "maxTokens" ? t("taskMaxTokens") : key}
                {...{ min, max, step }}
                placeholder={String(effective?.[key] ?? t("taskInherit"))}
                value={value[key]}
                onChange={(n) => update({ [key]: n, presetId: undefined })}
              />
            ))}
          </div>
          <label className="block">
            {t("taskStop")}
            <textarea
              className={input}
              rows={2}
              value={value.stopSequences?.join("\n") ?? ""}
              onChange={(e) =>
                update({ stopSequences: e.target.value ? e.target.value.split("\n").slice(0, 8) : undefined })
              }
            />
          </label>
        </section>
      )}
      {task.capabilities.supportsReasoning && (
        <section className="space-y-2">
          <h4 className="font-semibold">{t("taskReason")}</h4>
          <div className={grid}>
            <Choice
              label={t("taskEffort")}
              value={value.reasoningEffort}
              options={effort.map((x) => [x, x])}
              change={(v) => choice("reasoningEffort", v)}
            />
            <NumberField
              label={t("taskThinkingBudget")}
              value={value.thinkingBudget}
              max={2000000}
              onChange={(thinkingBudget) => update({ thinkingBudget, presetId: undefined })}
            />
            <Choice
              label={t("taskThoughts")}
              options={[
                ["true", t("taskOn")],
                ["false", t("taskOff")],
              ]}
              value={String(value.includeThoughts ?? "")}
              change={(v) => update({ includeThoughts: v ? v === "true" : undefined, presetId: undefined })}
            />
          </div>
        </section>
      )}
      <div className={grid}>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium">{t("taskTimeout")}</span>
            <label className="inline-flex items-center gap-1.5 text-xs text-text-secondary cursor-pointer select-none">
              <input
                type="checkbox"
                checked={value.timeoutMs === 0}
                onChange={(e) =>
                  update({ timeoutMs: e.target.checked ? 0 : undefined })
                }
                className="accent-accent cursor-pointer"
              />
              <span>{t("timeoutUnlimited")}</span>
            </label>
          </div>
          {value.timeoutMs === 0 ? (
            <div className="w-full rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1.5 text-xs text-text-secondary">
              ∞ {t("timeoutUnlimited")}
            </div>
          ) : (
            <input
              className="w-full rounded-lg border border-border-subtle bg-bg-elevated px-2.5 py-1.5 text-xs"
              type="number"
              min={5}
              max={3600}
              step={1}
              value={value.timeoutMs != null ? Math.round(value.timeoutMs / 1000) : ""}
              placeholder={t("taskInherit")}
              onChange={(e) => {
                if (e.target.value === "") {
                  update({ timeoutMs: undefined });
                  return;
                }
                const n = e.target.valueAsNumber;
                if (Number.isFinite(n)) {
                  update({
                    timeoutMs: n <= 0 ? 0 : Math.min(3600, Math.round(n)) * 1000,
                  });
                }
              }}
              onBlur={() => {
                if (value.timeoutMs == null || value.timeoutMs === 0) return;
                const bounded = Math.max(5_000, Math.min(3_600_000, Math.round(value.timeoutMs)));
                if (bounded !== value.timeoutMs) update({ timeoutMs: bounded });
              }}
            />
          )}
        </div>
        <NumberField
          label={t("taskRetry")}
          max={5}
          value={value.maxRetries}
          onChange={(maxRetries) => update({ maxRetries })}
        />
      </div>
      {task.capabilities.supportsFallback && (
        <div>
          <Chain
            providers={providers.filter((p) => compatible(p, task))}
            chain={value.fallbackChain ?? []}
            change={(ids) => update({ fallbackChain: ids.length ? ids : undefined })}
          />
          <p className="mt-2 text-text-secondary">
            {value.fallbackChain?.length ? t("taskAdvancedFallback") : t("taskGlobalChain")}
          </p>
        </div>
      )}
      {task.capabilities.supportsRepairModel && (
        <div className={grid}>
          <Choice
            label={t("taskRepair")}
            options={providers.map((p) => [p.id, p.name])}
            value={value.repairProviderId}
            change={(id) => update({ repairProviderId: id || undefined, repairModel: undefined })}
          />
          <label>
            {t("taskModel")}
            <input
              className={input}
              placeholder={effective?.repairModel ?? t("taskInherit")}
              value={value.repairModel ?? ""}
              onChange={(e) => update({ repairModel: e.target.value || undefined })}
            />
          </label>
        </div>
      )}
      {gen && (
        <label className="block">
          {t("taskPrefix")}
          <textarea
            className={input}
            maxLength={2000}
            value={value.systemPromptPrefix ?? ""}
            onChange={(e) => update({ systemPromptPrefix: e.target.value || undefined })}
          />
        </label>
      )}
    </>
  );
}
