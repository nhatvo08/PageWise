import { useCallback, useEffect, useMemo, useState } from "react";
import { usePluginCommands } from "@/features/chat";
import { fetchRunningSessionIdsApi, fetchSessionDetailApi } from "../api";
import { resolveEffectiveSlashCommands } from "../presets";
import type { StandaloneRuntimeOptions, StandaloneSessionItem } from "../types";
import { defaultRuntimeOptionsFrom } from "./standalone-chat-utils";
import { useChatConfiguration } from "./useChatConfiguration";
import type { StandaloneChatState } from "./useStandaloneChatState";

interface UseChatSkillsArgs {
  activeSession: StandaloneSessionItem | null;
  refreshSessions: ReturnType<typeof useChatConfiguration>["refreshSessions"];
}

export function useChatSkills(
  {
    activeProjectFilter, selectedAssistantId, appSettings, runningSessionIds, viewEpochRef,
    activeSessionIdRef, sendInFlightRef, stopPendingRef, viewStreamControllersRef,
    branchPendingRef, setMessages, setRunningSessionIds, activeSessionId,
    syncedMetaSessionIdRef, loadingMessages, providers, setRuntimeOptions,
    setCustomSystemPrompt, setSelectedAssistantId, setSelectedProviderId,
  }: StandaloneChatState,
  { activeSession, refreshSessions }: UseChatSkillsArgs
) {
  const [skills, setSkills] = useState<
    Array<{
      id: string;
      slug: string;
      name: string;
      description: string;
      enabled: boolean;
      toolPresets?: Partial<StandaloneRuntimeOptions>;
    }>
  >([]);

  const refreshSkills = useCallback(async () => {
    try {
      const res = await fetch("/api/chat/skills?includeDisabled=0");
      if (!res.ok) return;
      const data = (await res.json()) as {
        skills?: Array<{
          id: string;
          slug: string;
          name: string;
          description: string;
          enabled: boolean;
          toolPresets?: Partial<StandaloneRuntimeOptions>;
        }>;
      };
      if (Array.isArray(data.skills)) setSkills(data.skills);
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    void refreshSkills();
  }, [refreshSkills]);

  const pluginCommands = usePluginCommands("standalone", activeSession?.projectId ?? activeProjectFilter, selectedAssistantId);
  const effectiveSlashCommands = useMemo(
    () =>
      resolveEffectiveSlashCommands(
        appSettings.chatCustomSlashCommands,
        appSettings.chatDisabledSlashCommands,
        skills,
        pluginCommands
      ),
    [
      appSettings.chatCustomSlashCommands,
      appSettings.chatDisabledSlashCommands,
      skills,
      pluginCommands,
    ]
  );

  // A background poll must not unlock an active stream while its POST is being prepared.
  useEffect(() => {
    if (!runningSessionIds.length) return;
    let cancelled = false;
    const timer = setInterval(async () => {
      if (typeof document !== "undefined" && document.hidden) return;
      const sid = activeSessionIdRef.current;
      const local = sendInFlightRef.current || stopPendingRef.current || viewStreamControllersRef.current.length > 0;
      // If the only running session is actively streaming locally via SSE, no need to poll server
      if (local && sid && runningSessionIds.length === 1 && runningSessionIds[0] === sid) return;
      const epoch = viewEpochRef.current;
      const latest = await fetchRunningSessionIdsApi().catch(() => null);
      if (!latest || cancelled || epoch !== viewEpochRef.current) return;
      const currentSid = activeSessionIdRef.current;
      const currentLocal = sendInFlightRef.current || stopPendingRef.current || viewStreamControllersRef.current.length > 0;
      if (currentLocal && currentSid && !latest.includes(currentSid)) latest.push(currentSid);
      const finished = runningSessionIds.filter((id) => !latest.includes(id));
      if (finished.length || latest.length !== runningSessionIds.length) {
        if (currentSid && finished.includes(currentSid) && !currentLocal && !branchPendingRef.current) {
          const detail = await fetchSessionDetailApi(currentSid).catch(() => null);
          if (cancelled || epoch !== viewEpochRef.current || sendInFlightRef.current) return;
          if (detail && !detail.activeRuns.length) setMessages(detail.messages);
        }
        setRunningSessionIds(latest);
        if (finished.length) void refreshSessions();
      }
    }, 2500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [
    runningSessionIds, refreshSessions, viewEpochRef, activeSessionIdRef, sendInFlightRef,
    stopPendingRef, viewStreamControllersRef, branchPendingRef, setRunningSessionIds,
    setMessages,
  ]);

  // When sessions list finishes loading after mount, hydrate settings for the restored session
  useEffect(() => {
    if (!activeSessionId || !activeSession) return;
    if (syncedMetaSessionIdRef.current === activeSessionId) return;
    // Wait for the provider list before applying a session's saved provider;
    // otherwise a restored conversation silently keeps the previous model.
    if (loadingMessages || providers.length === 0) return;
    syncedMetaSessionIdRef.current = activeSessionId;
    setRuntimeOptions({
      ...defaultRuntimeOptionsFrom(appSettings),
      ...(activeSession.settings ?? {}),
    });
    setCustomSystemPrompt(activeSession.customSystemPrompt ?? "");
    if (activeSession.assistantId) {
      setSelectedAssistantId(activeSession.assistantId);
    }
    if (
      activeSession.providerId &&
      providers.some((p) => p.id === activeSession.providerId)
    ) {
      setSelectedProviderId(activeSession.providerId);
    }
  }, [
    activeSession, activeSessionId, appSettings, loadingMessages, providers,
    setCustomSystemPrompt, setRuntimeOptions, setSelectedAssistantId, setSelectedProviderId,
    syncedMetaSessionIdRef,
  ]);

  return { effectiveSlashCommands, skills, refreshSkills };
}
