"use client";

import { useEffect, useState, useCallback } from "react";
import { Cpu, Plus } from "lucide-react";
import { TopNav } from "@/components/layout/TopNav";
import { useApp } from "@/components/providers/AppProvider";
import {
  AppearanceSection,
  EMPTY_PROVIDER_FORM,
  LearnerProfileSection,
  PROVIDER_PRESETS,
  ProviderForm,
  ProviderList,
  type ProviderFormState,
  type ProviderRow,
  type ProviderTestResult,
} from "@/features/settings";

export default function SettingsPage() {
  const { t } = useApp();
  const [providers, setProviders] = useState<ProviderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<ProviderFormState>(EMPTY_PROVIDER_FORM);
  const [saving, setSaving] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<ProviderTestResult | null>(null);

  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(30);
  const [goalSaved, setGoalSaved] = useState(false);
  const [learnerLevel, setLearnerLevel] = useState<
    "beginner" | "intermediate" | "advanced"
  >("intermediate");
  const [explanationStyle, setExplanationStyle] = useState<
    "concise" | "balanced" | "academic"
  >("balanced");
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
        if (d.settings?.learnerLevel) setLearnerLevel(d.settings.learnerLevel);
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
    void loadData();
  }, [loadData]);

  const applyPreset = (preset: (typeof PROVIDER_PRESETS)[number]) => {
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
      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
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
        setForm(EMPTY_PROVIDER_FORM);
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
          <h1 className="text-2xl font-bold tracking-tight">
            {t("settingsTitle")}
          </h1>
          <p className="mt-1 text-sm" style={{ color: "var(--text-secondary)" }}>
            {t("settingsSubtitle")}
          </p>
        </div>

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
                setForm(EMPTY_PROVIDER_FORM);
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
            <ProviderForm
              form={form}
              saving={saving}
              testingId={testingId}
              testResult={testResult}
              onChange={setForm}
              onApplyPreset={applyPreset}
              onTest={() => void handleTest()}
              onCancel={() => {
                setShowForm(false);
                setForm(EMPTY_PROVIDER_FORM);
              }}
              onSubmit={handleSaveProvider}
            />
          )}

          <ProviderList
            providers={providers}
            loading={loading}
            testingId={testingId}
            testResult={testResult}
            onTest={(id) => void handleTest(id)}
            onSetDefaultChat={(id) => void handleSetDefaultChat(id)}
            onSetDefaultFast={(id) => void handleSetDefaultFast(id)}
            onEdit={handleEdit}
            onDelete={(id) => void handleDelete(id)}
          />
        </section>

        <LearnerProfileSection
          learnerLevel={learnerLevel}
          explanationStyle={explanationStyle}
          preserveEnglishTerms={preserveEnglishTerms}
          customStudyInstructions={customStudyInstructions}
          profileSaved={profileSaved}
          onLevelChange={setLearnerLevel}
          onStyleChange={setExplanationStyle}
          onPreserveTermsChange={setPreserveEnglishTerms}
          onInstructionsChange={setCustomStudyInstructions}
          onSave={() => void handleSaveProfile()}
        />

        <AppearanceSection
          dailyGoalMinutes={dailyGoalMinutes}
          goalSaved={goalSaved}
          onDailyGoalChange={setDailyGoalMinutes}
          onSaveGoal={() => void handleSaveGoal()}
        />
      </main>
    </div>
  );
}
