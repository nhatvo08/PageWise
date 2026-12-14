"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Cpu,
  Sparkles,
  Pencil,
  Plug,
  Star,
  Sliders,
  Zap,
  GraduationCap,
} from "lucide-react";
import { TopNav } from "@/components/layout/TopNav";
import { useApp, type ThemeMode } from "@/components/providers/AppProvider";

interface ProviderRow {
  id: string;
  name: string;
  providerType: "openai-compatible" | "openai" | "google" | "anthropic";
  baseUrl: string;
  apiKeyMasked: string;
  hasApiKey: boolean;
  model: string;
  embeddingModel: string;
  temperature: number;
  maxTokens: number;
  isDefaultChat: boolean;
  isDefaultFast: boolean;
  isDefaultEmbedding: boolean;
}

const PRESETS = [
  {
    label: "Custom OpenAI-Compatible",
    providerType: "openai-compatible" as const,
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
    embeddingModel: "",
  },
  {
    label: "Google Gemini",
    providerType: "google" as const,
    baseUrl: "",
    model: "gemini-2.5-flash",
    embeddingModel: "text-embedding-004",
  },
  {
    label: "OpenAI",
    providerType: "openai" as const,
    baseUrl: "",
    model: "gpt-4o-mini",
    embeddingModel: "text-embedding-3-small",
  },
  {
    label: "Anthropic Claude",
    providerType: "anthropic" as const,
    baseUrl: "",
    model: "claude-sonnet-4-20250514",
    embeddingModel: "",
  },
  {
    label: "OpenRouter",
    providerType: "openai-compatible" as const,
    baseUrl: "https://openrouter.ai/api/v1",
    model: "google/gemini-2.5-flash",
    embeddingModel: "",
  },
  {
    label: "Ollama (Local)",
    providerType: "openai-compatible" as const,
    baseUrl: "http://localhost:11434/v1",
    model: "qwen2.5:7b",
    embeddingModel: "nomic-embed-text",
  },
];

const EMPTY_FORM = {
  id: "" as string,
  name: "",
  providerType: "openai-compatible" as ProviderRow["providerType"],
  baseUrl: "",
  apiKey: "",
  model: "",
  embeddingModel: "",
  temperature: 0.4,
  maxTokens: 2048,
  isDefaultChat: true,
  isDefaultFast: false,
  isDefaultEmbedding: false,
};

export default function SettingsPage() {
  const { theme, setTheme, locale, setLocale, t } = useApp();
  const [providers, setProviders] = useState<ProviderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    id: string;
    ok: boolean;
    message: string;
  } | null>(null);
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(30);
  const [goalSaved, setGoalSaved] = useState(false);
  const [learnerLevel, setLearnerLevel] = useState<"beginner" | "intermediate" | "advanced">("intermediate");
  const [explanationStyle, setExplanationStyle] = useState<"concise" | "balanced" | "academic">("balanced");
  const [preserveEnglishTerms, setPreserveEnglishTerms] = useState(true);
  const [customStudyInstructions, setCustomStudyInstructions] = useState("");
  const [profileSaved, setProfileSaved] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [provRes, appRes] = await Promise.all([
        fetch("/api/settings/providers"),
        fetch("/api/settings/app"),
      ]);
      if (provRes.ok) {
        const d = await provRes.json();
        setProviders(d.providers || []);
      }
      if (appRes.ok) {
        const d = await appRes.json();
        if (d.settings?.dailyGoalMinutes) {
          setDailyGoalMinutes(Number(d.settings.dailyGoalMinutes) || 30);
        }
        if (d.settings?.learnerLevel) {
          setLearnerLevel(d.settings.learnerLevel);
        }
        if (d.settings?.explanationStyle) {
          setExplanationStyle(d.settings.explanationStyle);
        }
        if (d.settings?.preserveEnglishTerms !== undefined) {
          setPreserveEnglishTerms(d.settings.preserveEnglishTerms === "true");
        }
        if (d.settings?.customStudyInstructions !== undefined) {
          setCustomStudyInstructions(d.settings.customStudyInstructions);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const applyPreset = (preset: (typeof PRESETS)[number]) => {
    setForm((prev) => ({
      ...prev,
      name: prev.name || preset.label,
      providerType: preset.providerType,
      baseUrl: preset.baseUrl,
      model: preset.model,
      embeddingModel: preset.embeddingModel,
    }));
  };

  const handleSaveProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.model.trim()) return;
    setSaving(true);
    try {
      const isEdit = Boolean(form.id);
      const url = isEdit
        ? `/api/settings/providers/${form.id}`
        : "/api/settings/providers";
      const method = isEdit ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          providerType: form.providerType,
          baseUrl: form.baseUrl,
          apiKey: form.apiKey,
          model: form.model,
          embeddingModel: form.embeddingModel,
          temperature: Number(form.temperature),
          maxTokens: Number(form.maxTokens),
          isDefaultChat: form.isDefaultChat,
          isDefaultFast: form.isDefaultFast,
          isDefaultEmbedding: form.isDefaultEmbedding,
        }),
      });
      if (res.ok) {
        setShowForm(false);
        setForm(EMPTY_FORM);
        await loadData();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (p: ProviderRow) => {
    setForm({
      id: p.id,
      name: p.name,
      providerType: p.providerType,
      baseUrl: p.baseUrl,
      apiKey: "",
      model: p.model,
      embeddingModel: p.embeddingModel,
      temperature: p.temperature,
      maxTokens: p.maxTokens,
      isDefaultChat: p.isDefaultChat,
      isDefaultFast: p.isDefaultFast,
      isDefaultEmbedding: p.isDefaultEmbedding,
    });
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/settings/providers/${id}`, { method: "DELETE" });
    await loadData();
  };

  const handleSetDefaultChat = async (id: string) => {
    await fetch(`/api/settings/providers/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isDefaultChat: true }),
    });
    await loadData();
  };

  const handleSetDefaultFast = async (id: string) => {
    await fetch(`/api/settings/providers/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isDefaultFast: true }),
    });
    await loadData();
  };

  const handleSaveProfile = async () => {
    await fetch("/api/settings/app", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        learnerLevel,
        explanationStyle,
        preserveEnglishTerms: String(preserveEnglishTerms),
        customStudyInstructions,
      }),
    });
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2200);
  };

  const handleTest = async (providerId?: string) => {
    const key = providerId || "form";
    setTestingId(key);
    setTestResult(null);
    try {
      const payload = providerId
        ? { providerId }
        : {
            name: form.name,
            providerType: form.providerType,
            baseUrl: form.baseUrl,
            apiKey: form.apiKey,
            model: form.model,
          };
      const res = await fetch("/api/settings/providers/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setTestResult({
          id: key,
          ok: true,
          message: `${t("connectionOk")} (${data.latencyMs}ms)`,
        });
      } else {
        setTestResult({
          id: key,
          ok: false,
          message: data.error || t("connectionFailed"),
        });
      }
    } catch (err) {
      setTestResult({
        id: key,
        ok: false,
        message: err instanceof Error ? err.message : t("connectionFailed"),
      });
    } finally {
      setTestingId(null);
    }
  };

  const handleSaveGoal = async () => {
    await fetch("/api/settings/app", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dailyGoalMinutes }),
    });
    setGoalSaved(true);
    setTimeout(() => setGoalSaved(false), 2000);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <TopNav />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 space-y-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t("settingsTitle")}</h1>
          <p className="mt-1 text-sm" style={{ color: "var(--text-secondary)" }}>
            {t("settingsSubtitle")}
          </p>
        </div>

        {/* AI Providers Section */}
        <section
          className="rounded-xl border p-5 sm:p-6 space-y-5"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Cpu className="h-5 w-5" style={{ color: "var(--accent)" }} />
              <h2 className="text-base font-semibold">Custom AI Providers</h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setForm(EMPTY_FORM);
                setShowForm((s) => !s);
              }}
              className="flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-opacity hover:opacity-90 cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              <Plus className="h-4 w-4" />
              <span>{t("addProvider")}</span>
            </button>
          </div>

          {showForm && (
            <form
              onSubmit={handleSaveProvider}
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
                  {PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => applyPreset(preset)}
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
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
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
                      setForm({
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
                    onChange={(e) => setForm({ ...form, baseUrl: e.target.value })}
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
                    onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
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
                    onChange={(e) => setForm({ ...form, model: e.target.value })}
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
                      setForm({ ...form, embeddingModel: e.target.value })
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
                      setForm({ ...form, temperature: parseFloat(e.target.value) })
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
                      setForm({ ...form, maxTokens: parseInt(e.target.value, 10) || 2048 })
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
                      setForm({ ...form, isDefaultChat: e.target.checked })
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
                      setForm({ ...form, isDefaultFast: e.target.checked })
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
                      setForm({ ...form, isDefaultEmbedding: e.target.checked })
                    }
                    className="accent-[var(--accent)]"
                  />
                  <span
                    style={{
                      opacity: form.embeddingModel.trim() ? 1 : 0.5,
                    }}
                  >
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
                    onClick={() => handleTest()}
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
                  onClick={() => {
                    setShowForm(false);
                    setForm(EMPTY_FORM);
                  }}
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
          )}

          {loading ? (
            <div className="py-8 flex justify-center">
              <Loader2
                className="h-5 w-5 animate-spin"
                style={{ color: "var(--text-muted)" }}
              />
            </div>
          ) : providers.length === 0 ? (
            <div
              className="rounded-xl border border-dashed p-8 text-center space-y-2"
              style={{ borderColor: "var(--border-strong)" }}
            >
              <Sparkles
                className="mx-auto h-7 w-7"
                style={{ color: "var(--text-muted)" }}
              />
              <p className="text-sm font-medium">{t("noProviderWarning")}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {providers.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: p.isDefaultChat
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  }}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm">{p.name}</span>
                      <span
                        className="rounded-md px-2 py-0.5 text-[11px] font-mono"
                        style={{
                          backgroundColor: "var(--bg-secondary)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        {p.providerType}
                      </span>
                      {p.isDefaultChat && (
                        <span
                          className="rounded-md px-2 py-0.5 text-[11px] font-medium"
                          style={{
                            backgroundColor: "var(--accent-soft)",
                            color: "var(--accent)",
                          }}
                        >
                          Default Chat
                        </span>
                      )}
                      {p.isDefaultFast && (
                        <span
                          className="rounded-md px-2 py-0.5 text-[11px] font-medium inline-flex items-center gap-1"
                          style={{
                            backgroundColor: "rgba(234,179,8,0.16)",
                            color: "#b45309",
                          }}
                        >
                          <Zap className="h-3 w-3" />
                          Fast AI
                        </span>
                      )}
                      {p.isDefaultEmbedding && (
                        <span
                          className="rounded-md px-2 py-0.5 text-[11px] font-medium"
                          style={{
                            backgroundColor: "var(--accent-soft)",
                            color: "var(--accent)",
                          }}
                        >
                          Vector RAG
                        </span>
                      )}
                    </div>
                    <div
                      className="text-xs font-mono truncate"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Model: {p.model}
                      {p.embeddingModel ? ` · Embed: ${p.embeddingModel}` : ""}
                      {p.baseUrl ? ` · ${p.baseUrl}` : ""}
                      {p.apiKeyMasked ? ` · Key: ${p.apiKeyMasked}` : ""}
                    </div>
                    {testResult?.id === p.id && (
                      <div
                        className="text-xs font-medium flex items-center gap-1.5 pt-1"
                        style={{
                          color: testResult.ok ? "var(--accent)" : "var(--danger)",
                        }}
                      >
                        {testResult.ok ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <AlertCircle className="h-3.5 w-3.5" />
                        )}
                        <span>{testResult.message}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleTest(p.id)}
                      disabled={testingId === p.id}
                      className="flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:opacity-80"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      {testingId === p.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plug className="h-3.5 w-3.5" />
                      )}
                      <span>Test</span>
                    </button>
                    {!p.isDefaultChat && (
                      <button
                        type="button"
                        onClick={() => handleSetDefaultChat(p.id)}
                        className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
                        style={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-subtle)",
                        }}
                        title={t("setDefaultChat")}
                      >
                        <Star className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {!p.isDefaultFast && (
                      <button
                        type="button"
                        onClick={() => handleSetDefaultFast(p.id)}
                        className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
                        style={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-subtle)",
                        }}
                        title={t("setDefaultFast")}
                      >
                        <Zap className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleEdit(p)}
                      className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p.id)}
                      className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--danger)",
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* AI Learner Profile Section */}
        <section
          className="rounded-xl border p-5 sm:p-6 space-y-5"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2.5">
                <GraduationCap className="h-5 w-5" style={{ color: "var(--accent)" }} />
                <h2 className="text-base font-semibold">{t("learnerProfileTitle")}</h2>
              </div>
              <p className="mt-1 text-xs" style={{ color: "var(--text-secondary)" }}>
                {t("learnerProfileSubtitle")}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSaveProfile}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer hover:opacity-90"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {profileSaved && <CheckCircle2 className="h-3.5 w-3.5" />}
              <span>{profileSaved ? t("saved") : t("save")}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-medium mb-2">
                {t("learnerLevelLabel")}
              </label>
              <div className="flex gap-2">
                {(
                  [
                    { key: "beginner", label: t("levelBeginner") },
                    { key: "intermediate", label: t("levelIntermediate") },
                    { key: "advanced", label: t("levelAdvanced") },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setLearnerLevel(item.key)}
                    className="flex-1 rounded-lg border px-2.5 py-2 text-xs font-medium cursor-pointer transition-colors"
                    style={{
                      backgroundColor:
                        learnerLevel === item.key ? "var(--accent-soft)" : "var(--bg-primary)",
                      borderColor:
                        learnerLevel === item.key ? "var(--accent)" : "var(--border-subtle)",
                      color:
                        learnerLevel === item.key ? "var(--accent)" : "var(--text-secondary)",
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-2">
                {t("explanationStyleLabel")}
              </label>
              <div className="flex gap-2">
                {(
                  [
                    { key: "concise", label: t("styleConcise") },
                    { key: "balanced", label: t("styleBalanced") },
                    { key: "academic", label: t("styleAcademic") },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setExplanationStyle(item.key)}
                    className="flex-1 rounded-lg border px-2 py-2 text-xs font-medium cursor-pointer transition-colors"
                    style={{
                      backgroundColor:
                        explanationStyle === item.key ? "var(--accent-soft)" : "var(--bg-primary)",
                      borderColor:
                        explanationStyle === item.key ? "var(--accent)" : "var(--border-subtle)",
                      color:
                        explanationStyle === item.key ? "var(--accent)" : "var(--text-secondary)",
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={preserveEnglishTerms}
              onChange={(e) => setPreserveEnglishTerms(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            <span style={{ color: "var(--text-primary)" }}>
              {t("preserveEnglishTermsLabel")}
            </span>
          </label>

          <div>
            <label className="block text-xs font-medium mb-1.5">
              {t("customInstructionsLabel")}
            </label>
            <textarea
              rows={2}
              value={customStudyInstructions}
              onChange={(e) => setCustomStudyInstructions(e.target.value)}
              placeholder={t("customInstructionsPlaceholder")}
              className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </div>
        </section>

        {/* Appearance, Language & Daily Goal */}
        <section
          className="rounded-xl border p-5 sm:p-6 space-y-5"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2.5">
            <Sliders className="h-5 w-5" style={{ color: "var(--accent)" }} />
            <h2 className="text-base font-semibold">{t("appearanceSection")}</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div>
              <label className="block text-xs font-medium mb-2">Theme</label>
              <div className="flex gap-2">
                {(["light", "sepia", "dark"] as ThemeMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setTheme(mode)}
                    className="flex-1 rounded-lg border px-2.5 py-2 text-xs font-medium capitalize cursor-pointer transition-colors"
                    style={{
                      backgroundColor:
                        theme === mode ? "var(--accent-soft)" : "var(--bg-primary)",
                      borderColor:
                        theme === mode ? "var(--accent)" : "var(--border-subtle)",
                      color:
                        theme === mode ? "var(--accent)" : "var(--text-secondary)",
                    }}
                  >
                    {mode === "light"
                      ? t("themeLight")
                      : mode === "sepia"
                        ? t("themeSepia")
                        : t("themeDark")}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-2">
                {t("languageLabel")}
              </label>
              <div className="flex gap-2">
                {(["vi", "en"] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setLocale(lang)}
                    className="flex-1 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer transition-colors"
                    style={{
                      backgroundColor:
                        locale === lang ? "var(--accent-soft)" : "var(--bg-primary)",
                      borderColor:
                        locale === lang ? "var(--accent)" : "var(--border-subtle)",
                      color:
                        locale === lang ? "var(--accent)" : "var(--text-secondary)",
                    }}
                  >
                    {lang === "vi" ? "Tiếng Việt" : "English"}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-2">
                {t("dailyGoalLabel")}
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={5}
                  max={600}
                  value={dailyGoalMinutes}
                  onChange={(e) =>
                    setDailyGoalMinutes(parseInt(e.target.value, 10) || 30)
                  }
                  className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
                <button
                  type="button"
                  onClick={handleSaveGoal}
                  className="rounded-lg px-3 py-2 text-xs font-medium shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-foreground)",
                  }}
                >
                  {goalSaved ? t("saved") : t("save")}
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
