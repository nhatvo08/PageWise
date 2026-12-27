import { useCallback } from "react";
import { sanitizeChatRuntimeOptions } from "@/features/chat";
import { emitAiSettingsUpdated, updateAppSettingsApi } from "@/features/settings";
import { patchStandaloneSessionApi } from "../api";
import type { StandaloneRuntimeOptions } from "../types";
import { defaultRuntimeOptionsFrom } from "./standalone-chat-utils";
import type { StandaloneChatState } from "./useStandaloneChatState";

async function saveControlsAsDefaultAction(params: {
  selectedProviderId: string;
  compareProviderId: string;
  selectedAssistantId: string;
  runtimeOptions: StandaloneRuntimeOptions;
  customSystemPrompt: string;
  locale: StandaloneChatState["locale"];
  showToast: StandaloneChatState["showToast"];
  setErrorMsg: StandaloneChatState["setErrorMsg"];
}) {
  try {
    await updateAppSettingsApi({
      chatDefaultProviderId: params.selectedProviderId,
      chatCompareProviderId: params.compareProviderId,
      chatDefaultAssistantId: params.selectedAssistantId,
      chatDefaultWebSearch: Boolean(params.runtimeOptions.webSearch),
      chatDefaultUrlContext: Boolean(params.runtimeOptions.urlContext),
      chatDefaultCodeExecution: Boolean(params.runtimeOptions.codeExecution),
      chatDefaultWorkspaceTools: Boolean(params.runtimeOptions.workspaceTools),
      chatDefaultReasoningEffort: params.runtimeOptions.reasoningEffort ?? "auto",
      ...(params.customSystemPrompt.trim()
        ? { chatGlobalSystemPrompt: params.customSystemPrompt.trim() }
        : {}),
    });
    emitAiSettingsUpdated();
    params.showToast(
      params.locale === "vi"
        ? "Đã lưu làm cài đặt AI mặc định (/settings)"
        : "Saved as default AI settings (/settings)"
    );
  } catch (err) {
    params.setErrorMsg(
      err instanceof Error ? err.message : "Failed to save defaults"
    );
  }
}

async function saveMemoryAction(params: {
  content: string;
  previous: StandaloneChatState["appSettings"]["chatMemoryItems"];
  locale: StandaloneChatState["locale"];
  setAppSettings: StandaloneChatState["setAppSettings"];
  showToast: StandaloneChatState["showToast"];
  setErrorMsg: StandaloneChatState["setErrorMsg"];
}) {
  const clean = params.content.trim().slice(0, 1200);
  if (!clean) return;
  const now = Date.now();
  const next = [
    ...params.previous,
    {
      id: `mem-${now}-${Math.random().toString(36).slice(2, 7)}`,
      content: clean,
      enabled: true,
      createdAt: now,
      updatedAt: now,
    },
  ].slice(-60);
  params.setAppSettings((prev) => ({ ...prev, chatMemoryItems: next }));
  try {
    await updateAppSettingsApi({ chatMemoryItems: next });
    emitAiSettingsUpdated();
    params.showToast(
      params.locale === "vi"
        ? "Đã thêm vào Bộ nhớ AI dùng chung"
        : "Added to shared AI Memory"
    );
  } catch (err) {
    params.setAppSettings((prev) => ({ ...prev, chatMemoryItems: params.previous }));
    params.setErrorMsg(
      err instanceof Error
        ? err.message
        : params.locale === "vi"
          ? "Không thể lưu bộ nhớ"
          : "Could not save memory"
    );
  }
}

async function switchBranchAction(params: {
  activeSessionId: string;
  targetMessageId: string;
  branchPendingRef: StandaloneChatState["branchPendingRef"];
  viewEpochRef: StandaloneChatState["viewEpochRef"];
  setLoadingMessages: StandaloneChatState["setLoadingMessages"];
  setRetryTurn: StandaloneChatState["setRetryTurn"];
  setErrorMsg: StandaloneChatState["setErrorMsg"];
  setMessages: StandaloneChatState["setMessages"];
}) {
  const epoch = params.viewEpochRef.current;
  params.branchPendingRef.current = true;
  params.setLoadingMessages(true);
  params.setRetryTurn(null);
  params.setErrorMsg(null);
  try {
    const res = await patchStandaloneSessionApi({
      sessionId: params.activeSessionId,
      activeBranchMessageId: params.targetMessageId,
    });
    if (epoch === params.viewEpochRef.current && res.messages) {
      params.setMessages(res.messages);
    }
  } catch (err) {
    if (epoch === params.viewEpochRef.current) {
      params.setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  } finally {
    if (epoch === params.viewEpochRef.current) {
      params.branchPendingRef.current = false;
      params.setLoadingMessages(false);
    }
  }
}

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
      const next = sanitizeChatRuntimeOptions({ ...runtimeOptionsRef.current, ...patch });
      runtimeOptionsRef.current = next;
      setRuntimeOptions(next);
      const sid = activeSessionIdRef.current;
      if (!sid) return;
      // Keep the in-memory session list authoritative for this client; a
      // later session switch must not resurrect the old tool toggles.
      setSessions((list) => list.map((s) => (s.id === sid ? { ...s, settings: next } : s)));
      edits.queue(sid, { settings: next });
    },
    [activeSessionIdRef, edits, runtimeOptionsRef, runtimeTouchedRef, setRuntimeOptions, setSessions]
  );

  const handleUpdateCustomSystemPrompt = useCallback(
    (val: string) => {
      setCustomSystemPrompt(val);
      if (activeSessionId) edits.queue(activeSessionId, { customSystemPrompt: val });
    },
    [activeSessionId, edits, setCustomSystemPrompt]
  );

  const handleSelectAssistant = useCallback(
    (assistantId: string) => {
      setSelectedAssistantId(assistantId);
      runtimeTouchedRef.current = true;
      const asst = assistants.find((a) => a.id === assistantId);
      if (asst?.defaultProviderId) setSelectedProviderId(asst.defaultProviderId);
      const nextRuntime = sanitizeChatRuntimeOptions({
        ...defaultRuntimeOptionsFrom(appSettings),
        ...(asst?.defaultRuntime ?? {}),
      });
      runtimeOptionsRef.current = nextRuntime;
      setRuntimeOptions(nextRuntime);
      if (!activeSessionId) return;
      const changes = {
        assistantId,
        ...(asst?.defaultProviderId ? { providerId: asst.defaultProviderId } : {}),
        settings: nextRuntime,
      };
      setSessions((list) => list.map((s) => (s.id === activeSessionId ? { ...s, ...changes } : s)));
      edits.queue(activeSessionId, changes, 0);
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
        if (fallback) setCompareProviderId(fallback.id);
        else setCompareMode(false);
      }
      if (!activeSessionId) return;
      setSessions((list) => list.map((s) => (s.id === activeSessionId ? { ...s, providerId } : s)));
      edits.queue(activeSessionId, { providerId }, 0);
    },
    [
      providerTouchedRef, setSelectedProviderId, compareMode, compareProviderId, activeSessionId,
      providers, setCompareProviderId, setCompareMode, setSessions, edits,
    ]
  );

  const handleSaveControlsAsDefault = useCallback(
    () =>
      saveControlsAsDefaultAction({
        selectedProviderId, compareProviderId, selectedAssistantId, runtimeOptions,
        customSystemPrompt, locale, showToast, setErrorMsg,
      }),
    [
      compareProviderId, customSystemPrompt, locale, runtimeOptions, selectedAssistantId,
      selectedProviderId, setErrorMsg, showToast,
    ]
  );

  const handleSaveMemory = useCallback(
    (content: string) =>
      saveMemoryAction({
        content, previous: appSettings.chatMemoryItems, locale, setAppSettings, showToast,
        setErrorMsg,
      }),
    [appSettings.chatMemoryItems, locale, setAppSettings, setErrorMsg, showToast]
  );

  const handleSwitchBranch = useCallback(
    async (targetMessageId: string) => {
      if (!activeSessionId || streaming || branchPendingRef.current || sendInFlightRef.current) {
        return;
      }
      await switchBranchAction({
        activeSessionId, targetMessageId, branchPendingRef, viewEpochRef, setLoadingMessages,
        setRetryTurn, setErrorMsg, setMessages,
      });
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
