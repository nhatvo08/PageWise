"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import {
  AI_PARAM_LIMITS,
  DEFAULT_PROVIDER_OPTIONS,
} from "@/lib/ai/provider-options";
import {
  cloneProviderApi,
  deleteProviderApi,
  discoverModelsApi,
  fetchAppSettingsApi,
  fetchProvidersApi,
  patchProviderRoleApi,
  saveProviderApi,
  testProviderApi,
  updateAppSettingsApi,
} from "../api";
import { PROVIDER_PRESETS, type ProviderPresetItem } from "../catalog";
import {
  AI_SETTINGS_UPDATED_EVENT,
  createEmptyProviderForm,
  DEFAULT_APP_SETTINGS,
  emitAiSettingsUpdated,
  parseAppSettingsRecord,
  type AppSettingsValues,
  type DiscoveredModelOption,
  type ProviderFormState,
  type ProviderRow,
  type ProviderTestResult,
  type SaveIndicatorState,
  type SettingsTabId,
} from "../types";

type SettingsSaveGroup = "profile" | "study" | "chatDefaults";

export function useSettingsWorkspace() {
  const { t, locale } = useApp();
  const [activeTab, setActiveTab] = useState<SettingsTabId>("ai");
  const [providers, setProviders] = useState<ProviderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Provider drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [form, setForm] = useState<ProviderFormState>(createEmptyProviderForm);
  const [savingProvider, setSavingProvider] = useState(false);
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

  // App settings & auto-save state
  const [appSettings, setAppSettings] =
    useState<AppSettingsValues>(DEFAULT_APP_SETTINGS);
  const [saveStatus, setSaveStatus] = useState<
    Record<SettingsSaveGroup, SaveIndicatorState>
  >({
    profile: "idle",
    study: "idle",
    chatDefaults: "idle",
  });

  const debounceTimersRef = useRef<
    Partial<Record<SettingsSaveGroup, ReturnType<typeof setTimeout>>>
  >({});
  const resetStatusTimersRef = useRef<
    Partial<Record<SettingsSaveGroup, ReturnType<typeof setTimeout>>>
  >({});
  const pendingPatchRef = useRef<
    Record<SettingsSaveGroup, Partial<AppSettingsValues>>
  >({ profile: {}, study: {}, chatDefaults: {} });
  const inFlightRef = useRef<Record<SettingsSaveGroup, boolean>>({
    profile: false,
    study: false,
    chatDefaults: false,
  });
  const mountedRef = useRef(true);

  const serializeAppSettingsPatch = (
    patch: Partial<AppSettingsValues>
  ): Record<string, string | number | boolean> => {
    const payload: Record<string, string | number | boolean> = {};
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) continue;
      if (typeof value === "boolean") {
        payload[key] = String(value);
      } else if (typeof value === "object" && value !== null) {
        payload[key] = JSON.stringify(value);
      } else {
        payload[key] = value;
      }
    }
    return payload;
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [provList, rawSettings] = await Promise.all([
        fetchProvidersApi().catch(() => [] as ProviderRow[]),
        fetchAppSettingsApi().catch(() => ({}) as Record<string, string>),
      ]);
      setProviders(provList);
      setAppSettings(parseAppSettingsRecord(rawSettings));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void loadData();
    const onExternalUpdate = () => {
      if (mountedRef.current) void loadData();
    };
    window.addEventListener(AI_SETTINGS_UPDATED_EVENT, onExternalUpdate);
    const debounceTimers = debounceTimersRef.current;
    const resetTimers = resetStatusTimersRef.current;
    const pendingPatches = pendingPatchRef.current;
    return () => {
      mountedRef.current = false;
      window.removeEventListener(AI_SETTINGS_UPDATED_EVENT, onExternalUpdate);
      Object.values(debounceTimers).forEach((id) => id && clearTimeout(id));
      Object.values(resetTimers).forEach((id) => id && clearTimeout(id));
      const combined: Partial<AppSettingsValues> = {
        ...pendingPatches.profile,
        ...pendingPatches.study,
        ...pendingPatches.chatDefaults,
      };
      pendingPatches.profile = {};
      pendingPatches.study = {};
      pendingPatches.chatDefaults = {};
      const payload = serializeAppSettingsPatch(combined);
      if (Object.keys(payload).length > 0) {
        void fetch("/api/settings/app", {
          method: "PUT",
          keepalive: true,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }).catch(() => {});
      }
    };
  }, [loadData]);

  const flushAppSettings = useCallback(async (group: SettingsSaveGroup) => {
    if (inFlightRef.current[group]) {
      return;
    }
    const patch = pendingPatchRef.current[group];
    if (Object.keys(patch).length === 0) return;
    pendingPatchRef.current[group] = {};
    inFlightRef.current[group] = true;

    if (mountedRef.current) {
      setSaveStatus((prev) => ({ ...prev, [group]: "saving" }));
    }

    let hadError = false;
    try {
      await updateAppSettingsApi(patch);
      if (group === "chatDefaults" || group === "profile") {
        emitAiSettingsUpdated();
      }
      if (mountedRef.current && Object.keys(pendingPatchRef.current[group]).length === 0) {
        setSaveStatus((prev) => ({ ...prev, [group]: "saved" }));
        if (resetStatusTimersRef.current[group]) {
          clearTimeout(resetStatusTimersRef.current[group]);
        }
        resetStatusTimersRef.current[group] = setTimeout(() => {
          if (!mountedRef.current) return;
          setSaveStatus((prev) =>
            prev[group] === "saved" ? { ...prev, [group]: "idle" } : prev
          );
        }, 2200);
      }
    } catch (err) {
      hadError = true;
      pendingPatchRef.current[group] = {
        ...patch,
        ...pendingPatchRef.current[group],
      };
      if (mountedRef.current) {
        setSaveStatus((prev) => ({ ...prev, [group]: "error" }));
        setErrorBanner(
          err instanceof Error ? err.message : "Failed to save settings"
        );
      }
    } finally {
      inFlightRef.current[group] = false;
      if (
        !hadError &&
        mountedRef.current &&
        !debounceTimersRef.current[group] &&
        Object.keys(pendingPatchRef.current[group]).length > 0
      ) {
        void flushAppSettings(group);
      }
    }
  }, []);

  const updateAppField = useCallback(
    (
      group: SettingsSaveGroup,
      patch: Partial<AppSettingsValues>,
      options?: { immediate?: boolean }
    ) => {
      setAppSettings((prev) => ({ ...prev, ...patch }));
      pendingPatchRef.current[group] = {
        ...pendingPatchRef.current[group],
        ...patch,
      };
      if (debounceTimersRef.current[group]) {
        clearTimeout(debounceTimersRef.current[group]);
        debounceTimersRef.current[group] = undefined;
      }
      if (options?.immediate) {
        void flushAppSettings(group);
      } else {
        setSaveStatus((prev) => ({ ...prev, [group]: "saving" }));
        debounceTimersRef.current[group] = setTimeout(() => {
          debounceTimersRef.current[group] = undefined;
          void flushAppSettings(group);
        }, 600);
      }
    },
    [flushAppSettings]
  );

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
  }, [providers.length]);

  const openEditDrawer = useCallback((p: ProviderRow) => {
    setErrorBanner(null);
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
    setOriginalEndpoint({ providerType: p.providerType, baseUrl: p.baseUrl });
    setDrawerOpen(true);
  }, []);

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
    setForm((prev) => {
      const isPresetName = PROVIDER_PRESETS.some((p) => p.label === prev.name);
      const keepsOpenAiProtocol =
        (preset.id === "custom" && prev.providerType === "openai-compatible") ||
        (preset.id === "openai" && prev.providerType === "openai");
      return {
        ...prev,
        name: !prev.name || isPresetName ? preset.label : prev.name,
        providerType: preset.providerType,
        baseUrl: preset.baseUrl,
        model: preset.model,
        embeddingModel: preset.embeddingModel,
        // The API protocol belongs to the selected endpoint; avoid carrying
        // an explicit Responses choice over to a different preset/gateway,
        // while preserving it when only the generic provider preset is reused.
        options: keepsOpenAiProtocol
          ? prev.options
          : { ...prev.options, openaiApiMode: "auto" },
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

  const handleSaveProvider = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!form.name.trim() || !form.model.trim()) return;
      const endpointChanged =
        Boolean(originalEndpoint) &&
        (originalEndpoint!.providerType !== form.providerType ||
          (originalEndpoint!.baseUrl || "").trim().toLowerCase() !==
            (form.baseUrl || "").trim().toLowerCase());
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
        await saveProviderApi({
          ...form,
          maxTokens: clampedMaxTokens,
          options: {
            ...form.options,
            seed: clampedSeed,
          },
        });
        closeDrawer();
        setTestResult(null);
        await loadData();
        emitAiSettingsUpdated();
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
    [closeDrawer, form, loadData, locale, originalEndpoint]
  );

  const handleDeleteProvider = useCallback(
    async (id: string) => {
      const confirmed = window.confirm(
        locale === "vi"
          ? "Bạn có chắc muốn xóa cấu hình AI này không?"
          : "Are you sure you want to delete this AI configuration?"
      );
      if (!confirmed) return;
      setErrorBanner(null);
      try {
        await deleteProviderApi(id);
        if (form.id === id) closeDrawer();
        await loadData();
        emitAiSettingsUpdated();
      } catch (err) {
        setErrorBanner(
          err instanceof Error ? err.message : "Failed to delete provider"
        );
      }
    },
    [closeDrawer, form.id, loadData, locale]
  );

  const handleCloneProvider = useCallback(
    async (id: string) => {
      setCloningId(id);
      setErrorBanner(null);
      try {
        const res = await cloneProviderApi(id);
        await loadData();
        emitAiSettingsUpdated();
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
    [loadData, openEditDrawer]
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
        await loadData();
        emitAiSettingsUpdated();
      } catch (err) {
        setErrorBanner(
          err instanceof Error ? err.message : "Failed to update AI role"
        );
      }
    },
    [loadData, providers]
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
    loading,
    errorBanner,
    setErrorBanner,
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
    appSettings,
    saveStatus,
    updateAppField,
    openCreateDrawer,
    openEditDrawer,
    closeDrawer,
    applyPreset,
    handleSaveProvider,
    handleDeleteProvider,
    handleCloneProvider,
    handleAssignRole,
    handleTestProvider,
    handleDiscoverModels,
  };
}
