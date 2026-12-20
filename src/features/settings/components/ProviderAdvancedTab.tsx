"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, RotateCcw, Trash2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import {
  AI_PARAM_LIMITS,
  DEFAULT_PROVIDER_OPTIONS,
  type AiProviderOptions,
  type CapabilityOverride,
  type ReasoningEffortOption,
} from "@/lib/ai/provider-options";
import {
  CONTEXT_WINDOW_QUICK_VALUES,
  MAX_TOKEN_QUICK_VALUES,
  SAMPLING_PRESETS,
} from "../catalog";
import type { ProviderFormState } from "../types";
import { ProviderRequestOverridesSection } from "./ProviderRequestOverridesSection";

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

function TriStateToggle({
  label,
  value,
  onChange,
  labels,
}: {
  label: string;
  value: CapabilityOverride;
  onChange: (next: CapabilityOverride) => void;
  labels: { auto: string; enabled: string; disabled: string };
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-xs font-medium">{label}</span>
      <div className="flex gap-1">
        {(["auto", "enabled", "disabled"] as const).map((opt) => (
          <button
            key={opt}
            type="button"
            onClick={() => onChange(opt)}
            className="rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor:
                value === opt ? "var(--accent-soft)" : "var(--bg-elevated)",
              borderColor:
                value === opt ? "var(--accent)" : "var(--border-subtle)",
              color: value === opt ? "var(--accent)" : "var(--text-secondary)",
            }}
          >
            {labels[opt]}
          </button>
        ))}
      </div>
    </div>
  );
}

interface HeaderRow {
  uid: string;
  key: string;
  value: string;
}

const MAX_TOKENS_MIN = AI_PARAM_LIMITS.MIN_MAX_TOKENS;
const MAX_TOKENS_MAX = AI_PARAM_LIMITS.MAX_MAX_TOKENS;
const SEED_MIN = 0;
const SEED_MAX = 2147483647;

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

  const timeoutSec = opts.timeoutMs ? Math.round(opts.timeoutMs / 1000) : "";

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
              onChange={(e) =>
                onChange({ ...form, temperature: parseFloat(e.target.value) })
              }
              className="w-full accent-[var(--accent)]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">
              {t("maxTokens")}
            </label>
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
                      maxTokens: Math.max(
                        MAX_TOKENS_MIN,
                        Math.min(MAX_TOKENS_MAX, parsed)
                      ),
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
                  Math.min(
                    MAX_TOKENS_MAX,
                    Number.isFinite(form.maxTokens)
                      ? Math.trunc(form.maxTokens)
                      : 2048
                  )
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
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            />
            <div className="flex flex-wrap gap-1 mt-1.5">
              {MAX_TOKEN_QUICK_VALUES.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => onChange({ ...form, maxTokens: val })}
                  className="rounded border px-1.5 py-0.5 text-[10px] font-mono cursor-pointer"
                  style={{
                    backgroundColor:
                      form.maxTokens === val
                        ? "var(--accent-soft)"
                        : "var(--bg-primary)",
                    borderColor:
                      form.maxTokens === val
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                    color:
                      form.maxTokens === val
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                  }}
                >
                  {val / 1024}K
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">
              {t("advTopPLabel")}
            </label>
            <input
              type="number"
              min={0}
              max={1}
              step={0.05}
              value={opts.topP ?? ""}
              placeholder={t("advTopPHint")}
              onChange={(e) => {
                const raw = e.target.value.trim();
                patchOptions({
                  topP:
                    raw === ""
                      ? null
                      : Math.max(0, Math.min(1, parseFloat(raw) || 0)),
                });
              }}
              className="w-full rounded-lg border px-3 py-1.5 text-xs outline-none font-mono"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">
              {t("advTopKLabel")}
            </label>
            <input
              type="number"
              min={0}
              max={1000}
              step={1}
              value={opts.topK ?? ""}
              placeholder={t("advTopKHint")}
              onChange={(e) => {
                const raw = e.target.value.trim();
                patchOptions({
                  topK:
                    raw === ""
                      ? null
                      : Math.max(0, Math.min(1000, parseInt(raw, 10) || 0)),
                });
              }}
              className="w-full rounded-lg border px-3 py-1.5 text-xs outline-none font-mono"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </div>

          {!isAnthropic && (
            <div>
              <label className="block text-xs font-medium mb-1">
                {t("advSeedLabel")}
              </label>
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
                      patchOptions({
                        seed: Math.max(SEED_MIN, Math.min(SEED_MAX, parsed)),
                      });
                    }
                  }
                }}
                onBlur={() => {
                  seedFocusedRef.current = false;
                  const trimmed = seedDraft.trim();
                  if (trimmed === "") {
                    setSeedDraft("");
                    if (opts.seed !== null) {
                      patchOptions({ seed: null });
                    }
                    return;
                  }
                  const parsed = Math.trunc(Number(trimmed));
                  const clamped = Number.isFinite(parsed)
                    ? Math.max(SEED_MIN, Math.min(SEED_MAX, parsed))
                    : opts.seed;
                  setSeedDraft(clamped !== null ? String(clamped) : "");
                  if (clamped !== opts.seed) {
                    patchOptions({ seed: clamped });
                  }
                }}
                className="w-full rounded-lg border px-3 py-1.5 text-xs outline-none font-mono"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </div>
          )}

          {!isAnthropic && (
            <>
              <div>
                <label className="block text-xs font-medium mb-1">
                  {t("advFrequencyPenaltyLabel")} (-2 .. 2)
                </label>
                <input
                  type="number"
                  min={-2}
                  max={2}
                  step={0.1}
                  value={opts.frequencyPenalty ?? ""}
                  placeholder="Default"
                  onChange={(e) => {
                    const raw = e.target.value.trim();
                    patchOptions({
                      frequencyPenalty:
                        raw === ""
                          ? null
                          : Math.max(-2, Math.min(2, parseFloat(raw) || 0)),
                    });
                  }}
                  className="w-full rounded-lg border px-3 py-1.5 text-xs outline-none font-mono"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">
                  {t("advPresencePenaltyLabel")} (-2 .. 2)
                </label>
                <input
                  type="number"
                  min={-2}
                  max={2}
                  step={0.1}
                  value={opts.presencePenalty ?? ""}
                  placeholder="Default"
                  onChange={(e) => {
                    const raw = e.target.value.trim();
                    patchOptions({
                      presencePenalty:
                        raw === ""
                          ? null
                          : Math.max(-2, Math.min(2, parseFloat(raw) || 0)),
                    });
                  }}
                  className="w-full rounded-lg border px-3 py-1.5 text-xs outline-none font-mono"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
              </div>
            </>
          )}
        </div>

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
      <div
        className="rounded-lg border p-3.5 space-y-3"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-secondary)" }}>
            {t("advCapabilitiesTitle")}
          </h4>
          <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
            {t("advCapabilitiesSubtitle")}
          </p>
        </div>

        <div className="space-y-2.5">
          <TriStateToggle
            label={t("advVisionOverride")}
            value={opts.supportsVisionOverride}
            onChange={(v) => patchOptions({ supportsVisionOverride: v })}
            labels={{
              auto: t("advOverrideAuto"),
              enabled: t("advOverrideOn"),
              disabled: t("advOverrideOff"),
            }}
          />
          <TriStateToggle
            label={t("advStructuredOverride")}
            value={opts.supportsStructuredOutputOverride}
            onChange={(v) =>
              patchOptions({ supportsStructuredOutputOverride: v })
            }
            labels={{
              auto: t("advOverrideAuto"),
              enabled: t("advOverrideOn"),
              disabled: t("advOverrideOff"),
            }}
          />
          <TriStateToggle
            label={t("advReasoningOverride")}
            value={opts.isReasoningModelOverride}
            onChange={(v) => patchOptions({ isReasoningModelOverride: v })}
            labels={{
              auto: t("advOverrideAuto"),
              enabled: t("advOverrideOn"),
              disabled: t("advOverrideOff"),
            }}
          />
        </div>

        <div className="pt-1 space-y-1.5">
          <label className="block text-xs font-medium">
            {t("advContextWindowLabel")}
          </label>
          <div className="flex flex-wrap items-center gap-1.5">
            {CONTEXT_WINDOW_QUICK_VALUES.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => patchOptions({ contextWindow: item.value })}
                className="rounded-md border px-2 py-1 text-[11px] font-mono cursor-pointer"
                style={{
                  backgroundColor:
                    opts.contextWindow === item.value
                      ? "var(--accent-soft)"
                      : "var(--bg-elevated)",
                  borderColor:
                    opts.contextWindow === item.value
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  color:
                    opts.contextWindow === item.value
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                }}
              >
                {item.label}
              </button>
            ))}
            <input
              type="number"
              min={1024}
              max={2000000}
              value={opts.contextWindow ?? ""}
              placeholder="Tokens"
              onChange={(e) => {
                const raw = e.target.value.trim();
                patchOptions({
                  contextWindow:
                    raw === ""
                      ? null
                      : Math.max(
                          1024,
                          Math.min(2000000, parseInt(raw, 10) || 32768)
                        ),
                });
              }}
              className="w-28 rounded-md border px-2 py-1 text-xs font-mono outline-none"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </div>
          <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            {t("advContextWindowHint")}
          </p>
        </div>
      </div>

      {/* 4. Advanced Networking */}
      <div
        className="rounded-lg border p-3.5 space-y-3"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <h4 className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-secondary)" }}>
          {t("advNetworkingTitle")}
        </h4>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">
              {t("advTimeoutLabel")}
            </label>
            <input
              type="number"
              min={5}
              max={300}
              value={timeoutSec}
              placeholder="Auto (45-90s)"
              onChange={(e) => {
                const raw = e.target.value.trim();
                patchOptions({
                  timeoutMs:
                    raw === ""
                      ? null
                      : Math.max(5, Math.min(300, parseInt(raw, 10) || 60)) *
                        1000,
                });
              }}
              className="w-full rounded-lg border px-3 py-1.5 text-xs font-mono outline-none"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            />
            <p className="text-[11px] mt-1" style={{ color: "var(--text-muted)" }}>
              {t("advTimeoutHint")}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium">
              {t("advCustomHeadersLabel")}
            </label>
            <button
              type="button"
              onClick={addHeaderEntry}
              disabled={headerRows.length >= 10}
              className="inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer disabled:opacity-50"
              style={{ color: "var(--accent)" }}
            >
              <Plus className="h-3 w-3" />
              <span>{t("advAddHeaderBtn")}</span>
            </button>
          </div>
          <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            {t("advCustomHeadersHint")}
          </p>
          {headerRows.map((row) => (
            <div key={row.uid} className="flex items-center gap-2">
              <input
                value={row.key}
                onChange={(e) =>
                  updateHeaderEntry(row.uid, e.target.value, row.value)
                }
                placeholder={t("advHeaderKeyPlaceholder")}
                className="w-2/5 rounded-lg border px-2.5 py-1.5 text-xs font-mono outline-none"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              />
              <input
                value={row.value}
                onChange={(e) =>
                  updateHeaderEntry(row.uid, row.key, e.target.value)
                }
                placeholder={t("advHeaderValuePlaceholder")}
                className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-mono outline-none"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              />
              <button
                type="button"
                onClick={() => removeHeaderEntry(row.uid)}
                className="rounded-lg border p-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--danger)",
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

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
