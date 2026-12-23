import { useCallback, useEffect, useMemo } from "react";
import {
  AI_SETTINGS_UPDATED_EVENT, fetchAppSettingsApi, fetchProvidersApi, parseAppSettingsRecord,
  type ProviderRow,
} from "@/features/settings";
import {
  fetchAssistantsApi, fetchProjectsApi, fetchStandaloneSessionsWithStatusApi,
} from "../api";
import type { ChatAssistantItem, ChatProjectItem } from "../types";
import { defaultRuntimeOptionsFrom } from "./standalone-chat-utils";
import { useEventCallback } from "@/shared/useEventCallback";
import type { StandaloneChatState } from "./useStandaloneChatState";

export function useChatConfiguration({
  locale, setProviders, setAppSettings, activeSessionIdRef, runtimeTouchedRef,
  setSelectedAssistantId, setRuntimeOptions, setProjects, setAssistants, setSelectedProviderId,
  setCompareProviderId, cancelListRequest, listRequestRef, sidebarScope, activeProjectFilter,
  searchQuery, setSessions, setRunningSessionIds, sendInFlightRef, stopPendingRef,
  viewStreamControllersRef, sessions, activeSessionId, activeSessionDetail, providers,
  selectedProviderId, compareProviderId, assistants, selectedAssistantId,
}: StandaloneChatState) {
  const refreshConfig = useCallback(async () => {
    const [provList, rawSettings, projList, asstList] = await Promise.all([
      fetchProvidersApi().catch(() => [] as ProviderRow[]),
      fetchAppSettingsApi().catch(() => ({}) as Record<string, string>),
      fetchProjectsApi().catch(() => [] as ChatProjectItem[]),
      fetchAssistantsApi(locale).catch(() => [] as ChatAssistantItem[]),
    ]);
    const parsedSettings = parseAppSettingsRecord(rawSettings);
    setProviders(provList);
    setAppSettings(parsedSettings);
    if (!activeSessionIdRef.current && !runtimeTouchedRef.current) {
      const assistant = asstList.find((a) => a.id === parsedSettings.chatDefaultAssistantId);
      setSelectedAssistantId(assistant?.id ?? "general");
      setRuntimeOptions({
        ...defaultRuntimeOptionsFrom(parsedSettings),
        ...(assistant?.defaultRuntime ?? {}),
      });
    }
    setProjects(projList);
    setAssistants(asstList);

    const defaultPrimary =
      provList.find((p) => p.id === parsedSettings.aiTaskRouting.standaloneChat?.providerId)?.id ||
      provList.find((p) => p.id === parsedSettings.chatDefaultProviderId)?.id ||
      provList.find((p) => p.isDefaultChat)?.id ||
      provList[0]?.id ||
      "";
    setSelectedProviderId((prev) =>
      prev && provList.some((p) => p.id === prev) ? prev : defaultPrimary
    );

    const defaultSecondary =
      provList.find((p) => p.id === parsedSettings.chatCompareProviderId)?.id ||
      provList.find((p) => p.id !== defaultPrimary)?.id ||
      defaultPrimary;
    setCompareProviderId((prev) =>
      prev && provList.some((p) => p.id === prev) ? prev : defaultSecondary
    );
  }, [
    activeSessionIdRef, locale, runtimeTouchedRef, setAppSettings, setAssistants,
    setCompareProviderId, setProjects, setProviders, setRuntimeOptions, setSelectedAssistantId,
    setSelectedProviderId,
  ]);

  const refreshSessions = useEventCallback(
    async (override?: {
      scope?: "standalone" | "document";
      projectId?: string | null;
      search?: string;
    }) => {
      cancelListRequest();
      const request = new AbortController();
      listRequestRef.current = request;
      const result =
        await fetchStandaloneSessionsWithStatusApi({
          signal: request.signal,
          scope: override?.scope ?? sidebarScope,
          projectId:
            override?.projectId !== undefined
              ? override.projectId
              : activeProjectFilter,
          search:
            override?.search !== undefined ? override.search : searchQuery,
        }).catch(() => null);
      if (!result || request.signal.aborted) return [];
      const { sessions: list, runningSessionIds: running } = result;
      setSessions(list);
      setRunningSessionIds((prev) => {
        if ((!sendInFlightRef.current && !stopPendingRef.current && !viewStreamControllersRef.current.length) ||
            !activeSessionIdRef.current) {
          return running;
        }
        const activeId = activeSessionIdRef.current;
        if (prev.includes(activeId) && !running.includes(activeId)) {
          return [...running, activeId];
        }
        return running;
      });
      return list;
    }
  );

  useEffect(() => {
    void refreshConfig();
    const onExternal = () => {
      void refreshConfig();
    };
    window.addEventListener(AI_SETTINGS_UPDATED_EVENT, onExternal);
    return () =>
      window.removeEventListener(AI_SETTINGS_UPDATED_EVENT, onExternal);
  }, [refreshConfig]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void refreshSessions();
    }, searchQuery ? 200 : 0);
    return () => {
      clearTimeout(timer);
      cancelListRequest();
    };
  }, [refreshSessions, searchQuery, activeProjectFilter, sidebarScope, cancelListRequest]);

  const activeSession = useMemo(
    () =>
      sessions.find((s) => s.id === activeSessionId) ??
      (activeSessionDetail && activeSessionDetail.id === activeSessionId
        ? activeSessionDetail
        : null),
    [sessions, activeSessionId, activeSessionDetail]
  );

  const activeProvider = useMemo(
    () => providers.find((p) => p.id === selectedProviderId) ?? providers[0] ?? null,
    [providers, selectedProviderId]
  );

  const compareProvider = useMemo(
    () => providers.find((p) => p.id === compareProviderId) ?? providers[0] ?? null,
    [providers, compareProviderId]
  );

  const activeAssistant = useMemo(
    () =>
      assistants.find((a) => a.id === selectedAssistantId) ??
      assistants[0] ??
      null,
    [assistants, selectedAssistantId]
  );

  return {
    activeSession, refreshSessions, activeProvider, compareProvider, refreshConfig,
    activeAssistant,
  };
}
