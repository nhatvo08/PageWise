"use client";

import { applyLocalAiPreset, isLocalAi } from "../local-ai-presets";
import { useState } from "react";
import { ExternalLink, Eye, EyeOff } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { slugifyProviderKey } from "@/lib/ai/provider-key";
import {
  findMatchingPreset,
  PROVIDER_PRESETS,
  type ProviderPresetItem,
} from "../catalog";
import {
  API_PROTOCOLS,
  applyApiProtocolToForm,
  getFormApiProtocol,
  validateProviderForm,
  type ApiProtocol,
  type ProviderConnectionMode,
} from "../provider-form";
import type {
  DiscoveredModelOption,
  ProviderFormState,
} from "../types";
import { ProviderModelsEditor } from "./ProviderModelsEditor";
import { ProviderRoleAssignments } from "./ProviderRoleAssignments";

interface ProviderBasicTabProps {
  mode: ProviderConnectionMode;
  form: ProviderFormState;
  discoveringModels: boolean;
  discoveredModels: DiscoveredModelOption[];
  discoverError: string | null;
  onChange: (next: ProviderFormState) => void;
  onApplyPreset: (preset: ProviderPresetItem) => void;
  onDiscoverModels: () => void;
}

export function ProviderBasicTab({
  mode,
  form,
  discoveringModels,
  discoveredModels,
  discoverError,
  onChange,
  onApplyPreset,
  onDiscoverModels,
}: ProviderBasicTabProps) {
  const { t, locale } = useApp();
  const [showKey, setShowKey] = useState(false);
  const activePreset = findMatchingPreset(form.providerType, form.baseUrl);
  const validation = validateProviderForm(form);
  const apiProtocol = getFormApiProtocol(form);
  const presetBaseUrl =
    activePreset && activePreset.id !== "custom" ? activePreset.baseUrl : "";
  const presetKeyPlaceholder =
    activePreset && activePreset.id !== "custom"
      ? locale === "en"
        ? activePreset.keyPlaceholderEn ?? activePreset.keyPlaceholder
        : activePreset.keyPlaceholder
      : "";

  return (
    <div className="space-y-5">
      {isLocalAi(form) && <div className="space-y-2 rounded-lg border border-border-subtle p-3">
        <button type="button" className="text-sm font-semibold text-accent"
          onClick={() => onChange(applyLocalAiPreset(form))}>{t("localAiApply")}</button>
        <p className="text-xs text-text-muted">{t("localAiHint")}</p>
        {form.options.jsonRepair === "strict" && <p role="status" className="text-xs">
          {form.options.contextWindow} tokens · {form.options.timeoutMs === 0 ? "∞" : `${Number(form.options.timeoutMs) / 1000}s`} · JSON ✓
        </p>}
      </div>}
      {mode === "third-party" && (
        <div className="space-y-2">
          <div
            className="text-xs font-semibold"
            style={{ color: "var(--text-secondary)" }}
          >
            {t("quickPresetsTitle")}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {PROVIDER_PRESETS.map((preset) => {
              const isSelected = activePreset?.id === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onApplyPreset(preset)}
                  className="text-left rounded-xl border p-3 transition-colors cursor-pointer hover:opacity-90"
                  style={{
                    backgroundColor: isSelected
                      ? "var(--accent-soft)"
                      : "var(--bg-primary)",
                    borderColor: isSelected
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="text-xs font-semibold truncate"
                      style={{
                        color: isSelected
                          ? "var(--accent)"
                          : "var(--text-primary)",
                      }}
                    >
                      {preset.label}
                    </span>
                    <span
                      className="rounded px-1.5 py-0.5 text-[9px] uppercase font-medium shrink-0"
                      style={{
                        backgroundColor: "var(--bg-secondary)",
                        color: "var(--text-muted)",
                      }}
                    >
                      {preset.badge}
                    </span>
                  </div>
                  <p
                    className="mt-1 text-[11px] line-clamp-2 leading-snug"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {locale === "vi"
                      ? preset.shortDescVi
                      : preset.shortDescEn}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div
        className={`grid grid-cols-1 ${
          mode === "custom" ? "sm:grid-cols-2" : ""
        } gap-3.5`}
      >
        {mode === "custom" && (
          <div>
            <label className="block text-xs font-medium mb-1">
              {t("providerIdLabel")}
            </label>
            <input
              value={form.providerKey}
              onChange={(e) =>
                onChange({
                  ...form,
                  providerKey: e.target.value.toLowerCase(),
                })
              }
              placeholder="acme-gateway"
              className="w-full rounded-lg border px-3 py-2 text-sm outline-none font-mono"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: validation.providerKeyValid
                  ? "var(--border-subtle)"
                  : "var(--danger)",
              }}
            />
            <p
              className="mt-1 text-[11px] leading-snug"
              style={{
                color: validation.providerKeyValid
                  ? "var(--text-muted)"
                  : "var(--danger)",
              }}
            >
              {validation.providerKeyValid
                ? t("providerIdHint")
                : t("providerIdInvalid")}
            </p>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium mb-1">
            {t("providerName")} *
          </label>
          <input
            required
            value={form.name}
            onChange={(e) => onChange({ ...form, name: e.target.value })}
            onBlur={() => {
              if (
                mode === "custom" &&
                !form.providerKey.trim() &&
                form.name.trim()
              ) {
                onChange({
                  ...form,
                  providerKey: slugifyProviderKey(form.name),
                });
              }
            }}
            placeholder={t("providerNamePlaceholder")}
            className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label className="block text-xs font-medium mb-1">
            {t("apiProtocolLabel")}
          </label>
          <select
            value={apiProtocol}
            onChange={(e) =>
              onChange(
                applyApiProtocolToForm(form, e.target.value as ApiProtocol)
              )
            }
            className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {API_PROTOCOLS.map((protocol) => (
              <option key={protocol.id} value={protocol.id}>
                {t(protocol.labelKey)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">
            {t("baseUrl")}
          </label>
          <input
            value={form.baseUrl}
            onChange={(e) => onChange({ ...form, baseUrl: e.target.value })}
            placeholder={presetBaseUrl || "https://gateway.example/v1"}
            className="w-full rounded-lg border px-3 py-2 text-sm outline-none font-mono"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label className="block text-xs font-medium">
            {t("apiKey")}{" "}
            {form.id && form.hasExistingApiKey && !form.clearApiKey && (
              <span style={{ color: "var(--text-muted)" }}>
                ({t("keepExistingKeyHint")})
              </span>
            )}
          </label>
          {activePreset?.keyHelpUrl && (
            <a
              href={activePreset.keyHelpUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline"
              style={{ color: "var(--accent)" }}
            >
              <span>{t("getApiKeyLink")}</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>

        <div className="relative">
          <input
            type={showKey ? "text" : "password"}
            value={form.apiKey}
            disabled={form.clearApiKey}
            onChange={(e) =>
              onChange({ ...form, apiKey: e.target.value, clearApiKey: false })
            }
            placeholder={presetKeyPlaceholder || t("apiKeyPlaceholder")}
            className="w-full rounded-lg border pl-3 pr-9 py-2 text-sm outline-none font-mono disabled:opacity-50"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          />
          <button
            type="button"
            onClick={() => setShowKey((s) => !s)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded cursor-pointer"
            style={{ color: "var(--text-muted)" }}
            aria-label={showKey ? "Hide API key" : "Show API key"}
          >
            {showKey ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>

        {form.id && form.hasExistingApiKey && (
          <label
            className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <input
              type="checkbox"
              checked={form.clearApiKey}
              onChange={(e) =>
                onChange({
                  ...form,
                  clearApiKey: e.target.checked,
                  apiKey: e.target.checked ? "" : form.apiKey,
                })
              }
              className="accent-[var(--danger)]"
            />
            <span>{t("clearStoredKeyLabel")}</span>
          </label>
        )}
      </div>

      <ProviderModelsEditor
        form={form}
        discoveredModels={discoveredModels}
        discoveringModels={discoveringModels}
        discoverError={discoverError}
        onChange={onChange}
        onDiscoverModels={onDiscoverModels}
      />

      <ProviderRoleAssignments form={form} onChange={onChange} />
    </div>
  );
}
