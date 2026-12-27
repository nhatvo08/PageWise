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
type PendingPatchMap = Record<SettingsSaveGroup, Partial<AppSettingsValues>>;
type InFlightMap = Record<SettingsSaveGroup, boolean>;
type TimerMap = Partial<Record<SettingsSaveGroup, ReturnType<typeof setTimeout>>>;

function flushPendingBeforeLeave(pendingPatches: PendingPatchMap, inFlight: InFlightMap) {
  const combined: Partial<AppSettingsValues> = {};
  for (const group of Object.keys(pendingPatches) as SettingsSaveGroup[]) {
    if (inFlight[group]) continue;
    Object.assign(combined, pendingPatches[group]);
    pendingPatches[group] = {};
  }
  if (Object.keys(combined).length > 0) {
    void updateAppSettingsApi(combined, true)
      .then(() => emitAiSettingsUpdated(combined))
      .catch(() => {});
  }
}

async function fetchSettingsBundle(params: {
  syncBrowser: boolean;
  isCurrent: () => boolean;
  pendingPatches: PendingPatchMap;
  setTheme: (theme: "light" | "dark" | "sepia", persist?: boolean) => void;
  setLocale: (locale: "vi" | "en", persist?: boolean) => void;
  setProviders: (providers: ProviderRow[]) => void;
  setAppSettings: (values: AppSettingsValues) => void;
  setLoading: (loading: boolean) => void;
  setSyncing: (syncing: boolean) => void;
  setLoadFailed: (failed: boolean) => void;
  setErrorBanner: (msg: string | null) => void;
}) {
  if (!params.syncBrowser) params.setLoading(true);
  else params.setSyncing(true);
  try {
    const [provList, rawSettings] = await Promise.all([
      fetchProvidersApi(),
      fetchAppSettingsApi(),
    ]);
    if (!params.isCurrent()) return;
    params.setLoadFailed(false);
    if (params.syncBrowser) {
      const { theme, locale } = rawSettings;
      if (theme === "light" || theme === "dark" || theme === "sepia") {
        params.setTheme(theme, false);
      }
      if (locale === "vi" || locale === "en") {
        params.setLocale(locale, false);
      }
    }
    params.setProviders(provList);
    const next = parseAppSettingsRecord(rawSettings);
    const drafts = Object.values(params.pendingPatches);
    params.setAppSettings(Object.assign({}, next, ...drafts));
    if (params.syncBrowser) emitAiSettingsUpdated(next);
  } catch (error) {
    if (!params.isCurrent()) return;
    params.setLoadFailed(true);
    params.setErrorBanner(error instanceof Error ? error.message : String(error));
  } finally {
    if (params.isCurrent()) {
      params.setLoading(false);
      params.setSyncing(false);
    }
  }
}

async function flushGroupPatch(params: {
  group: SettingsSaveGroup;
  pendingPatches: PendingPatchMap;
  inFlight: InFlightMap;
  mountedRef: { current: boolean };
  debounceTimers: TimerMap;
  resetTimers: TimerMap;
  setSaveStatus: React.Dispatch<React.SetStateAction<Record<SettingsSaveGroup, SaveIndicatorState>>>;
  setErrorBanner: (msg: string | null) => void;
}): Promise<boolean> {
  const { group, pendingPatches, inFlight, mountedRef, resetTimers, setSaveStatus, setErrorBanner } = params;
  if (inFlight[group]) return false;
  const patch = pendingPatches[group];
  if (Object.keys(patch).length === 0) return false;
  pendingPatches[group] = {};
  inFlight[group] = true;

  if (mountedRef.current) {
    setSaveStatus((prev) => ({ ...prev, [group]: "saving" }));
  }

  let hadError = false;
  try {
    await updateAppSettingsApi(patch, !mountedRef.current);
    emitAiSettingsUpdated(patch);
    if (mountedRef.current && Object.keys(pendingPatches[group]).length === 0) {
      setSaveStatus((prev) => ({ ...prev, [group]: "saved" }));
      if (resetTimers[group]) clearTimeout(resetTimers[group]);
      resetTimers[group] = setTimeout(() => {
        if (!mountedRef.current) return;
        setSaveStatus((prev) => (prev[group] === "saved" ? { ...prev, [group]: "idle" } : prev));
      }, 2200);
    }
  } catch (err) {
    hadError = true;
    pendingPatches[group] = { ...patch, ...pendingPatches[group] };
    if (mountedRef.current) {
      setSaveStatus((prev) => ({ ...prev, [group]: "error" }));
      setErrorBanner(err instanceof Error ? err.message : "Failed to save settings");
    }
  } finally {
    inFlight[group] = false;
  }
  return (
    !hadError &&
    (!mountedRef.current || !params.debounceTimers[group]) &&
    Object.keys(pendingPatches[group]).length > 0
  );
}

export function useAppSettingsEditor(setProviders: (providers: ProviderRow[]) => void) {
  const { setTheme, setLocale } = useApp();
  const [syncing, setSyncing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [appSettings, setAppSettings] = useState<AppSettingsValues>(DEFAULT_APP_SETTINGS);
  const [saveStatus, setSaveStatus] = useState<Record<SettingsSaveGroup, SaveIndicatorState>>({
    profile: "idle",
    study: "idle",
    chatDefaults: "idle",
    quickAi: "idle",
  });

  const debounceTimersRef = useRef<TimerMap>({});
  const resetStatusTimersRef = useRef<TimerMap>({});
  const pendingPatchRef = useRef<PendingPatchMap>({
    profile: {},
    study: {},
    chatDefaults: {},
    quickAi: {},
  });
  const inFlightRef = useRef<InFlightMap>({
    profile: false,
    study: false,
    chatDefaults: false,
    quickAi: false,
  });
  const mountedRef = useRef(true);
  const revision = useRef(0);
  const [loadFailed, setLoadFailed] = useState(false);

  const loadData = useCallback(
    async (syncBrowser = false) => {
      const request = ++revision.current;
      await fetchSettingsBundle({
        syncBrowser,
        isCurrent: () => revision.current === request,
        pendingPatches: pendingPatchRef.current,
        setTheme,
        setLocale,
        setProviders,
        setAppSettings,
        setLoading,
        setSyncing,
        setLoadFailed,
        setErrorBanner,
      });
    },
    [setLocale, setTheme, setProviders]
  );

  useEffect(() => {
    mountedRef.current = true;
    void loadData();
    const onExternalUpdate = (event: Event) => {
      if ((event as CustomEvent).detail?.patch) return;
      const busy =
        Object.values(inFlightRef.current).some(Boolean) ||
        Object.values(pendingPatchRef.current).some((patch) => Object.keys(patch).length > 0);
      if (!busy && mountedRef.current) void loadData();
    };
    window.addEventListener(AI_SETTINGS_UPDATED_EVENT, onExternalUpdate);
    const debounceTimers = debounceTimersRef.current;
    const resetTimers = resetStatusTimersRef.current;
    const pendingPatches = pendingPatchRef.current;
    const inFlight = inFlightRef.current;
    const onPageHide = () => flushPendingBeforeLeave(pendingPatches, inFlight);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      mountedRef.current = false;
      window.removeEventListener(AI_SETTINGS_UPDATED_EVENT, onExternalUpdate);
      Object.values(debounceTimers).forEach((id) => id && clearTimeout(id));
      Object.values(resetTimers).forEach((id) => id && clearTimeout(id));
      window.removeEventListener("pagehide", onPageHide);
      onPageHide();
    };
  }, [loadData]);

  const flushAppSettings = useCallback(async (group: SettingsSaveGroup) => {
    const shouldReflush = await flushGroupPatch({
      group,
      pendingPatches: pendingPatchRef.current,
      inFlight: inFlightRef.current,
      mountedRef,
      debounceTimers: debounceTimersRef.current,
      resetTimers: resetStatusTimersRef.current,
      setSaveStatus,
      setErrorBanner,
    });
    if (shouldReflush) void flushAppSettings(group);
  }, []);

  const updateAppField = useCallback(
    (
      group: SettingsSaveGroup,
      patch: Partial<AppSettingsValues>,
      options?: { immediate?: boolean }
    ) => {
      setAppSettings((prev) => ({ ...prev, ...patch }));
      pendingPatchRef.current[group] = { ...pendingPatchRef.current[group], ...patch };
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
        setErrorBanner(err instanceof Error ? err.message : "Failed to reset setting");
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
