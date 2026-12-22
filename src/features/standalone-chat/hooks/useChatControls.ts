import { useCallback } from "react";
import { sanitizeChatRuntimeOptions } from "@/features/chat";
import { emitAiSettingsUpdated, updateAppSettingsApi } from "@/features/settings";
import { patchStandaloneSessionApi } from "../api";
import type { StandaloneRuntimeOptions } from "../types";
import { defaultRuntimeOptionsFrom } from "./standalone-chat-utils";
import type { StandaloneChatState } from "./useStandaloneChatState";

export function useChatControls({
  runtimeTouchedRef, runtimeOptionsRef, setRuntimeOptions, activeSessionIdRef, setSessions,
  edits, setCustomSystemPrompt, activeSessionId, setSelectedAssistantId, assistants,
  setSelectedProviderId, appSettings, providerTouchedRef, compareMode, compareProviderId,
  providers, setCompareProviderId, setCompareMode, selectedProviderId, selectedAssistantId,
  runtimeOptions, customSystemPrompt, showToast, locale, setErrorMsg, setAppSettings,
  streaming, branchPendingRef, sendInFlightRef, viewEpochRef, setLoadingMessages, setRetryTurn,
  setMessages,
}: StandaloneChatState) {
  const handleUpdateRuntimeOptions = useCallback(
    (patch: Partial<StandaloneRuntimeOptions>) => {
      runtimeTouchedRef.current = true;
      const next = sanitizeChatRuntimeOptions({
        ...runtimeOptionsRef.current,
        ...patch,
      });
      runtimeOptionsRef.current = next;
      setRuntimeOptions(next);
      const sid = activeSessionIdRef.current;
      if (!sid) return;
      // Keep the in-memory session list authoritative for this client; a
      // later session switch must not resurrect the old tool toggles.
      setSessions((list) =>
        list.map((s) => (s.id === sid ? { ...s, settings: next } : s))
      );
      edits.queue(sid, { settings: next });
    },
    [
      activeSessionIdRef, edits, runtimeOptionsRef, runtimeTouchedRef, setRuntimeOptions,
      setSessions,
    ]
  );

  const handleUpdateCustomSystemPrompt = useCallback(
    (val: string) => {
      setCustomSystemPrompt(val);
      if (activeSessionId) {
        edits.queue(activeSessionId, { customSystemPrompt: val });
      }
    },
    [activeSessionId, edits, setCustomSystemPrompt]
  );

  const handleSelectAssistant = useCallback(
    (assistantId: string) => {
      setSelectedAssistantId(assistantId);
      runtimeTouchedRef.current = true;
      const asst = assistants.find((a) => a.id === assistantId);
      if (asst?.defaultProviderId) {
        setSelectedProviderId(asst.defaultProviderId);
      }
      const nextRuntime = sanitizeChatRuntimeOptions({
        ...defaultRuntimeOptionsFrom(appSettings),
        ...(asst?.defaultRuntime ?? {}),
      });
      runtimeOptionsRef.current = nextRuntime;
      setRuntimeOptions(nextRuntime);
      if (activeSessionId) {
        const changes = {
          assistantId,
          ...(asst?.defaultProviderId ? { providerId: asst.defaultProviderId } : {}),
          settings: nextRuntime,
        };
        setSessions((list) => list.map((s) => s.id === activeSessionId ? { ...s, ...changes } : s));
        edits.queue(activeSessionId, changes, 0);
      }
    },
    [
      activeSessionId, appSettings, assistants, edits, runtimeOptionsRef, runtimeTouchedRef,
      setRuntimeOptions, setSelectedAssistantId, setSelectedProviderId, setSessions,
    ]
  );

  const handleSelectProvider = useCallback(
    (providerId: string) => {
      providerTouchedRef.current = true;
      setSelectedProviderId(providerId);
      if (compareMode && providerId === compareProviderId) {
        const fallback = providers.find((p) => p.id !== providerId);
        if (fallback) {
          setCompareProviderId(fallback.id);
        } else {
          setCompareMode(false);
        }
      }
      if (activeSessionId) {
        setSessions((list) => list.map((s) => s.id === activeSessionId ? { ...s, providerId } : s));
        edits.queue(activeSessionId, { providerId }, 0);
      }
    },
    [
      providerTouchedRef, setSelectedProviderId, compareMode, compareProviderId, activeSessionId,
      providers, setCompareProviderId, setCompareMode, setSessions, edits,
    ]
  );

  const handleSaveControlsAsDefault = useCallback(async () => {
    try {
      await updateAppSettingsApi({
        chatDefaultProviderId: selectedProviderId,
        chatCompareProviderId: compareProviderId,
        chatDefaultAssistantId: selectedAssistantId,
        chatDefaultWebSearch: Boolean(runtimeOptions.webSearch),
        chatDefaultUrlContext: Boolean(runtimeOptions.urlContext),
        chatDefaultCodeExecution: Boolean(runtimeOptions.codeExecution),
        chatDefaultWorkspaceTools: Boolean(runtimeOptions.workspaceTools),
        chatDefaultReasoningEffort: runtimeOptions.reasoningEffort ?? "auto",
        ...(customSystemPrompt.trim()
          ? { chatGlobalSystemPrompt: customSystemPrompt.trim() }
          : {}),
      });
      emitAiSettingsUpdated();
      showToast(
        locale === "vi"
          ? "Đã lưu làm cài đặt AI mặc định (/settings)"
          : "Saved as default AI settings (/settings)"
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save defaults"
      );
    }
  }, [
    compareProviderId, customSystemPrompt, locale, runtimeOptions.codeExecution,
    runtimeOptions.reasoningEffort, runtimeOptions.urlContext, runtimeOptions.webSearch,
    runtimeOptions.workspaceTools, selectedAssistantId, selectedProviderId, setErrorMsg,
    showToast,
  ]);

  const handleSaveMemory = useCallback(
    async (content: string) => {
      const clean = content.trim().slice(0, 1200);
      if (!clean) return;
      const now = Date.now();
      const previous = appSettings.chatMemoryItems;
      const next = [
        ...previous,
        {
          id: `mem-${now}-${Math.random().toString(36).slice(2, 7)}`,
          content: clean,
          enabled: true,
          createdAt: now,
          updatedAt: now,
        },
      ].slice(-60);
      setAppSettings((prev) => ({ ...prev, chatMemoryItems: next }));
      try {
        await updateAppSettingsApi({ chatMemoryItems: next });
        emitAiSettingsUpdated();
        showToast(
          locale === "vi"
            ? "Đã thêm vào Bộ nhớ AI dùng chung"
            : "Added to shared AI Memory"
        );
      } catch (err) {
        setAppSettings((prev) => ({ ...prev, chatMemoryItems: previous }));
        setErrorMsg(
          err instanceof Error
            ? err.message
            : locale === "vi"
              ? "Không thể lưu bộ nhớ"
              : "Could not save memory"
        );
      }
    },
    [appSettings.chatMemoryItems, locale, setAppSettings, setErrorMsg, showToast]
  );

  const handleSwitchBranch = useCallback(
    async (targetMessageId: string) => {
      if (!activeSessionId || streaming || branchPendingRef.current || sendInFlightRef.current) return;
      const epoch = viewEpochRef.current;
      branchPendingRef.current = true;
      setLoadingMessages(true);
      setRetryTurn(null);
      setErrorMsg(null);
      try {
        const res = await patchStandaloneSessionApi({
          sessionId: activeSessionId,
          activeBranchMessageId: targetMessageId,
        });
        if (epoch === viewEpochRef.current && res.messages) setMessages(res.messages);
      } catch (err) {
        if (epoch === viewEpochRef.current) setErrorMsg(err instanceof Error ? err.message : String(err));
      } finally {
        if (epoch === viewEpochRef.current) {
          branchPendingRef.current = false;
          setLoadingMessages(false);
        }
      }
    },
    [
      activeSessionId, branchPendingRef, sendInFlightRef, setErrorMsg, setLoadingMessages,
      setMessages, setRetryTurn, streaming, viewEpochRef,
    ]
  );

  return {
    handleSelectProvider, handleUpdateRuntimeOptions, handleUpdateCustomSystemPrompt,
    handleSelectAssistant, handleSaveControlsAsDefault, handleSaveMemory, handleSwitchBranch,
  };
}
