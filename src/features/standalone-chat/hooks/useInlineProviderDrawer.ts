"use client";

import { useCallback, useState } from "react";
import {
  AI_PARAM_LIMITS,
  DEFAULT_PROVIDER_OPTIONS,
} from "@/lib/ai/provider-options";
import {
  createEmptyProviderForm,
  discoverModelsApi,
  emitAiSettingsUpdated,
  PROVIDER_PRESETS,
  saveProviderApi,
  testProviderApi,
  type DiscoveredModelOption,
  type ProviderFormState,
  type ProviderPresetItem,
  type ProviderRow,
  type ProviderTestResult,
} from "@/features/settings";

export function useInlineProviderDrawer(args: {
  locale: "vi" | "en";
  providersCount: number;
  onSaved: () => Promise<void> | void;
}) {
  const { locale, providersCount, onSaved } = args;
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<ProviderFormState>(createEmptyProviderForm);
  const [saving, setSaving] = useState(false);
  const [testingKey, setTestingKey] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<ProviderTestResult | null>(null);
  const [discoveringModels, setDiscoveringModels] = useState(false);
  const [discoveredModels, setDiscoveredModels] = useState<
    DiscoveredModelOption[]
  >([]);
  const [discoverError, setDiscoverError] = useState<string | null>(null);

  const openCreate = useCallback(() => {
    setTestResult(null);
    setDiscoveredModels([]);
    setDiscoverError(null);
    const next = createEmptyProviderForm();
    if (providersCount === 0) next.isDefaultChat = true;
    setForm(next);
    setOpen(true);
  }, [providersCount]);

  const openEdit = useCallback((p: ProviderRow) => {
    setTestResult(null);
    setDiscoveredModels([]);
    setDiscoverError(null);
    setForm({
      id: p.id,
      name: p.name,
      providerType: p.providerType,
      baseUrl: p.baseUrl,
      apiKey: "",
      clearApiKey: false,
      hasExistingApiKey: p.hasApiKey,
      model: p.model,
      embeddingModel: p.embeddingModel,
      temperature: p.temperature,
      maxTokens: p.maxTokens,
      isDefaultChat: p.isDefaultChat,
      isDefaultFast: p.isDefaultFast,
      isDefaultEmbedding: p.isDefaultEmbedding,
      isDefaultVision: p.isDefaultVision,
      options: {
        ...DEFAULT_PROVIDER_OPTIONS,
        ...p.options,
        customHeaders: { ...(p.options?.customHeaders ?? {}) },
      },
    });
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    setForm(createEmptyProviderForm());
    setDiscoveredModels([]);
    setDiscoverError(null);
  }, []);

  const applyPreset = useCallback((preset: ProviderPresetItem) => {
    setDiscoveredModels([]);
    setDiscoverError(null);
    setForm((prev) => {
      const isPresetName = PROVIDER_PRESETS.some((p) => p.label === prev.name);
      return {
        ...prev,
        name: !prev.name || isPresetName ? preset.label : prev.name,
        providerType: preset.providerType,
        baseUrl: preset.baseUrl,
        model: preset.model,
        embeddingModel: preset.embeddingModel,
        temperature:
          preset.providerType === "anthropic"
            ? Math.min(1, prev.temperature)
            : prev.temperature,
        isDefaultEmbedding: preset.embeddingModel
          ? prev.isDefaultEmbedding
          : false,
      };
    });
  }, []);

  const handleDiscover = useCallback(async () => {
    setDiscoveringModels(true);
    setDiscoverError(null);
    try {
      const res = await discoverModelsApi({
        providerId: form.id || undefined,
        providerType: form.providerType,
        baseUrl: form.baseUrl,
        apiKey: form.apiKey,
        clearApiKey: form.clearApiKey,
        options: form.options,
      });
      if (res.ok) {
        setDiscoveredModels(res.models);
      } else {
        setDiscoverError(res.error || "Failed to discover models");
      }
    } catch (err) {
      setDiscoverError(
        err instanceof Error ? err.message : "Failed to discover models"
      );
    } finally {
      setDiscoveringModels(false);
    }
  }, [form]);

  const handleTest = useCallback(
    async (testEmbedding?: boolean) => {
      const kind = testEmbedding ? "embedding" : "chat";
      setTestingKey(`form:${kind}`);
      setTestResult(null);
      try {
        const res = await testProviderApi({
          providerId: form.id || undefined,
          name: form.name,
          providerType: form.providerType,
          baseUrl: form.baseUrl,
          apiKey: form.apiKey,
          clearApiKey: form.clearApiKey,
          model: form.model,
          embeddingModel: form.embeddingModel,
          options: form.options,
          testEmbedding,
        });
        setTestResult({
          id: "form",
          kind,
          ok: res.ok,
          message: res.ok
            ? `${locale === "vi" ? "Kết nối thành công" : "Connected"} (${res.latencyMs ?? 0}ms)`
            : res.error || (locale === "vi" ? "Kết nối thất bại" : "Failed"),
        });
      } finally {
        setTestingKey(null);
      }
    },
    [form, locale]
  );

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!form.name.trim() || !form.model.trim()) return;
      setSaving(true);
      try {
        const clampedMaxTokens = Math.max(
          AI_PARAM_LIMITS.MIN_MAX_TOKENS,
          Math.min(
            AI_PARAM_LIMITS.MAX_MAX_TOKENS,
            Number.isFinite(form.maxTokens) ? Math.trunc(form.maxTokens) : 2048
          )
        );
        await saveProviderApi({ ...form, maxTokens: clampedMaxTokens });
        close();
        emitAiSettingsUpdated();
        await onSaved();
      } catch (err) {
        setTestResult({
          id: "form",
          kind: "chat",
          ok: false,
          message:
            err instanceof Error ? err.message : "Failed to save provider",
        });
      } finally {
        setSaving(false);
      }
    },
    [close, form, onSaved]
  );

  return {
    open,
    form,
    setForm,
    saving,
    testingKey,
    testResult,
    discoveringModels,
    discoveredModels,
    discoverError,
    openCreate,
    openEdit,
    close,
    applyPreset,
    handleDiscover,
    handleTest,
    handleSubmit,
  };
}
