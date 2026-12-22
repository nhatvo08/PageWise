"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { fetchProvidersApi, fetchAppSettingsApi, updateAppSettingsApi } from "../api";
import { resetSettingsKeysApi } from "../hub-api";
import {
  AI_SETTINGS_UPDATED_EVENT, DEFAULT_APP_SETTINGS, emitAiSettingsUpdated,
  parseAppSettingsRecord, type AppSettingsValues, type ProviderRow, type SaveIndicatorState,
} from "../types";

type SettingsSaveGroup = "profile" | "study" | "chatDefaults" | "quickAi";

export function useAppSettingsEditor(setProviders: (providers: ProviderRow[]) => void) {
  const { setTheme, setLocale } = useApp();
  const [syncing, setSyncing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // App settings & auto-save state
  const [appSettings, setAppSettings] =
    useState<AppSettingsValues>(DEFAULT_APP_SETTINGS);
  const [saveStatus, setSaveStatus] = useState<
    Record<SettingsSaveGroup, SaveIndicatorState>
  >({
    profile: "idle",
    study: "idle",
    chatDefaults: "idle",
    quickAi: "idle",
  });

  const debounceTimersRef = useRef<
    Partial<Record<SettingsSaveGroup, ReturnType<typeof setTimeout>>>
  >({});
  const resetStatusTimersRef = useRef<
    Partial<Record<SettingsSaveGroup, ReturnType<typeof setTimeout>>>
  >({});
  const pendingPatchRef = useRef<
    Record<SettingsSaveGroup, Partial<AppSettingsValues>>
  >({ profile: {}, study: {}, chatDefaults: {}, quickAi: {} });
  const inFlightRef = useRef<Record<SettingsSaveGroup, boolean>>({
    profile: false,
    study: false,
    chatDefaults: false,
    quickAi: false,
  });
  const mountedRef = useRef(true);

  const revision = useRef(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const loadData = useCallback(async (syncBrowser = false) => {
    const request = ++revision.current;
    if (!syncBrowser) setLoading(true);
    else setSyncing(true);
    try {
      const [provList, rawSettings] = await Promise.all([
        fetchProvidersApi(),
        fetchAppSettingsApi(),
      ]);
      if (revision.current !== request) return;
      setLoadFailed(false);
      if (syncBrowser) {
        const { theme, locale } = rawSettings;
        if (theme === "light" || theme === "dark" || theme === "sepia") setTheme(theme, false);
        if (locale === "vi" || locale === "en") setLocale(locale, false);
      }
      setProviders(provList);
      const next = parseAppSettingsRecord(rawSettings);
      const drafts = Object.values(pendingPatchRef.current);
      setAppSettings(Object.assign({}, next, ...drafts));
      if (syncBrowser) emitAiSettingsUpdated(next);
    } catch (error) {
      if (request !== revision.current) return;
      setLoadFailed(true);
      setErrorBanner(error instanceof Error ? error.message : String(error));
    } finally {
      if (request === revision.current) {
        setLoading(false);
        setSyncing(false);
      }
    }
  }, [setLocale, setTheme, setProviders]);

  useEffect(() => {
    mountedRef.current = true;
    void loadData();
    const onExternalUpdate = (event: Event) => {
      if ((event as CustomEvent).detail?.patch) return;
      if (Object.values(inFlightRef.current).some(Boolean) ||
          Object.values(pendingPatchRef.current).some(patch => Object.keys(patch).length)) return;
      if (mountedRef.current) void loadData();
    };
    window.addEventListener(AI_SETTINGS_UPDATED_EVENT, onExternalUpdate);
    const debounceTimers = debounceTimersRef.current;
    const resetTimers = resetStatusTimersRef.current;
    const pendingPatches = pendingPatchRef.current;
    const flushBeforeLeave = () => {
      const combined: Partial<AppSettingsValues> = {};
      for (const group of Object.keys(pendingPatches) as SettingsSaveGroup[]) {
        if (inFlightRef.current[group]) continue;
        Object.assign(combined, pendingPatches[group]);
        pendingPatches[group] = {};
      }
      if (Object.keys(combined).length) {
        void updateAppSettingsApi(combined, true).then(() => emitAiSettingsUpdated(combined)).catch(() => {});
      }
    };
    window.addEventListener("pagehide", flushBeforeLeave);
    return () => {
      mountedRef.current = false;
      window.removeEventListener(AI_SETTINGS_UPDATED_EVENT, onExternalUpdate);
      Object.values(debounceTimers).forEach((id) => id && clearTimeout(id));
      Object.values(resetTimers).forEach((id) => id && clearTimeout(id));
      window.removeEventListener("pagehide", flushBeforeLeave);
      flushBeforeLeave();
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
      await updateAppSettingsApi(patch, !mountedRef.current);
      emitAiSettingsUpdated(patch);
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
        (!mountedRef.current || !debounceTimersRef.current[group]) &&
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

  const handleResetKey = useCallback(
    async (key: string) => {
      setErrorBanner(null);
      try {
        await resetSettingsKeysApi([key]);
        await loadData(key === "theme" || key === "locale");
        if (key !== "theme" && key !== "locale") emitAiSettingsUpdated();
      } catch (err) {
        setErrorBanner(
          err instanceof Error ? err.message : "Failed to reset setting"
        );
      }
    },
    [loadData]
  );

  return {
    syncing,
    loading,
    loadFailed,
    retry: () => {
      setErrorBanner(null);
      if (loadFailed) void loadData();
      for (const group of Object.keys(saveStatus) as SettingsSaveGroup[]) {
        if (saveStatus[group] === "error") void flushAppSettings(group);
      }
    },
    errorBanner,
    setErrorBanner,
    appSettings,
    saveStatus,
    updateAppField,
    loadData,
    handleResetKey,
  };
}
