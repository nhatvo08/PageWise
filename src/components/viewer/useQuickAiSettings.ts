"use client";

import { useEffect, useState } from "react";
import {
  AI_SETTINGS_UPDATED_EVENT,
  DEFAULT_QUICK_AI_SETTINGS,
  fetchAppSettingsApi,
  parseQuickAiSettings,
  type QuickAiSettings,
} from "@/features/settings";

function cloneDefaults(): QuickAiSettings {
  return {
    ...DEFAULT_QUICK_AI_SETTINGS,
    actionMaxTokens: { ...DEFAULT_QUICK_AI_SETTINGS.actionMaxTokens },
    visibleActions: { ...DEFAULT_QUICK_AI_SETTINGS.visibleActions },
  };
}

export function useQuickAiSettings(): QuickAiSettings {
  const [settings, setSettings] = useState<QuickAiSettings>(cloneDefaults);

  useEffect(() => {
    let active = true;
    const load = () => {
      void fetchAppSettingsApi()
        .then((raw) => {
          if (!active) return;
          setSettings(parseQuickAiSettings(raw.quickAiSettings));
        })
        .catch(() => {
          // keep current settings on transient errors
        });
    };
    load();
    const onUpdated = () => load();
    window.addEventListener(AI_SETTINGS_UPDATED_EVENT, onUpdated);
    return () => {
      active = false;
      window.removeEventListener(AI_SETTINGS_UPDATED_EVENT, onUpdated);
    };
  }, []);

  return settings;
}
