"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, ExternalLink, Eye, EyeOff } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { OpenAiApiMode } from "@/lib/ai/provider-options";
import {
  findMatchingPreset,
  PROVIDER_PRESETS,
  type ProviderPresetItem,
} from "../catalog";
import type {
  DiscoveredModelOption,
  ProviderFormState,
  ProviderProtocol,
} from "../types";
import { ModelCombobox } from "./ModelCombobox";

interface ProviderBasicTabProps {
  form: ProviderFormState;
  discoveringModels: boolean;
  discoveredModels: DiscoveredModelOption[];
  discoverError: string | null;
  onChange: (next: ProviderFormState) => void;
  onApplyPreset: (preset: ProviderPresetItem) => void;
  onDiscoverModels: () => void;
}

export function ProviderBasicTab({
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
  const [showNativeBaseUrl, setShowNativeBaseUrl] = useState(
    Boolean(form.baseUrl)
  );

  const isNative = form.providerType !== "openai-compatible";
  const isOpenAiProtocol =
    form.providerType === "openai" || form.providerType === "openai-compatible";
  const isAnthropic = form.providerType === "anthropic";
  const canEmbed = !isAnthropic && Boolean(form.embeddingModel.trim());
  const activePreset = findMatchingPreset(form.providerType, form.baseUrl);

  const chatDiscovered = discoveredModels.filter((m) => m.kind === "chat");
  const embedDiscovered = discoveredModels.filter((m) => m.kind === "embedding");

  return (
    <div className="space-y-5">
      {/* Provider Presets */}
      <div className="space-y-2">
        <div className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
          {t("quickPresetsTitle")}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {PROVIDER_PRESETS.map((preset) => {
            const isSelected = activePreset?.id === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  onApplyPreset(preset);
                  setShowNativeBaseUrl(Boolean(preset.baseUrl));
                }}
                className="text-left rounded-lg border p-2.5 transition-colors cursor-pointer hover:opacity-90"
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
                  {locale === "vi" ? preset.shortDescVi : preset.shortDescEn}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Name & Protocol */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label className="block text-xs font-medium mb-1">
            {t("providerName")} *
          </label>
          <input
            required
            value={form.name}
            onChange={(e) => onChange({ ...form, name: e.target.value })}
            placeholder={
              locale === "vi"
                ? "VD: Gemini Flash / OpenRouter / Ollama"
                : "e.g., Gemini Flash / OpenRouter / Ollama"
            }
            className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          />
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">
            {t("providerType")}
          </label>
          <select
            value={form.providerType}
            onChange={(e) => {
              const nextType = e.target.value as ProviderProtocol;
              onChange({
                ...form,
                providerType: nextType,
                options:
                  nextType === form.providerType
                    ? form.options
                    : { ...form.options, openaiApiMode: "auto" },
                temperature:
                  nextType === "anthropic"
                    ? Math.min(1, form.temperature)
                    : form.temperature,
                embeddingModel:
                  nextType === "anthropic" ? "" : form.embeddingModel,
                isDefaultEmbedding:
                  nextType === "anthropic" ? false : form.isDefaultEmbedding,
              });
            }}
            className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <option value="google">Google Gemini (Native)</option>
            <option value="openai">OpenAI (Native)</option>
            <option value="anthropic">Anthropic Claude (Native)</option>
            <option value="openai-compatible">
              OpenAI-Compatible (OpenRouter / Ollama / Custom)
            </option>
          </select>
        </div>
      </div>

      {isOpenAiProtocol && (
        <div className="space-y-1">
          <label className="block text-xs font-medium">
            {t("openAiProtocolLabel")}
          </label>
          <select
            value={
              form.providerType === "openai-compatible"
                ? form.options.openaiApiMode === "responses"
                  ? "responses"
                  : "chat"
                : form.options.openaiApiMode
            }
            onChange={(e) =>
              onChange({
                ...form,
                options: {
                  ...form.options,
                  openaiApiMode: e.target.value as OpenAiApiMode,
                },
              })
            }
            className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {form.providerType === "openai" && (
              <option value="auto">{t("openAiProtocolAuto")}</option>
            )}
            <option value="chat">{t("openAiProtocolChat")}</option>
            <option value="responses">{t("openAiProtocolResponses")}</option>
          </select>
          <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            {form.providerType === "openai"
              ? t("openAiProtocolNativeHint")
              : t("openAiProtocolCustomHint")}
          </p>
        </div>
      )}

      {/* API Key */}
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
            placeholder={
              (locale === "en"
                ? activePreset?.keyPlaceholderEn ?? activePreset?.keyPlaceholder
                : activePreset?.keyPlaceholder) || "sk-... / AIza..."
            }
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

      {/* Base URL (always visible for OpenAI-Compatible; collapsible for native providers) */}
      {isNative && !showNativeBaseUrl && !form.baseUrl ? (
        <button
          type="button"
          onClick={() => setShowNativeBaseUrl(true)}
          className="inline-flex items-center gap-1 text-xs font-medium cursor-pointer hover:opacity-80"
          style={{ color: "var(--text-secondary)" }}
        >
          <ChevronRight className="h-3.5 w-3.5" />
          <span>{t("showCustomBaseUrl")}</span>
        </button>
      ) : (
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-medium">{t("baseUrl")}</label>
            {isNative && !form.baseUrl && (
              <button
                type="button"
                onClick={() => setShowNativeBaseUrl(false)}
                className="inline-flex items-center gap-0.5 text-[11px] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <ChevronDown className="h-3 w-3" />
              </button>
            )}
          </div>
          <input
            value={form.baseUrl}
            onChange={(e) => onChange({ ...form, baseUrl: e.target.value })}
            placeholder={
              activePreset?.baseUrl || "https://api.example.com/v1"
            }
            className="w-full rounded-lg border px-3 py-2 text-sm outline-none font-mono"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          />
        </div>
      )}

      {/* Model Selectors */}
      <div className="space-y-4">
        <ModelCombobox
          label={t("modelName")}
          required
          value={form.model}
          placeholder={t("modelSearchPlaceholder")}
          curatedModels={activePreset?.recommendedModels ?? []}
          discoveredModels={chatDiscovered}
          discovering={discoveringModels}
          discoverError={discoverError}
          onDiscover={onDiscoverModels}
          onChange={(val, meta) =>
            onChange({
              ...form,
              model: val,
              options:
                meta?.contextWindow && !form.options.contextWindow
                  ? { ...form.options, contextWindow: meta.contextWindow }
                  : form.options,
            })
          }
        />

        <ModelCombobox
          label={t("embeddingModel")}
          disabled={isAnthropic}
          value={form.embeddingModel}
          placeholder={
            isAnthropic
              ? t("anthropicNoEmbedHint")
              : "text-embedding-3-small / gemini-embedding-001"
          }
          curatedModels={activePreset?.recommendedEmbeddingModels ?? []}
          discoveredModels={embedDiscovered}
          onChange={(val) =>
            onChange({
              ...form,
              embeddingModel: val,
              isDefaultEmbedding: val.trim() ? form.isDefaultEmbedding : false,
            })
          }
        />
      </div>

      {/* Role Checkboxes */}
      <div
        className="rounded-lg border p-3.5 space-y-2.5"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div
          className="text-xs font-semibold"
          style={{ color: "var(--text-secondary)" }}
        >
          {t("assignRolesTitle")}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={form.isDefaultChat}
              onChange={(e) =>
                onChange({ ...form, isDefaultChat: e.target.checked })
              }
              className="accent-[var(--accent)]"
            />
            <span>{t("setDefaultChat")}</span>
          </label>

          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={form.isDefaultFast}
              onChange={(e) =>
                onChange({ ...form, isDefaultFast: e.target.checked })
              }
              className="accent-[var(--accent)]"
            />
            <span>{t("setDefaultFast")}</span>
          </label>

          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={form.isDefaultVision}
              onChange={(e) =>
                onChange({ ...form, isDefaultVision: e.target.checked })
              }
              className="accent-[var(--accent)]"
            />
            <span>{t("setDefaultVision")}</span>
          </label>

          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={canEmbed && form.isDefaultEmbedding}
              disabled={!canEmbed}
              onChange={(e) =>
                onChange({ ...form, isDefaultEmbedding: e.target.checked })
              }
              className="accent-[var(--accent)]"
            />
            <span style={{ opacity: canEmbed ? 1 : 0.5 }}>
              {t("setDefaultEmbedding")}
            </span>
          </label>
        </div>
      </div>
    </div>
  );
}
