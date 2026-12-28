"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AI_SETTINGS_UPDATED_EVENT,
  emitAiSettingsUpdated,
  fetchProvidersApi,
  updateAppSettingsApi,
  usePreferences,
} from "@/features/settings";

let cachedHasProvider: boolean | null = null;
let cachedAt = 0;
const PROVIDER_CACHE_TTL_MS = 60_000;

export function useStudyFocusMode() {
  const { selfStudyFocusMode } = usePreferences();
  const [hasConfiguredAiProvider, setHasConfiguredAiProvider] = useState<boolean>(
    cachedHasProvider ?? true
  );

  const refreshProviderPresence = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && cachedHasProvider !== null && now - cachedAt < PROVIDER_CACHE_TTL_MS) {
      setHasConfiguredAiProvider(cachedHasProvider);
      return;
    }
    try {
      const providers = await fetchProvidersApi();
      const hasAny = Array.isArray(providers) && providers.length > 0;
      cachedHasProvider = hasAny;
      cachedAt = Date.now();
      setHasConfiguredAiProvider(hasAny);
    } catch {
      // Keep last known value when offline or request fails transiently.
    }
  }, []);

  useEffect(() => {
    void refreshProviderPresence(false);
    const onSettingsUpdate = () => {
      void refreshProviderPresence(true);
    };
    window.addEventListener(AI_SETTINGS_UPDATED_EVENT, onSettingsUpdate);
    return () => {
      window.removeEventListener(AI_SETTINGS_UPDATED_EVENT, onSettingsUpdate);
    };
  }, [refreshProviderPresence]);

  const setFocusMode = useCallback(async (enabled: boolean) => {
    emitAiSettingsUpdated({ selfStudyFocusMode: enabled });
    try {
      await updateAppSettingsApi({ selfStudyFocusMode: enabled });
    } catch {
      // Optimistic local state still applies cleanly.
    }
  }, []);

  const toggleFocusMode = useCallback(async () => {
    await setFocusMode(!selfStudyFocusMode);
  }, [selfStudyFocusMode, setFocusMode]);

  const isAiOffMode = selfStudyFocusMode || !hasConfiguredAiProvider;

  return {
    isAiOffMode,
    selfStudyFocusMode,
    hasConfiguredAiProvider,
    setFocusMode,
    toggleFocusMode,
  };
}
