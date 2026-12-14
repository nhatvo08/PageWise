"use client";

import React from "react";
import { AlertCircle, CheckCircle2, Loader2, Plug } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import {
  PROVIDER_PRESETS,
  type ProviderFormState,
  type ProviderRow,
  type ProviderTestResult,
} from "../types";

interface ProviderFormProps {
  form: ProviderFormState;
  saving: boolean;
  testingId: string | null;
  testResult: ProviderTestResult | null;
  onChange: (next: ProviderFormState) => void;
  onApplyPreset: (preset: (typeof PROVIDER_PRESETS)[number]) => void;
  onTest: () => void;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function ProviderForm({
  form,
  saving,
  testingId,
  testResult,
  onChange,
  onApplyPreset,
  onTest,
  onCancel,
  onSubmit,
}: ProviderFormProps) {
  const { t } = useApp();

  return (
    <form
      onSubmit={onSubmit}
      className="rounded-xl border p-4 sm:p-5 space-y-4"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-strong)",
      }}
    >
      <div>
        <p
          className="text-xs font-medium mb-2"
          style={{ color: "var(--text-secondary)" }}
        >
          Quick Presets:
        </p>
        <div className="flex flex-wrap gap-1.5">
          {PROVIDER_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => onApplyPreset(preset)}
              className="rounded-md border px-2.5 py-1 text-xs font-medium transition-colors hover:opacity-80 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium mb-1">
            {t("providerName")} *
          </label>
          <input
            required
            value={form.name}
            onChange={(e) => onChange({ ...form, name: e.target.value })}
            placeholder="VD: OpenRouter / Gemini / Ollama"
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
            onChange={(e) =>
              onChange({
                ...form,
                providerType: e.target.value as ProviderRow["providerType"],
              })
            }
            className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <option value="openai-compatible">
              OpenAI-Compatible (Custom Base URL / Ollama / OpenRouter)
            </option>
            <option value="google">Google Gemini (Native)</option>
            <option value="openai">OpenAI (Native)</option>
            <option value="anthropic">Anthropic Claude (Native)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">
            {t("baseUrl")}
          </label>
          <input
            value={form.baseUrl}
            onChange={(e) => onChange({ ...form, baseUrl: e.target.value })}
            placeholder="https://api.example.com/v1"
            className="w-full rounded-lg border px-3 py-2 text-sm outline-none font-mono"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          />
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">
            {t("apiKey")}{" "}
            {form.id && (
              <span style={{ color: "var(--text-muted)" }}>
                (để trống để giữ nguyên)
              </span>
            )}
          </label>
          <input
            type="password"
            value={form.apiKey}
            onChange={(e) => onChange({ ...form, apiKey: e.target.value })}
            placeholder="sk-... / AIza..."
            className="w-full rounded-lg border px-3 py-2 text-sm outline-none font-mono"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          />
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">
            {t("modelName")} *
          </label>
          <input
            required
            value={form.model}
            onChange={(e) => onChange({ ...form, model: e.target.value })}
            placeholder="gpt-4o-mini / gemini-2.5-flash / qwen2.5:7b"
            className="w-full rounded-lg border px-3 py-2 text-sm outline-none font-mono"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          />
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">
            {t("embeddingModel")}
          </label>
          <input
            value={form.embeddingModel}
            onChange={(e) =>
              onChange({ ...form, embeddingModel: e.target.value })
            }
            placeholder="text-embedding-3-small / text-embedding-004"
            className="w-full rounded-lg border px-3 py-2 text-sm outline-none font-mono"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          />
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">
            {t("temperature")} ({form.temperature})
          </label>
          <input
            type="range"
            min="0"
            max="1.5"
            step="0.1"
            value={form.temperature}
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
            min={256}
            max={65536}
            value={form.maxTokens}
            onChange={(e) =>
              onChange({
                ...form,
                maxTokens: parseInt(e.target.value, 10) || 2048,
              })
            }
            className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-5 pt-1">
        <label className="flex items-center gap-2 text-sm cursor-pointer">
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

        <label className="flex items-center gap-2 text-sm cursor-pointer">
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

        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={form.isDefaultEmbedding}
            disabled={!form.embeddingModel.trim()}
            onChange={(e) =>
              onChange({ ...form, isDefaultEmbedding: e.target.checked })
            }
            className="accent-[var(--accent)]"
          />
          <span style={{ opacity: form.embeddingModel.trim() ? 1 : 0.5 }}>
            {t("setDefaultEmbedding")}
          </span>
        </label>
      </div>

      {testResult?.id === "form" && (
        <div
          className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium"
          style={{
            backgroundColor: testResult.ok
              ? "var(--accent-soft)"
              : "var(--danger-soft)",
            color: testResult.ok ? "var(--accent)" : "var(--danger)",
          }}
        >
          {testResult.ok ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span className="break-all">{testResult.message}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
        {!form.id && (
          <button
            type="button"
            onClick={onTest}
            disabled={testingId === "form" || !form.model}
            className="flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {testingId === "form" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plug className="h-3.5 w-3.5" />
            )}
            <span>{t("testConnection")}</span>
          </button>
        )}
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border px-3.5 py-2 text-sm font-medium cursor-pointer"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {t("cancel")}
        </button>
        <button
          type="submit"
          disabled={saving}
          className="flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium cursor-pointer disabled:opacity-50"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          <span>{t("save")}</span>
        </button>
      </div>
    </form>
  );
}
