"use client";

import { useApp } from "@/components/providers/AppProvider";
import { AI_PARAM_LIMITS, type AiProviderOptions } from "@/lib/ai/provider-options";
import { MAX_TOKEN_QUICK_VALUES } from "../catalog";
import type { ProviderFormState } from "../types";

const MAX_TOKENS_MIN = AI_PARAM_LIMITS.MIN_MAX_TOKENS;
const MAX_TOKENS_MAX = AI_PARAM_LIMITS.MAX_MAX_TOKENS;
const SEED_MIN = 0;
const SEED_MAX = 2147483647;

interface SamplingOptionsProps {
  t: ReturnType<typeof useApp>["t"];
  maxTemp: 1 | 2;
  form: ProviderFormState;
  onChange: (next: ProviderFormState) => void;
  maxTokensDraft: string;
  maxTokensFocusedRef: React.RefObject<boolean>;
  setMaxTokensDraft: React.Dispatch<React.SetStateAction<string>>;
  opts: AiProviderOptions;
  patchOptions: (patch: Partial<AiProviderOptions>) => void;
  isAnthropic: boolean;
  seedDraft: string;
  seedFocusedRef: React.RefObject<boolean>;
  setSeedDraft: React.Dispatch<React.SetStateAction<string>>;
}

function MaxTokensField({
  t, form, onChange, maxTokensDraft, maxTokensFocusedRef, setMaxTokensDraft,
}: Pick<
  SamplingOptionsProps,
  "t" | "form" | "onChange" | "maxTokensDraft" | "maxTokensFocusedRef" | "setMaxTokensDraft"
>) {
  return (
    <div>
      <label className="block text-xs font-medium mb-1">{t("maxTokens")}</label>
      <input
        type="number"
        min={MAX_TOKENS_MIN}
        max={MAX_TOKENS_MAX}
        step={1}
        value={maxTokensDraft}
        onFocus={() => {
          maxTokensFocusedRef.current = true;
        }}
        onChange={(e) => {
          const raw = e.target.value;
          setMaxTokensDraft(raw);
          const trimmed = raw.trim();
          if (trimmed !== "") {
            const parsed = Math.trunc(Number(trimmed));
            if (Number.isFinite(parsed)) {
              onChange({
                ...form,
                maxTokens: Math.max(MAX_TOKENS_MIN, Math.min(MAX_TOKENS_MAX, parsed)),
              });
            }
          }
        }}
        onBlur={() => {
          maxTokensFocusedRef.current = false;
          const trimmed = maxTokensDraft.trim();
          const parsed = trimmed !== "" ? Math.trunc(Number(trimmed)) : NaN;
          const fallback = Math.max(
            MAX_TOKENS_MIN,
            Math.min(MAX_TOKENS_MAX, Number.isFinite(form.maxTokens) ? Math.trunc(form.maxTokens) : 2048)
          );
          const clamped = Number.isFinite(parsed)
            ? Math.max(MAX_TOKENS_MIN, Math.min(MAX_TOKENS_MAX, parsed))
            : fallback;
          setMaxTokensDraft(String(clamped));
          if (clamped !== form.maxTokens) {
            onChange({ ...form, maxTokens: clamped });
          }
        }}
        className="w-full rounded-lg border px-3 py-1.5 text-sm outline-none font-mono"
        style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
      />
      <div className="flex flex-wrap gap-1 mt-1.5">
        {MAX_TOKEN_QUICK_VALUES.map((val) => (
          <button
            key={val}
            type="button"
            onClick={() => onChange({ ...form, maxTokens: val })}
            className="rounded border px-1.5 py-0.5 text-[10px] font-mono cursor-pointer"
            style={{
              backgroundColor: form.maxTokens === val ? "var(--accent-soft)" : "var(--bg-primary)",
              borderColor: form.maxTokens === val ? "var(--accent)" : "var(--border-subtle)",
              color: form.maxTokens === val ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            {val / 1024}K
          </button>
        ))}
      </div>
    </div>
  );
}

interface NumericOptionFieldProps {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number | null | undefined;
  placeholder: string;
  integer?: boolean;
  onCommit: (next: number | null) => void;
}

function NumericOptionField({
  label, min, max, step, value, placeholder, integer, onCommit,
}: NumericOptionFieldProps) {
  return (
    <div>
      <label className="block text-xs font-medium mb-1">{label}</label>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={value ?? ""}
        placeholder={placeholder}
        onChange={(e) => {
          const raw = e.target.value.trim();
          if (raw === "") {
            onCommit(null);
            return;
          }
          const parsed = integer ? parseInt(raw, 10) : parseFloat(raw);
          onCommit(Math.max(min, Math.min(max, parsed || 0)));
        }}
        className="w-full rounded-lg border px-3 py-1.5 text-xs outline-none font-mono"
        style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
      />
    </div>
  );
}

function SeedField({
  t, opts, patchOptions, seedDraft, seedFocusedRef, setSeedDraft,
}: Pick<SamplingOptionsProps, "t" | "opts" | "patchOptions" | "seedDraft" | "seedFocusedRef" | "setSeedDraft">) {
  return (
    <div>
      <label className="block text-xs font-medium mb-1">{t("advSeedLabel")}</label>
      <input
        type="number"
        min={SEED_MIN}
        max={SEED_MAX}
        step={1}
        value={seedDraft}
        placeholder="Auto"
        onFocus={() => {
          seedFocusedRef.current = true;
        }}
        onChange={(e) => {
          const raw = e.target.value;
          setSeedDraft(raw);
          const trimmed = raw.trim();
          if (trimmed === "") {
            patchOptions({ seed: null });
          } else {
            const parsed = Math.trunc(Number(trimmed));
            if (Number.isFinite(parsed)) {
              patchOptions({ seed: Math.max(SEED_MIN, Math.min(SEED_MAX, parsed)) });
            }
          }
        }}
        onBlur={() => {
          seedFocusedRef.current = false;
          const trimmed = seedDraft.trim();
          if (trimmed === "") {
            setSeedDraft("");
            if (opts.seed !== null) patchOptions({ seed: null });
            return;
          }
          const parsed = Math.trunc(Number(trimmed));
          const clamped = Number.isFinite(parsed)
            ? Math.max(SEED_MIN, Math.min(SEED_MAX, parsed))
            : opts.seed;
          setSeedDraft(clamped !== null ? String(clamped) : "");
          if (clamped !== opts.seed) patchOptions({ seed: clamped });
        }}
        className="w-full rounded-lg border px-3 py-1.5 text-xs outline-none font-mono"
        style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
      />
    </div>
  );
}

export function SamplingOptions({
  t, maxTemp, form, onChange, maxTokensDraft, maxTokensFocusedRef, setMaxTokensDraft, opts,
  patchOptions, isAnthropic, seedDraft, seedFocusedRef, setSeedDraft,
}: SamplingOptionsProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
      <div>
        <div className="flex items-center justify-between text-xs mb-1">
          <label className="font-medium">{t("temperature")}</label>
          <span className="font-mono" style={{ color: "var(--accent)" }}>
            {Math.min(maxTemp, form.temperature).toFixed(2)}
          </span>
        </div>
        <input
          type="range"
          min="0"
          max={maxTemp}
          step="0.05"
          value={Math.min(maxTemp, form.temperature)}
          onChange={(e) => onChange({ ...form, temperature: parseFloat(e.target.value) })}
          className="w-full accent-[var(--accent)]"
        />
      </div>

      <MaxTokensField
        t={t}
        form={form}
        onChange={onChange}
        maxTokensDraft={maxTokensDraft}
        maxTokensFocusedRef={maxTokensFocusedRef}
        setMaxTokensDraft={setMaxTokensDraft}
      />

      <NumericOptionField
        label={t("advTopPLabel")}
        min={0}
        max={1}
        step={0.05}
        value={opts.topP}
        placeholder={t("advTopPHint")}
        onCommit={(topP) => patchOptions({ topP })}
      />

      <NumericOptionField
        label={t("advTopKLabel")}
        min={0}
        max={1000}
        step={1}
        integer
        value={opts.topK}
        placeholder={t("advTopKHint")}
        onCommit={(topK) => patchOptions({ topK })}
      />

      {!isAnthropic && (
        <>
          <SeedField
            t={t}
            opts={opts}
            patchOptions={patchOptions}
            seedDraft={seedDraft}
            seedFocusedRef={seedFocusedRef}
            setSeedDraft={setSeedDraft}
          />
          <NumericOptionField
            label={`${t("advFrequencyPenaltyLabel")} (-2 .. 2)`}
            min={-2}
            max={2}
            step={0.1}
            value={opts.frequencyPenalty}
            placeholder="Default"
            onCommit={(frequencyPenalty) => patchOptions({ frequencyPenalty })}
          />
          <NumericOptionField
            label={`${t("advPresencePenaltyLabel")} (-2 .. 2)`}
            min={-2}
            max={2}
            step={0.1}
            value={opts.presencePenalty}
            placeholder="Default"
            onCommit={(presencePenalty) => patchOptions({ presencePenalty })}
          />
        </>
      )}
    </div>
  );
}
