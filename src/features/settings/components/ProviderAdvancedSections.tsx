"use client";

import { Plus, Trash2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type {
  AiProviderOptions,
  CapabilityOverride,
} from "@/lib/ai/provider-options";
import { CONTEXT_WINDOW_QUICK_VALUES } from "../catalog";

export interface ProviderHeaderRow {
  uid: string;
  key: string;
  value: string;
}

export function TriStateToggle({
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

export function ProviderCapabilitiesSection({
  opts,
  patchOptions,
}: {
  opts: AiProviderOptions;
  patchOptions: (patch: Partial<AiProviderOptions>) => void;
}) {
  const { t } = useApp();
  const labels = {
    auto: t("advOverrideAuto"),
    enabled: t("advOverrideOn"),
    disabled: t("advOverrideOff"),
  };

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
          labels={labels}
        />
        <TriStateToggle
          label={t("advStructuredOverride")}
          value={opts.supportsStructuredOutputOverride}
          onChange={(v) =>
            patchOptions({ supportsStructuredOutputOverride: v })
          }
          labels={labels}
        />
        <TriStateToggle
          label={t("advReasoningOverride")}
          value={opts.isReasoningModelOverride}
          onChange={(v) => patchOptions({ isReasoningModelOverride: v })}
          labels={labels}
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
  );
}

export function ProviderNetworkingSection({
  timeoutSec,
  isUnlimitedTimeout,
  headerRows,
  patchOptions,
  addHeaderEntry,
  updateHeaderEntry,
  removeHeaderEntry,
}: {
  timeoutSec: number | "";
  isUnlimitedTimeout: boolean;
  headerRows: ProviderHeaderRow[];
  patchOptions: (patch: Partial<AiProviderOptions>) => void;
  addHeaderEntry: () => void;
  updateHeaderEntry: (uid: string, key: string, value: string) => void;
  removeHeaderEntry: (uid: string) => void;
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
      <h4
        className="text-xs font-semibold uppercase tracking-wide"
        style={{ color: "var(--text-secondary)" }}
      >
        {t("advNetworkingTitle")}
      </h4>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label className="block text-xs font-medium">
              {t("advTimeoutLabel")}
            </label>
            <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer select-none" style={{ color: "var(--text-secondary)" }}>
              <input
                type="checkbox"
                checked={isUnlimitedTimeout}
                onChange={(e) =>
                  patchOptions({
                    timeoutMs: e.target.checked ? 0 : null,
                  })
                }
                className="accent-accent cursor-pointer"
              />
              <span>{t("timeoutUnlimited")}</span>
            </label>
          </div>
          {isUnlimitedTimeout ? (
            <div
              className="w-full rounded-lg border px-3 py-1.5 text-xs font-mono"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              ∞ {t("timeoutUnlimited")}
            </div>
          ) : (
            <input
              type="number"
              min={5}
              max={3600}
              value={timeoutSec}
              placeholder={t("timeoutAutoPlaceholder")}
              onChange={(e) => {
                const raw = e.target.value.trim();
                if (raw === "") {
                  patchOptions({ timeoutMs: null });
                  return;
                }
                const parsed = parseInt(raw, 10);
                if (!Number.isFinite(parsed)) return;
                patchOptions({
                  timeoutMs:
                    parsed <= 0 ? 0 : Math.min(3600, parsed) * 1000,
                });
              }}
              onBlur={() => {
                if (typeof timeoutSec === "number" && timeoutSec > 0 && timeoutSec < 5) {
                  patchOptions({ timeoutMs: 5_000 });
                }
              }}
              className="w-full rounded-lg border px-3 py-1.5 text-xs font-mono outline-none"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            />
          )}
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
  );
}
