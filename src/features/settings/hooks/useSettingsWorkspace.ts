"use client";

import { useCallback, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { isProviderEndpointChanged } from "@/lib/ai/provider-endpoint-security";
import {
  AI_PARAM_LIMITS,
} from "@/lib/ai/provider-options";
import {
  cloneProviderApi,
  deleteProviderApi,
  discoverModelsApi,
  fetchProvidersApi,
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
  emitAiSettingsUpdated,
  type DiscoveredModelOption,
  type ProviderFormState,
  type ProviderRow,
  type ProviderTestResult,
} from "../types";
import { useAppSettingsEditor } from "./useAppSettingsEditor";

export function useSettingsWorkspace(activeTab: string = "overview") {
  const { t, locale } = useApp();

  const setActiveTab = useCallback((next: string) => {
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", next);
      window.history.pushState(null, "", url.toString());
    }
  }, []);
  const [providers, setProviders] = useState<ProviderRow[]>([]);
  const editor = useAppSettingsEditor(setProviders);
  const { setErrorBanner } = editor;

  // Provider drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [form, setForm] = useState<ProviderFormState>(createEmptyProviderForm);
  const [savingProvider, setSavingProvider] = useState(false);
  const [pendingDeleteProviderId, setPendingDeleteProviderId] = useState<string | null>(null);
  const [deletingProvider, setDeletingProvider] = useState(false);
  const [cloningId, setCloningId] = useState<string | null>(null);
  const [testingKey, setTestingKey] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<ProviderTestResult | null>(null);
  const [discoveringModels, setDiscoveringModels] = useState(false);
  const [discoveredModels, setDiscoveredModels] = useState<
    DiscoveredModelOption[]
  >([]);
  const [discoverError, setDiscoverError] = useState<string | null>(null);
  const [originalEndpoint, setOriginalEndpoint] = useState<{
    providerType: ProviderFormState["providerType"];
    baseUrl: string;
  } | null>(null);

  const refreshProviders = useCallback(async () => {
    setProviders(await fetchProvidersApi());
    emitAiSettingsUpdated({});
  }, []);

  const openCreateDrawer = useCallback(() => {
    setErrorBanner(null);
    setTestResult(null);
    setDiscoveredModels([]);
    setDiscoverError(null);
    const next = createEmptyProviderForm();
    if (providers.length === 0) {
      next.isDefaultChat = true;
    }
    setForm(next);
    setOriginalEndpoint(null);
    setDrawerOpen(true);
  }, [providers.length, setErrorBanner]);

  const openEditDrawer = useCallback((p: ProviderRow) => {
    setErrorBanner(null);
    setTestResult(null);
    setDiscoveredModels([]);
    setDiscoverError(null);
    setForm(createProviderFormFromRow(p));
    setOriginalEndpoint({ providerType: p.providerType, baseUrl: p.baseUrl });
    setDrawerOpen(true);
  }, [setErrorBanner]);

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

  const handleSaveProvider = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const validation = validateProviderForm(form);
      if (!validation.canSubmit) {
        setErrorBanner(
          !validation.providerKeyValid
            ? t("providerIdInvalid")
            : !validation.hasChatModel
              ? t("validationChatModelRequired")
              : validation.hasEmptyModel
                ? t("validationModelIdEmpty")
                : t("validationModelDuplicate")
        );
        return;
      }
      const endpointChanged =
        originalEndpoint && isProviderEndpointChanged({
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
        setErrorBanner(
          locale === "vi"
            ? "Bạn đã đổi loại giao thức hoặc Base URL. Hãy nhập lại API key (hoặc tick xóa API key đã lưu) trước khi lưu."
            : "You changed the provider type or base URL. Please re-enter the API key (or clear the stored key) before saving."
        );
        return;
      }

      setSavingProvider(true);
      setErrorBanner(null);
      try {
        const clampedMaxTokens = Math.max(
          AI_PARAM_LIMITS.MIN_MAX_TOKENS,
          Math.min(
            AI_PARAM_LIMITS.MAX_MAX_TOKENS,
            Number.isFinite(form.maxTokens) ? Math.trunc(form.maxTokens) : 2048
          )
        );
        const clampedSeed =
          form.options.seed !== null && form.options.seed !== undefined
            ? Math.max(
                0,
                Math.min(2147483647, Math.trunc(form.options.seed))
              )
            : null;
        const prepared = prepareProviderFormForSave(form);
        await saveProviderApi({
          ...prepared,
          maxTokens: clampedMaxTokens,
          options: {
            ...form.options,
            seed: clampedSeed,
          },
        });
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
    [closeDrawer, form, refreshProviders, locale, originalEndpoint, t, setErrorBanner]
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
      setErrorBanner(
        err instanceof Error ? err.message : "Failed to delete provider"
      );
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
        if (res.provider) {
          openEditDrawer(res.provider);
        }
      } catch (err) {
        setErrorBanner(
          err instanceof Error ? err.message : "Failed to duplicate provider"
        );
      } finally {
        setCloningId(null);
      }
    },
    [refreshProviders, openEditDrawer, setErrorBanner]
  );

  const handleAssignRole = useCallback(
    async (
      role: "chat" | "fast" | "vision" | "embedding",
      providerId: string
    ) => {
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
          // Clear current holder for optional roles (fast, vision, embedding)
          const current = providers.find((p) => p[field]);
          if (current && role !== "chat") {
            await patchProviderRoleApi(current.id, { [field]: false });
          }
        } else {
          await patchProviderRoleApi(providerId, { [field]: true });
        }
        await refreshProviders();
      } catch (err) {
        setErrorBanner(
          err instanceof Error ? err.message : "Failed to update AI role"
        );
      }
    },
    [refreshProviders, providers, setErrorBanner]
  );

  const handleTestProvider = useCallback(
    async (opts: { providerId?: string; testEmbedding?: boolean }) => {
      const kind = opts.testEmbedding ? "embedding" : "chat";
      const targetId = opts.providerId || "form";
      const key = `${targetId}:${kind}`;
      setTestingKey(key);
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
    [form, t]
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
        if (res.models.length === 0) {
          setDiscoverError(t("noModelsDiscovered"));
        }
      } else {
        setDiscoverError(res.error || t("discoverModelsFailed"));
      }
    } catch (err) {
      setDiscoverError(
        err instanceof Error ? err.message : t("discoverModelsFailed")
      );
    } finally {
      setDiscoveringModels(false);
    }
  }, [form, t]);


  return {
    activeTab,
    setActiveTab,
    providers,
    ...editor,
    drawerOpen,
    form,
    setForm,
    savingProvider,
    cloningId,
    testingKey,
    testResult,
    discoveringModels,
    discoveredModels,
    discoverError,
    openCreateDrawer,
    openEditDrawer,
    closeDrawer,
    applyPreset,
    handleSaveProvider,
    handleDeleteProvider,
    pendingDeleteProviderId,
    deletingProvider,
    cancelDeleteProvider,
    confirmDeleteProvider,
    handleCloneProvider,
    handleAssignRole,
    handleTestProvider,
    handleDiscoverModels,
  };
}
