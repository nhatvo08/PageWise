import { useCallback } from "react";
import {
  emitAiSettingsUpdated, updateAppSettingsApi, type AppSettingsValues,
} from "@/features/settings";
import type { StandaloneChatState } from "./useStandaloneChatState";

export function useChatSettings({
  pendingSettingsPatchRef, setSettingsSaveStatus, setErrorMsg, setAppSettings,
  settingsSaveTimerRef,
}: StandaloneChatState) {
  const flushSettingsPatch = useCallback(async () => {
    const patch = { ...pendingSettingsPatchRef.current };
    pendingSettingsPatchRef.current = {};
    if (Object.keys(patch).length === 0) return;
    setSettingsSaveStatus("saving");
    try {
      await updateAppSettingsApi(patch);
      emitAiSettingsUpdated();
      setSettingsSaveStatus("saved");
    } catch (err) {
      setSettingsSaveStatus("error");
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save chat settings"
      );
    }
  }, [pendingSettingsPatchRef, setErrorMsg, setSettingsSaveStatus]);

  const updateChatSettings = useCallback(
    (
      patch: Partial<AppSettingsValues>,
      options?: { immediate?: boolean }
    ) => {
      setAppSettings((prev) => ({ ...prev, ...patch }));
      pendingSettingsPatchRef.current = {
        ...pendingSettingsPatchRef.current,
        ...patch,
      };
      if (settingsSaveTimerRef.current) {
        clearTimeout(settingsSaveTimerRef.current);
        settingsSaveTimerRef.current = null;
      }
      if (options?.immediate) {
        void flushSettingsPatch();
      } else {
        setSettingsSaveStatus("saving");
        settingsSaveTimerRef.current = setTimeout(() => {
          settingsSaveTimerRef.current = null;
          void flushSettingsPatch();
        }, 450);
      }
    },
    [
      flushSettingsPatch, pendingSettingsPatchRef, setAppSettings, setSettingsSaveStatus,
      settingsSaveTimerRef,
    ]
  );

  return { updateChatSettings };
}
