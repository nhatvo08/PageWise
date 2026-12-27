"use client";

import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import { useApp } from "@/components/providers/AppProvider";
import {
  AI_PARAM_LIMITS,
  type AiProviderOptions,
  type ReasoningEffortOption,
} from "@/lib/ai/provider-options";
import { SAMPLING_PRESETS } from "../catalog";
import type { ProviderFormState } from "../types";
import { SamplingOptions } from "./SamplingOptions";

const REASONING_EFFORTS: ReasoningEffortOption[] = [
  "auto",
  "none",
  "minimal",
  "low",
  "medium",
  "high",
];

export function SamplingPresetsSection({
  form,
  isAnthropic,
  maxTemp,
  maxTokensDraft,
  maxTokensFocusedRef,
  setMaxTokensDraft,
  seedDraft,
  seedFocusedRef,
  setSeedDraft,
  stopDraft,
  stopFocusedRef,
  setStopDraft,
  onChange,
  patchOptions,
}: {
  form: ProviderFormState;
  isAnthropic: boolean;
  maxTemp: 1 | 2;
  maxTokensDraft: string;
  maxTokensFocusedRef: MutableRefObject<boolean>;
  setMaxTokensDraft: Dispatch<SetStateAction<string>>;
  seedDraft: string;
  seedFocusedRef: MutableRefObject<boolean>;
  setSeedDraft: Dispatch<SetStateAction<string>>;
  stopDraft: string;
  stopFocusedRef: MutableRefObject<boolean>;
  setStopDraft: (next: string) => void;
  onChange: (next: ProviderFormState) => void;
  patchOptions: (patch: Partial<AiProviderOptions>) => void;
}) {
  const { t, locale } = useApp();
  const opts = form.options;

  return (
    <div className="space-y-3">
      <div>
        <h4
          className="text-xs font-semibold uppercase tracking-wide"
          style={{ color: "var(--text-secondary)" }}
        >
          {t("advSamplingTitle")}
        </h4>
        <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
          {t("advSamplingSubtitle")}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {SAMPLING_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() =>
              onChange({
                ...form,
                temperature: isAnthropic
                  ? Math.min(1, preset.temperature)
                  : preset.temperature,
                options: {
                  ...opts,
                  topP: preset.topP,
                  frequencyPenalty: isAnthropic ? null : preset.frequencyPenalty,
                  presencePenalty: isAnthropic ? null : preset.presencePenalty,
                },
              })
            }
            className="text-left rounded-lg border p-2.5 cursor-pointer hover:opacity-90"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="text-xs font-semibold">
              {locale === "vi" ? preset.labelVi : preset.labelEn}
            </div>
            <div
              className="text-[11px] mt-0.5 leading-snug"
              style={{ color: "var(--text-muted)" }}
            >
              {locale === "vi" ? preset.descVi : preset.descEn}
            </div>
          </button>
        ))}
      </div>

      <SamplingOptions
        t={t}
        maxTemp={maxTemp}
        form={form}
        onChange={onChange}
        maxTokensDraft={maxTokensDraft}
        maxTokensFocusedRef={maxTokensFocusedRef}
        setMaxTokensDraft={setMaxTokensDraft}
        opts={opts}
        patchOptions={patchOptions}
        isAnthropic={isAnthropic}
        seedDraft={seedDraft}
        seedFocusedRef={seedFocusedRef}
        setSeedDraft={setSeedDraft}
      />

      <div className="space-y-1">
        <label className="block text-xs font-medium">
          {t("advStopSequencesLabel")}
        </label>
        <input
          value={stopDraft}
          placeholder={t("advStopSequencesPlaceholder")}
          onFocus={() => {
            stopFocusedRef.current = true;
          }}
          onChange={(e) => {
            const raw = e.target.value;
            setStopDraft(raw);
            patchOptions({
              stopSequences: raw
                .split(/[\n,]+/)
                .map((item) => item.trim())
                .filter(Boolean)
                .slice(0, 8),
            });
          }}
          onBlur={() => {
            stopFocusedRef.current = false;
            setStopDraft((opts.stopSequences ?? []).join(", "));
          }}
          className="w-full rounded-lg border px-3 py-1.5 text-xs outline-none font-mono"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        />
        <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          {t("advStopSequencesHint")}
        </p>
      </div>
    </div>
  );
}

export function ReasoningThinkingSection({
  providerType,
  opts,
  patchOptions,
}: {
  providerType: ProviderFormState["providerType"];
  opts: AiProviderOptions;
  patchOptions: (patch: Partial<AiProviderOptions>) => void;
}) {
  const { t } = useApp();

  return (
    <div
      className="rounded-lg border p-3.5 space-y-3"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div>
        <h4
          className="text-xs font-semibold uppercase tracking-wide"
          style={{ color: "var(--text-secondary)" }}
        >
          {t("advReasoningTitle")}
        </h4>
        <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
          {t("advReasoningSubtitle")}
        </p>
      </div>

      <div className="space-y-1.5">
        <label className="block text-xs font-medium">
          {t("advReasoningEffortLabel")}
        </label>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
          {REASONING_EFFORTS.map((effort) => (
            <button
              key={effort}
              type="button"
              onClick={() => patchOptions({ reasoningEffort: effort })}
              className="rounded-md border px-2 py-1.5 text-xs font-medium capitalize cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  opts.reasoningEffort === effort
                    ? "var(--accent-soft)"
                    : "var(--bg-elevated)",
                borderColor:
                  opts.reasoningEffort === effort
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                color:
                  opts.reasoningEffort === effort
                    ? "var(--accent)"
                    : "var(--text-secondary)",
              }}
            >
              {effort}
            </button>
          ))}
        </div>
      </div>

      {(providerType === "google" || providerType === "anthropic") && (
        <div>
          <label className="block text-xs font-medium mb-1">
            {t("advThinkingBudgetLabel")}
          </label>
          <input
            type="number"
            min={AI_PARAM_LIMITS.MIN_THINKING_BUDGET}
            max={AI_PARAM_LIMITS.MAX_THINKING_BUDGET}
            step={512}
            value={opts.thinkingBudget ?? ""}
            placeholder={t("advThinkingBudgetHint")}
            onChange={(e) => {
              const raw = e.target.value.trim();
              patchOptions({
                thinkingBudget:
                  raw === ""
                    ? null
                    : Math.max(
                        AI_PARAM_LIMITS.MIN_THINKING_BUDGET,
                        Math.min(
                          AI_PARAM_LIMITS.MAX_THINKING_BUDGET,
                          parseInt(raw, 10) || 0
                        )
                      ),
              });
            }}
            className="w-full rounded-lg border px-3 py-1.5 text-xs outline-none font-mono"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          />
        </div>
      )}
    </div>
  );
}
