"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import {
  AI_PARAM_LIMITS, DEFAULT_PROVIDER_OPTIONS, type AiProviderOptions,
  type ReasoningEffortOption,
} from "@/lib/ai/provider-options";
import { SAMPLING_PRESETS } from "../catalog";
import type { ProviderFormState } from "../types";
import {
  ProviderCapabilitiesSection, ProviderNetworkingSection, type ProviderHeaderRow as HeaderRow,
} from "./ProviderAdvancedSections";
import { ProviderRequestOverridesSection } from "./ProviderRequestOverridesSection";
import { SamplingOptions } from "./SamplingOptions";

interface ProviderAdvancedTabProps {
  form: ProviderFormState;
  onChange: (next: ProviderFormState) => void;
}

const REASONING_EFFORTS: ReasoningEffortOption[] = [
  "auto",
  "none",
  "minimal",
  "low",
  "medium",
  "high",
];

export function ProviderAdvancedTab({
  form,
  onChange,
}: ProviderAdvancedTabProps) {
  const { t, locale } = useApp();
  const isAnthropic = form.providerType === "anthropic";
  const maxTemp = isAnthropic ? 1.0 : 2.0;
  const opts = form.options;

  const nextUidRef = useRef(1);
  const toHeaderRows = (headers?: Record<string, string>): HeaderRow[] =>
    Object.entries(headers ?? {}).map(([key, value]) => ({
      uid: `hdr-${nextUidRef.current++}`,
      key,
      value,
    }));

  const [headerRows, setHeaderRows] = useState<HeaderRow[]>(() =>
    toHeaderRows(opts.customHeaders)
  );
  const lastSyncedHeadersRef = useRef<string>(
    JSON.stringify(opts.customHeaders ?? {})
  );

  useEffect(() => {
    const serialized = JSON.stringify(opts.customHeaders ?? {});
    if (serialized !== lastSyncedHeadersRef.current) {
      lastSyncedHeadersRef.current = serialized;
      setHeaderRows(toHeaderRows(opts.customHeaders));
    }
  }, [opts.customHeaders]);

  const [maxTokensDraft, setMaxTokensDraft] = useState(String(form.maxTokens));
  const maxTokensFocusedRef = useRef(false);
  useEffect(() => {
    if (!maxTokensFocusedRef.current) {
      setMaxTokensDraft(String(form.maxTokens));
    }
  }, [form.maxTokens]);

  const [seedDraft, setSeedDraft] = useState(
    opts.seed !== null ? String(opts.seed) : ""
  );
  const seedFocusedRef = useRef(false);
  useEffect(() => {
    if (!seedFocusedRef.current) {
      setSeedDraft(opts.seed !== null ? String(opts.seed) : "");
    }
  }, [opts.seed]);

  const [stopDraft, setStopDraft] = useState(
    (opts.stopSequences ?? []).join(", ")
  );
  const stopFocusedRef = useRef(false);
  useEffect(() => {
    if (!stopFocusedRef.current) {
      setStopDraft((opts.stopSequences ?? []).join(", "));
    }
  }, [opts.stopSequences]);

  const patchOptions = (patch: Partial<AiProviderOptions>) => {
    onChange({
      ...form,
      options: { ...opts, ...patch },
    });
  };

  const syncRowsToParent = (rows: HeaderRow[]) => {
    setHeaderRows(rows);
    const nextMap: Record<string, string> = {};
    for (const row of rows) {
      const trimmedKey = row.key.trim();
      if (trimmedKey) {
        nextMap[trimmedKey] = row.value;
      }
    }
    lastSyncedHeadersRef.current = JSON.stringify(nextMap);
    patchOptions({ customHeaders: nextMap });
  };

  const updateHeaderEntry = (
    uid: string,
    nextKey: string,
    nextVal: string
  ) => {
    syncRowsToParent(
      headerRows.map((row) =>
        row.uid === uid ? { ...row, key: nextKey, value: nextVal } : row
      )
    );
  };

  const removeHeaderEntry = (uid: string) => {
    syncRowsToParent(headerRows.filter((row) => row.uid !== uid));
  };

  const addHeaderEntry = () => {
    if (headerRows.length >= 10) return;
    const existingKeys = new Set(headerRows.map((r) => r.key.trim()));
    let candidate = "X-Custom-Header";
    let n = 1;
    while (existingKeys.has(candidate)) {
      n++;
      candidate = `X-Custom-Header-${n}`;
    }
    syncRowsToParent([
      ...headerRows,
      { uid: `hdr-${nextUidRef.current++}`, key: candidate, value: "" },
    ]);
  };

  const isUnlimitedTimeout = opts.timeoutMs === 0;
  const timeoutSec =
    typeof opts.timeoutMs === "number" && opts.timeoutMs > 0
      ? Math.round(opts.timeoutMs / 1000)
      : "";

  return (
    <div className="space-y-6">
      {/* 1. Sampling & Presets */}
      <div className="space-y-3">
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-secondary)" }}>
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
                    frequencyPenalty: isAnthropic
                      ? null
                      : preset.frequencyPenalty,
                    presencePenalty: isAnthropic
                      ? null
                      : preset.presencePenalty,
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

        <SamplingOptions {...{
          t, maxTemp, form, onChange, maxTokensDraft, maxTokensFocusedRef, setMaxTokensDraft,
          opts, patchOptions, isAnthropic, seedDraft, seedFocusedRef, setSeedDraft,
        }} />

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

      {/* 2. Reasoning / Thinking */}
      <div
        className="rounded-lg border p-3.5 space-y-3"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-secondary)" }}>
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

        {(form.providerType === "google" ||
          form.providerType === "anthropic") && (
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

      {/* 3. Capability Overrides & Context Window */}
      <ProviderCapabilitiesSection opts={opts} patchOptions={patchOptions} />

      {/* 4. Advanced Networking */}
      <ProviderNetworkingSection
        timeoutSec={timeoutSec}
        isUnlimitedTimeout={isUnlimitedTimeout}
        headerRows={headerRows}
        patchOptions={patchOptions}
        addHeaderEntry={addHeaderEntry}
        updateHeaderEntry={updateHeaderEntry}
        removeHeaderEntry={removeHeaderEntry}
      />

      {/* 6. Raw request body / query overrides */}
      <ProviderRequestOverridesSection form={form} onChange={onChange} />

      {/* 5. Model System Prompt Prefix */}
      <div className="space-y-1.5">
        <label className="block text-xs font-semibold">
          {t("advSystemPromptTitle")}
        </label>
        <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          {t("advSystemPromptSubtitle")}
        </p>
        <textarea
          rows={3}
          maxLength={2000}
          value={opts.systemPromptPrefix}
          onChange={(e) =>
            patchOptions({ systemPromptPrefix: e.target.value })
          }
          placeholder={t("advSystemPromptPlaceholder")}
          className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        />
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() =>
            onChange({
              ...form,
              temperature: 0.4,
              maxTokens: 4096,
              options: { ...DEFAULT_PROVIDER_OPTIONS, customHeaders: {} },
            })
          }
          className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer hover:opacity-80"
          style={{ color: "var(--text-secondary)" }}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{t("advResetDefaults")}</span>
        </button>
      </div>
    </div>
  );
}
