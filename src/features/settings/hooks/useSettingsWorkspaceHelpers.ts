"use client";

import { useCallback, useState, type Dispatch, type SetStateAction } from "react";
import { isProviderEndpointChanged } from "@/lib/ai/provider-endpoint-security";
import { AI_PARAM_LIMITS } from "@/lib/ai/provider-options";
import {
  cloneProviderApi,
  deleteProviderApi,
  discoverModelsApi,
  patchProviderRoleApi,
  saveProviderApi,
  testProviderApi,
} from "../api";
import type { ProviderPresetItem } from "../catalog";
import {
  applyPresetToForm,
  createProviderFormFromRow,
  prepareProviderFormForSave,
  validateProviderForm,
} from "../provider-form";
import {
  createEmptyProviderForm,
  type DiscoveredModelOption,
  type ProviderFormState,
  type ProviderRow,
  type ProviderTestResult,
} from "../types";

interface EndpointRef {
  providerType: ProviderFormState["providerType"];
  baseUrl: string;
}

function getProviderSaveError(
  form: ProviderFormState,
  originalEndpoint: EndpointRef | null,
  locale: string,
  t: (k: "providerIdInvalid" | "validationChatModelRequired" | "validationModelIdEmpty" | "validationModelDuplicate") => string
): string | null {
  const validation = validateProviderForm(form);
  if (!validation.canSubmit) {
    if (!validation.providerKeyValid) return t("providerIdInvalid");
    if (!validation.hasChatModel) return t("validationChatModelRequired");
    if (validation.hasEmptyModel) return t("validationModelIdEmpty");
    return t("validationModelDuplicate");
  }
  const endpointChanged =
    originalEndpoint &&
    isProviderEndpointChanged({
      savedProviderType: originalEndpoint.providerType,
      savedBaseUrl: originalEndpoint.baseUrl,
      nextProviderType: form.providerType,
      nextBaseUrl: form.baseUrl,
    });
  if (
    endpointChanged &&
    form.hasExistingApiKey &&
    !form.clearApiKey &&
    !form.apiKey.trim()
  ) {
    return locale === "vi"
      ? "Bạn đã đổi loại giao thức hoặc Base URL. Hãy nhập lại API key (hoặc tick xóa API key đã lưu) trước khi lưu."
      : "You changed the provider type or base URL. Please re-enter the API key (or clear the stored key) before saving.";
  }
  return null;
}

function buildSaveProviderPayload(form: ProviderFormState) {
  const clampedMaxTokens = Math.max(
    AI_PARAM_LIMITS.MIN_MAX_TOKENS,
    Math.min(
      AI_PARAM_LIMITS.MAX_MAX_TOKENS,
      Number.isFinite(form.maxTokens) ? Math.trunc(form.maxTokens) : 2048
    )
  );
  const clampedSeed =
    form.options.seed !== null && form.options.seed !== undefined
      ? Math.max(0, Math.min(2147483647, Math.trunc(form.options.seed)))
      : null;
  const prepared = prepareProviderFormForSave(form);
  return {
    ...prepared,
    maxTokens: clampedMaxTokens,
    options: {
      ...form.options,
      seed: clampedSeed,
    },
  };
}

export function useProviderDrawerState(
  providerCount: number,
  setErrorBanner: (msg: string | null) => void
) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [form, setForm] = useState<ProviderFormState>(createEmptyProviderForm);
  const [originalEndpoint, setOriginalEndpoint] = useState<EndpointRef | null>(null);
  const [testResult, setTestResult] = useState<ProviderTestResult | null>(null);
  const [discoveredModels, setDiscoveredModels] = useState<DiscoveredModelOption[]>([]);
  const [discoverError, setDiscoverError] = useState<string | null>(null);

  const openCreateDrawer = useCallback(() => {
    setErrorBanner(null);
    setTestResult(null);
    setDiscoveredModels([]);
    setDiscoverError(null);
    const next = createEmptyProviderForm();
    if (providerCount === 0) next.isDefaultChat = true;
    setForm(next);
    setOriginalEndpoint(null);
    setDrawerOpen(true);
  }, [providerCount, setErrorBanner]);

  const openEditDrawer = useCallback(
    (p: ProviderRow) => {
      setErrorBanner(null);
      setTestResult(null);
      setDiscoveredModels([]);
      setDiscoverError(null);
      setForm(createProviderFormFromRow(p));
      setOriginalEndpoint({ providerType: p.providerType, baseUrl: p.baseUrl });
      setDrawerOpen(true);
    },
    [setErrorBanner]
  );

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    setForm(createEmptyProviderForm());
    setOriginalEndpoint(null);
    setDiscoveredModels([]);
    setDiscoverError(null);
  }, []);

  const applyPreset = useCallback((preset: ProviderPresetItem) => {
    setDiscoveredModels([]);
    setDiscoverError(null);
    setForm((prev) => applyPresetToForm(prev, preset));
  }, []);

  return {
    drawerOpen,
    form,
    setForm,
    originalEndpoint,
    testResult,
    setTestResult,
    discoveredModels,
    setDiscoveredModels,
    discoverError,
    setDiscoverError,
    openCreateDrawer,
    openEditDrawer,
    closeDrawer,
    applyPreset,
  };
}

export function useProviderCrudActions(params: {
  providers: ProviderRow[];
  form: ProviderFormState;
  originalEndpoint: EndpointRef | null;
  locale: string;
  t: (k: "providerIdInvalid" | "validationChatModelRequired" | "validationModelIdEmpty" | "validationModelDuplicate") => string;
  setErrorBanner: (msg: string | null) => void;
  setTestResult: Dispatch<SetStateAction<ProviderTestResult | null>>;
  closeDrawer: () => void;
  openEditDrawer: (p: ProviderRow) => void;
  refreshProviders: () => Promise<void>;
}) {
  const {
    providers,
    form,
    originalEndpoint,
    locale,
    t,
    setErrorBanner,
    setTestResult,
    closeDrawer,
    openEditDrawer,
    refreshProviders,
  } = params;

  const [savingProvider, setSavingProvider] = useState(false);
  const [pendingDeleteProviderId, setPendingDeleteProviderId] = useState<string | null>(null);
  const [deletingProvider, setDeletingProvider] = useState(false);
  const [cloningId, setCloningId] = useState<string | null>(null);

  const handleSaveProvider = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const validationErr = getProviderSaveError(form, originalEndpoint, locale, t);
      if (validationErr) {
        setErrorBanner(validationErr);
        return;
      }
      setSavingProvider(true);
      setErrorBanner(null);
      try {
        await saveProviderApi(buildSaveProviderPayload(form));
        closeDrawer();
        setTestResult(null);
        await refreshProviders();
      } catch (err) {
        setErrorBanner(
          err instanceof Error
            ? err.message
            : locale === "vi"
              ? "Không thể lưu cấu hình AI provider."
              : "Failed to save AI provider."
        );
      } finally {
        setSavingProvider(false);
      }
    },
    [closeDrawer, form, refreshProviders, locale, originalEndpoint, t, setErrorBanner, setTestResult]
  );

  const handleDeleteProvider = useCallback((id: string) => {
    setPendingDeleteProviderId(id);
  }, []);

  const cancelDeleteProvider = useCallback(() => {
    if (!deletingProvider) setPendingDeleteProviderId(null);
  }, [deletingProvider]);

  const confirmDeleteProvider = useCallback(async () => {
    if (!pendingDeleteProviderId) return;
    const id = pendingDeleteProviderId;
    setDeletingProvider(true);
    setErrorBanner(null);
    try {
      await deleteProviderApi(id);
      if (form.id === id) closeDrawer();
      await refreshProviders();
      setPendingDeleteProviderId(null);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Failed to delete provider");
    } finally {
      setDeletingProvider(false);
    }
  }, [closeDrawer, form.id, refreshProviders, pendingDeleteProviderId, setErrorBanner]);

  const handleCloneProvider = useCallback(
    async (id: string) => {
      setCloningId(id);
      setErrorBanner(null);
      try {
        const res = await cloneProviderApi(id);
        await refreshProviders();
        if (res.provider) openEditDrawer(res.provider);
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : "Failed to duplicate provider");
      } finally {
        setCloningId(null);
      }
    },
    [refreshProviders, openEditDrawer, setErrorBanner]
  );

  const handleAssignRole = useCallback(
    async (role: "chat" | "fast" | "vision" | "embedding", providerId: string) => {
      setErrorBanner(null);
      try {
        const fieldMap = {
          chat: "isDefaultChat",
          fast: "isDefaultFast",
          vision: "isDefaultVision",
          embedding: "isDefaultEmbedding",
        } as const;
        const field = fieldMap[role];
        if (!providerId) {
          const current = providers.find((p) => p[field]);
          if (current && role !== "chat") {
            await patchProviderRoleApi(current.id, { [field]: false });
          }
        } else {
          await patchProviderRoleApi(providerId, { [field]: true });
        }
        await refreshProviders();
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : "Failed to update AI role");
      }
    },
    [refreshProviders, providers, setErrorBanner]
  );

  return {
    savingProvider,
    pendingDeleteProviderId,
    deletingProvider,
    cloningId,
    handleSaveProvider,
    handleDeleteProvider,
    cancelDeleteProvider,
    confirmDeleteProvider,
    handleCloneProvider,
    handleAssignRole,
  };
}

export function useProviderDiagnosticActions(params: {
  form: ProviderFormState;
  setForm: Dispatch<SetStateAction<ProviderFormState>>;
  setTestResult: Dispatch<SetStateAction<ProviderTestResult | null>>;
  setDiscoveredModels: Dispatch<SetStateAction<DiscoveredModelOption[]>>;
  setDiscoverError: Dispatch<SetStateAction<string | null>>;
  t: (k: "connectionOk" | "connectionFailed" | "noModelsDiscovered" | "discoverModelsFailed") => string;
}) {
  const { form, setForm, setTestResult, setDiscoveredModels, setDiscoverError, t } = params;
  const [testingKey, setTestingKey] = useState<string | null>(null);
  const [discoveringModels, setDiscoveringModels] = useState(false);

  const handleTestProvider = useCallback(
    async (opts: { providerId?: string; testEmbedding?: boolean }) => {
      const kind = opts.testEmbedding ? "embedding" : "chat";
      const targetId = opts.providerId || "form";
      setTestingKey(`${targetId}:${kind}`);
      setTestResult(null);
      try {
        const payload = opts.providerId
          ? { providerId: opts.providerId, testEmbedding: opts.testEmbedding }
          : {
              providerId: form.id || undefined,
              name: form.name,
              providerType: form.providerType,
              baseUrl: form.baseUrl,
              apiKey: form.apiKey,
              clearApiKey: form.clearApiKey,
              model: form.model,
              embeddingModel: form.embeddingModel,
              options: form.options,
              testEmbedding: opts.testEmbedding,
            };
        const data = await testProviderApi(payload);
        if (data.ok) {
          if (
            !opts.providerId &&
            data.detectedApiMode === "responses" &&
            form.options.openaiApiMode === "auto"
          ) {
            setForm((prev) => ({
              ...prev,
              options: { ...prev.options, openaiApiMode: "responses" },
            }));
          }
          const detail =
            kind === "embedding" && data.reply
              ? `${data.reply} (${data.latencyMs ?? 0}ms)`
              : `${t("connectionOk")} (${data.latencyMs ?? 0}ms)`;
          setTestResult({ id: targetId, kind, ok: true, message: detail });
        } else {
          setTestResult({
            id: targetId,
            kind,
            ok: false,
            message: data.error || t("connectionFailed"),
            source: data.source,
          });
        }
      } catch (err) {
        setTestResult({
          id: targetId,
          kind,
          ok: false,
          message: err instanceof Error ? err.message : t("connectionFailed"),
        });
      } finally {
        setTestingKey(null);
      }
    },
    [form, setForm, setTestResult, t]
  );

  const handleDiscoverModels = useCallback(async () => {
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
        if (res.models.length === 0) setDiscoverError(t("noModelsDiscovered"));
      } else {
        setDiscoverError(res.error || t("discoverModelsFailed"));
      }
    } catch (err) {
      setDiscoverError(err instanceof Error ? err.message : t("discoverModelsFailed"));
    } finally {
      setDiscoveringModels(false);
    }
  }, [form, setDiscoveredModels, setDiscoverError, t]);

  return {
    testingKey,
    discoveringModels,
    handleTestProvider,
    handleDiscoverModels,
  };
}
