"use client";

import { useCallback, useState } from "react";
import { AI_PARAM_LIMITS } from "@/lib/ai/provider-options";
import {
  applyPresetToForm,
  createProviderFormFromRow,
  createEmptyProviderForm,
  discoverModelsApi,
  emitAiSettingsUpdated,
  prepareProviderFormForSave,
  saveProviderApi,
  testProviderApi,
  validateProviderForm,
  type DiscoveredModelOption,
  type ProviderFormState,
  type ProviderPresetItem,
  type ProviderRow,
  type ProviderTestResult,
} from "@/features/settings";

function getProviderValidationMessage(
  validation: ReturnType<typeof validateProviderForm>,
  locale: "vi" | "en"
): string {
  if (!validation.providerKeyValid) {
    return locale === "vi"
      ? "Provider ID phải bắt đầu bằng chữ thường và chỉ gồm chữ thường, số, dấu gạch ngang hoặc gạch dưới."
      : "Provider ID must start with a lowercase letter and contain only lowercase letters, numbers, '-' or '_'.";
  }
  if (!validation.hasChatModel) {
    return locale === "vi"
      ? "Hãy thêm ít nhất một model Chat."
      : "Add at least one chat model.";
  }
  if (validation.hasEmptyModel) {
    return locale === "vi"
      ? "Một số dòng model chưa có Model ID."
      : "Some model rows are missing a model ID.";
  }
  return locale === "vi"
    ? "Danh sách model có Model ID bị trùng."
    : "The model list contains duplicate model IDs.";
}

function clampMaxTokens(maxTokens: number): number {
  return Math.max(
    AI_PARAM_LIMITS.MIN_MAX_TOKENS,
    Math.min(
      AI_PARAM_LIMITS.MAX_MAX_TOKENS,
      Number.isFinite(maxTokens) ? Math.trunc(maxTokens) : 2048
    )
  );
}

async function discoverProviderModelsAction(
  form: ProviderFormState,
  setDiscoveringModels: (v: boolean) => void,
  setDiscoverError: (v: string | null) => void,
  setDiscoveredModels: (v: DiscoveredModelOption[]) => void
) {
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
    if (res.ok) setDiscoveredModels(res.models);
    else setDiscoverError(res.error || "Failed to discover models");
  } catch (err) {
    setDiscoverError(err instanceof Error ? err.message : "Failed to discover models");
  } finally {
    setDiscoveringModels(false);
  }
}

async function testProviderFormAction(
  form: ProviderFormState,
  locale: "vi" | "en",
  testEmbedding: boolean | undefined,
  setTestingKey: (v: string | null) => void,
  setTestResult: (v: ProviderTestResult | null) => void
) {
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
}

async function submitProviderFormAction(params: {
  form: ProviderFormState;
  locale: "vi" | "en";
  close: () => void;
  onSaved: () => Promise<void> | void;
  setSaving: (v: boolean) => void;
  setTestResult: (v: ProviderTestResult | null) => void;
}) {
  const validation = validateProviderForm(params.form);
  if (!validation.canSubmit) {
    params.setTestResult({
      id: "form",
      kind: "chat",
      ok: false,
      message: getProviderValidationMessage(validation, params.locale),
    });
    return;
  }
  params.setSaving(true);
  try {
    await saveProviderApi({
      ...prepareProviderFormForSave(params.form),
      maxTokens: clampMaxTokens(params.form.maxTokens),
    });
    params.close();
    emitAiSettingsUpdated();
    await params.onSaved();
  } catch (err) {
    params.setTestResult({
      id: "form",
      kind: "chat",
      ok: false,
      message: err instanceof Error ? err.message : "Failed to save provider",
    });
  } finally {
    params.setSaving(false);
  }
}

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
  const [discoveredModels, setDiscoveredModels] = useState<DiscoveredModelOption[]>([]);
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
    setForm(createProviderFormFromRow(p));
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
    setForm((prev) => applyPresetToForm(prev, preset));
  }, []);

  const handleDiscover = useCallback(
    () => discoverProviderModelsAction(form, setDiscoveringModels, setDiscoverError, setDiscoveredModels),
    [form]
  );

  const handleTest = useCallback(
    (testEmbedding?: boolean) =>
      testProviderFormAction(form, locale, testEmbedding, setTestingKey, setTestResult),
    [form, locale]
  );

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      await submitProviderFormAction({ form, locale, close, onSaved, setSaving, setTestResult });
    },
    [close, form, locale, onSaved]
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
