"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  sanitizeChatRuntimeOptions,
  usePluginCommands,
  type ChatAttachmentItem,
  type ChatMessageItem,
} from "@/features/chat";
import {
  AI_SETTINGS_UPDATED_EVENT,
  DEFAULT_APP_SETTINGS,
  emitAiSettingsUpdated,
  fetchAppSettingsApi,
  fetchProvidersApi,
  parseAppSettingsRecord,
  updateAppSettingsApi,
  type AppSettingsValues,
  type ProviderRow,
  type SaveIndicatorState,
} from "@/features/settings";
import {
  createStandaloneSessionApi,
  fetchAssistantsApi,
  fetchProjectsApi,
  fetchRunningSessionIdsApi,
  fetchSessionDetailApi,
  fetchStandaloneSessionsWithStatusApi,
  patchStandaloneSessionApi,
  prepareCompareTurnApi,
  StandaloneChatApiError,
  stopStandaloneSessionApi,
  uploadChatAttachmentApi,
} from "../api";
import {
  matchStandaloneSlashCommand,
  resolveEffectiveSlashCommands,
} from "../presets";
import type {
  ChatAssistantItem,
  ChatProjectItem,
  StandaloneActiveRunSummary,
  StandaloneMessageItem,
  StandaloneRuntimeOptions,
  StandaloneSessionItem,
  WorkspaceRefItem,
} from "../types";
import {
  defaultRuntimeOptionsFrom,
  persistActiveSessionLocation,
  readStoredActiveSessionId,
} from "./standalone-chat-utils";
import { translations } from "@/lib/i18n/translations";
import { receiveReply } from "./receive-reply";
import { useStandaloneCrudActions } from "./useStandaloneCrudActions";

export function useStandaloneChat(args: {
  locale: "vi" | "en";
  initialSessionId?: string | null;
  startNew?: boolean;
  syncLocation?: boolean;
}) {
  const { locale, initialSessionId, startNew = false, syncLocation = true } = args;

  const [providers, setProviders] = useState<ProviderRow[]>([]);
  const [appSettings, setAppSettings] =
    useState<AppSettingsValues>(DEFAULT_APP_SETTINGS);
  const [projects, setProjects] = useState<ChatProjectItem[]>([]);
  const [assistants, setAssistants] = useState<ChatAssistantItem[]>([]);
  const [sessions, setSessions] = useState<StandaloneSessionItem[]>([]);
  const [sidebarScope, setSidebarScope] = useState<"standalone" | "document">(
    "standalone"
  );
  const [activeProjectFilter, setActiveProjectFilter] = useState<string | null>(
    null
  );
  const [searchQuery, setSearchQuery] = useState("");

  const [activeSessionId, setActiveSessionId] = useState<string | null>(
    initialSessionId ?? null
  );
  const [activeSessionDetail, setActiveSessionDetail] =
    useState<StandaloneSessionItem | null>(null);
  const [messages, setMessages] = useState<StandaloneMessageItem[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(Boolean(initialSessionId));
  const [retryTurn, setRetryTurn] = useState<{
    text: string;
    regenerate?: boolean;
    editMessageId?: string;
  } | null>(null);

  const [selectedProviderId, setSelectedProviderId] = useState<string>("");
  const [compareMode, setCompareMode] = useState(false);
  const [compareProviderId, setCompareProviderId] = useState<string>("");
  const [selectedAssistantId, setSelectedAssistantId] =
    useState<string>("general");

  const [runtimeOptions, setRuntimeOptions] =
    useState<StandaloneRuntimeOptions>(() =>
      defaultRuntimeOptionsFrom(DEFAULT_APP_SETTINGS)
    );
  const [customSystemPrompt, setCustomSystemPrompt] = useState("");
  const [workspaceRefs, setWorkspaceRefs] = useState<WorkspaceRefItem[]>([]);
  const [attachments, setAttachments] = useState<ChatAttachmentItem[]>([]);
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [uploadingAttachments, setUploadingAttachments] = useState(false);

  const [input, setInput] = useState("");
  const [runningSessionIds, setRunningSessionIds] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [settingsSaveStatus, setSettingsSaveStatus] =
    useState<SaveIndicatorState>("idle");

  const streaming = Boolean(
    activeSessionId && runningSessionIds.includes(activeSessionId)
  );

  const activeSessionIdRef = useRef<string | null>(activeSessionId);
  activeSessionIdRef.current = activeSessionId;
  const syncedMetaSessionIdRef = useRef<string | null>(null);
  const viewStreamControllersRef = useRef<AbortController[]>([]);
  const sendInFlightRef = useRef(false);
  const listRequestRef = useRef(0);
  const creatingRef = useRef<Promise<string> | null>(null);
  const branchPendingRef = useRef(false);
  const stopPendingRef = useRef(false);
  const messagesRef = useRef<StandaloneMessageItem[]>([]);
  messagesRef.current = messages;
  const viewEpochRef = useRef(0);
  const uploadCountRef = useRef(0);
  const providerTouchedRef = useRef(false);
  const settingsSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const pendingSettingsPatchRef = useRef<Partial<AppSettingsValues>>({});
  const runtimeTouchedRef = useRef(false);
  const runtimeOptionsRef = useRef(runtimeOptions);
  runtimeOptionsRef.current = runtimeOptions;

  const detachViewStreams = useCallback(() => {
    for (const ctrl of viewStreamControllersRef.current) {
      ctrl.abort();
    }
    viewStreamControllersRef.current = [];
  }, []);

  const resetView = useCallback(() => {
    detachViewStreams();
    viewEpochRef.current += 1;
    creatingRef.current = null;
    sendInFlightRef.current = false;
    branchPendingRef.current = false;
    stopPendingRef.current = false;
    setRetryTurn(null);
    setLoadingMessages(false);
    setInput("");
    uploadCountRef.current = 0;
    setUploadingAttachments(false);
    providerTouchedRef.current = false;
    runtimeTouchedRef.current = false;
  }, [detachViewStreams]);

  const markSessionRunning = useCallback(
    (sessionId: string, isRunning: boolean) => {
      setRunningSessionIds((prev) => {
        const exists = prev.includes(sessionId);
        if (isRunning && !exists) return [...prev, sessionId];
        if (!isRunning && exists) return prev.filter((id) => id !== sessionId);
        return prev;
      });
    },
    []
  );

  useEffect(() => {
    return () => {
      detachViewStreams();
    };
  }, [detachViewStreams]);

  const showToast = useCallback((msg: string) => {
    setStatusToast(msg);
    setTimeout(() => {
      setStatusToast((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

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
  }, [locale]);

  const refreshSessions = useCallback(
    async (override?: {
      scope?: "standalone" | "document";
      projectId?: string | null;
      search?: string;
    }) => {
      const request = ++listRequestRef.current;
      const result =
        await fetchStandaloneSessionsWithStatusApi({
          scope: override?.scope ?? sidebarScope,
          projectId:
            override?.projectId !== undefined
              ? override.projectId
              : activeProjectFilter,
          search:
            override?.search !== undefined ? override.search : searchQuery,
        }).catch(() => null);
      if (!result || request !== listRequestRef.current) return [];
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
    },
    [activeProjectFilter, searchQuery, sidebarScope]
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
    return () => clearTimeout(timer);
  }, [refreshSessions, searchQuery]);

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

  const pluginCommands = usePluginCommands("standalone");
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
      const epoch = viewEpochRef.current;
      const latest = await fetchRunningSessionIdsApi().catch(() => null);
      if (!latest || cancelled || epoch !== viewEpochRef.current) return;
      const sid = activeSessionIdRef.current;
      const local = sendInFlightRef.current || stopPendingRef.current || viewStreamControllersRef.current.length > 0;
      if (local && sid && !latest.includes(sid)) latest.push(sid);
      const finished = runningSessionIds.filter((id) => !latest.includes(id));
      if (finished.length || latest.length !== runningSessionIds.length) {
        if (sid && finished.includes(sid) && !local && !branchPendingRef.current) {
          const detail = await fetchSessionDetailApi(sid).catch(() => null);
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
  }, [runningSessionIds, refreshSessions]);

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
  }, [activeSession, activeSessionId, appSettings, loadingMessages, providers]);

  const attachToActiveRuns = useCallback(
    async (
      sessionId: string,
      activeRuns: StandaloneActiveRunSummary[],
      baseMessages: StandaloneMessageItem[]
    ) => {
      if (activeRuns.length === 0) return;
      if (activeSessionIdRef.current !== sessionId) return;

      markSessionRunning(sessionId, true);

      const isCompare = activeRuns.some((r) => Boolean(r.compareGroupId));

      if (isCompare) {
        const compareGroupId = activeRuns.find((r) => r.compareGroupId)
          ?.compareGroupId;
        const runA = activeRuns.find((r) => r.compareSlot === "A");
        const runB = activeRuns.find((r) => r.compareSlot === "B");

        const existingGroupIdx = baseMessages.findIndex(
          (m) =>
            m.role === "assistant" && m.meta?.compareGroupId === compareGroupId
        );

        const buildSlotPlaceholder = (
          run: StandaloneActiveRunSummary | undefined,
          slot: "A" | "B",
          existingSibling?: ChatMessageItem
        ): ChatMessageItem => {
          if (existingSibling && !run) return existingSibling;
          return {
            id: run?.assistantId ?? existingSibling?.id ?? `temp-${slot}-${Date.now()}`,
            role: "assistant",
            content: "",
            citations: [],
            parts: [],
            meta: {
              providerId: run?.providerId ?? existingSibling?.meta?.providerId,
              providerName:
                run?.providerName ?? existingSibling?.meta?.providerName,
              model: run?.model ?? existingSibling?.meta?.model,
              compareGroupId,
              compareSlot: slot,
            },
            parentMessageId:
              run?.userMessageId ?? existingSibling?.parentMessageId,
            branchIndex: slot === "B" ? 1 : 0,
          };
        };

        const existingSiblings =
          existingGroupIdx >= 0
            ? baseMessages[existingGroupIdx].compareSiblings ?? [
                baseMessages[existingGroupIdx],
              ]
            : [];
        const existingA = existingSiblings.find(
          (s) => (s.meta?.compareSlot ?? "A") === "A"
        );
        const existingB = existingSiblings.find(
          (s) => s.meta?.compareSlot === "B"
        );
        const slotA = buildSlotPlaceholder(runA, "A", existingA);
        const slotB = buildSlotPlaceholder(runB, "B", existingB);
        const mergedCompareMsg: StandaloneMessageItem = {
          ...slotA,
          compareSiblings: [slotA, slotB],
        };

        const nextBase =
          existingGroupIdx >= 0
            ? baseMessages.map((m, idx) =>
                idx === existingGroupIdx ? mergedCompareMsg : m
              )
            : [...baseMessages, mergedCompareMsg];
        setMessages(nextBase);

        const controllers: AbortController[] = [];
        const reconnectSlot = async (run: StandaloneActiveRunSummary) => {
          const ctrl = new AbortController();
          controllers.push(ctrl);
          const res = await fetch(
            `/api/chat/stream?runId=${encodeURIComponent(run.runId)}`,
            { signal: ctrl.signal }
          );
          const result = await receiveReply(res, {
            assistantId: run.assistantId,
            groupId: compareGroupId,
            slot: run.compareSlot ?? "A",
          }, { locale, signal: ctrl.signal, setMessages });
          if (result.error) throw new Error(result.error);
        };

        viewStreamControllersRef.current = controllers;
        const results = await Promise.allSettled(
          activeRuns.map((r) => reconnectSlot(r))
        );
        if (controllers.some((ctrl) => ctrl.signal.aborted)) return;
        const failed = results.find((result) => result.status === "rejected");
        if (failed) setErrorMsg(String(failed.reason));
        const refreshed = await fetchSessionDetailApi(sessionId).catch(() => null);
        if (controllers.some((ctrl) => ctrl.signal.aborted)) return;
        setMessages(refreshed?.messages ?? baseMessages);
        viewStreamControllersRef.current = [];
        markSessionRunning(sessionId, false);
        await refreshSessions();
        return;
      }

      // Single-model active run reconnect
      const run = activeRuns[0];
      // Rebuild this assistant from the buffered run events. If onFinish has
      // already persisted a partial/final message, appending the replay on top
      // of it would duplicate text, tool traces and approval cards.
      setMessages([
        ...baseMessages.filter((m) => m.id !== run.assistantId),
        {
          id: run.assistantId,
          role: "assistant",
          content: "",
          citations: [],
          parts: [],
          meta: {
            providerId: run.providerId,
            providerName: run.providerName,
            model: run.model,
          },
          parentMessageId: run.userMessageId,
        },
      ]);

      const ctrl = new AbortController();
      viewStreamControllersRef.current = [ctrl];
      try {
        const res = await fetch(
          `/api/chat/stream?runId=${encodeURIComponent(run.runId)}`,
          { signal: ctrl.signal }
        );
        const result = await receiveReply(res, { assistantId: run.assistantId }, {
          locale, signal: ctrl.signal, setMessages,
        });
        if (result.error && !ctrl.signal.aborted) setErrorMsg(result.error);
      } catch (err) {
        if (ctrl.signal.aborted) return;
        setErrorMsg(err instanceof Error ? err.message : String(err));
      }
      const refreshed = await fetchSessionDetailApi(sessionId).catch(() => null);
      if (ctrl.signal.aborted) return;
      if (refreshed) setMessages(refreshed.messages);
      else setMessages((prev) => prev.filter((msg) =>
        msg.id !== run.assistantId || msg.content || msg.parts?.length
      ));
      viewStreamControllersRef.current = [];
      markSessionRunning(sessionId, false);
      await refreshSessions();
    },
    [locale, markSessionRunning, refreshSessions]
  );

  const selectSession = useCallback(
    async (sessionId: string | null) => {
      resetView();
      const epoch = viewEpochRef.current;
      setActiveSessionId(sessionId);
      activeSessionIdRef.current = sessionId;
      syncedMetaSessionIdRef.current = null;
      persistActiveSessionLocation(sessionId, syncLocation);
      setErrorMsg(null);
      setMessages([]);
      setWorkspaceRefs([]);
      setAttachments([]);
      setAttachedImage(null);
      if (!sessionId) {
        setActiveSessionDetail(null);
        setCustomSystemPrompt("");
        setSelectedAssistantId(appSettings.chatDefaultAssistantId || "general");
        setRuntimeOptions({
          webSearch: appSettings.chatDefaultWebSearch,
          urlContext: appSettings.chatDefaultUrlContext,
          codeExecution: appSettings.chatDefaultCodeExecution,
          workspaceTools: appSettings.chatDefaultWorkspaceTools,
          reasoningEffort: appSettings.chatDefaultReasoningEffort,
        });
        return;
      }
      setLoadingMessages(true);
      let loadedMsgs: StandaloneMessageItem[] = [];
      let activeRuns: StandaloneActiveRunSummary[] = [];
      try {
        const detail = await fetchSessionDetailApi(sessionId);
        if (viewEpochRef.current !== epoch) return;
        loadedMsgs = detail.messages;
        activeRuns = detail.activeRuns;
        if (detail.session) {
          setActiveSessionDetail(detail.session);
        }
        setMessages(loadedMsgs);
        const found = detail.session ?? sessions.find((s) => s.id === sessionId);
        if (found) {
          syncedMetaSessionIdRef.current = providers.length ? sessionId : null;
          setRuntimeOptions({
            ...defaultRuntimeOptionsFrom(appSettings),
            ...(found.settings ?? {}),
          });
          setCustomSystemPrompt(found.customSystemPrompt ?? "");
          setSelectedAssistantId(found.assistantId || appSettings.chatDefaultAssistantId || "general");
          if (
            found.providerId &&
            providers.some((p) => p.id === found.providerId)
          ) {
            setSelectedProviderId(found.providerId);
          }
        }
      } catch (err) {
        if (viewEpochRef.current === epoch) {
          if (
            err instanceof StandaloneChatApiError &&
            err.status === 404
          ) {
            // Session was deleted; gracefully reset to a new chat.
            setActiveSessionId(null);
            setActiveSessionDetail(null);
            activeSessionIdRef.current = null;
            persistActiveSessionLocation(null, syncLocation);
            setMessages([]);
          } else {
            setErrorMsg(
              err instanceof Error
                ? err.message
                : locale === "vi"
                  ? "Không tải được cuộc trò chuyện"
                  : "Could not load the conversation"
            );
          }
        }
        return;
      } finally {
        if (viewEpochRef.current === epoch) setLoadingMessages(false);
      }

      if (activeRuns.length > 0 && activeSessionIdRef.current === sessionId) {
        void attachToActiveRuns(sessionId, activeRuns, loadedMsgs);
      }
    },
    [
      appSettings,
      attachToActiveRuns,
      resetView,
      locale,
      providers,
      sessions,
      syncLocation,
    ]
  );

  const didRestoreRef = useRef(false);
  useEffect(() => {
    if (didRestoreRef.current) return;
    didRestoreRef.current = true;
    if (startNew) {
      if (syncLocation && typeof window !== "undefined") {
        persistActiveSessionLocation(null, true);
        window.history.replaceState(window.history.state, "", "/chat");
      }
      return;
    }
    const restoredId = initialSessionId || readStoredActiveSessionId();
    if (restoredId) {
      void selectSession(restoredId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSessionId, startNew]);

  const startNewChat = useCallback(
    (opts?: { projectId?: string | null; assistantId?: string }) => {
      resetView();
      setActiveSessionId(null);
      setActiveSessionDetail(null);
      activeSessionIdRef.current = null;
      syncedMetaSessionIdRef.current = null;
      persistActiveSessionLocation(null, syncLocation);
      setMessages([]);
      setErrorMsg(null);
      setWorkspaceRefs([]);
      setAttachments([]);
      setAttachedImage(null);
      if (opts?.projectId !== undefined) {
        setActiveProjectFilter(opts.projectId);
      }
      const nextAsstId =
        opts?.assistantId ?? appSettings.chatDefaultAssistantId ?? "general";
      setSelectedAssistantId(nextAsstId);
      const asst = assistants.find((a) => a.id === nextAsstId);
      setRuntimeOptions({
        webSearch: appSettings.chatDefaultWebSearch,
        urlContext: appSettings.chatDefaultUrlContext,
        codeExecution: appSettings.chatDefaultCodeExecution,
        workspaceTools: appSettings.chatDefaultWorkspaceTools,
        reasoningEffort: appSettings.chatDefaultReasoningEffort,
        ...(asst?.defaultRuntime ?? {}),
      });
      setCustomSystemPrompt("");
    },
    [appSettings, assistants, resetView, syncLocation]
  );

  const createSession = useCallback(
    async (overrideRuntime?: StandaloneRuntimeOptions): Promise<string> => {
      if (activeSessionIdRef.current) return activeSessionIdRef.current;
      const sanitizedSettings = sanitizeChatRuntimeOptions(
        overrideRuntime ?? runtimeOptions
      );
      const activeProject = activeProjectFilter
        ? projects.find((p) => p.id === activeProjectFilter)
        : null;
      const activeAssistant = assistants.find(
        (a) => a.id === selectedAssistantId
      );
      const providerId =
        (providerTouchedRef.current || compareMode) && selectedProviderId
          ? selectedProviderId
          : activeProject?.defaultProviderId ??
            activeAssistant?.defaultProviderId ??
            selectedProviderId ??
            null;
      const epoch = viewEpochRef.current;
      const created = await createStandaloneSessionApi({
        projectId: activeProjectFilter,
        assistantId: selectedAssistantId,
        providerId,
        customSystemPrompt,
        settings: sanitizedSettings,
        locale,
      });
      if (epoch !== viewEpochRef.current) throw new DOMException("Session changed", "AbortError");
      setActiveSessionId(created.id);
      setActiveSessionDetail(created);
      activeSessionIdRef.current = created.id;
      syncedMetaSessionIdRef.current = created.id;
      persistActiveSessionLocation(created.id, syncLocation);
      setSessions((prev) => [created, ...prev]);
      if (created.providerId) setSelectedProviderId(created.providerId);
      return created.id;
    },
    [
      activeProjectFilter,
      assistants,
      compareMode,
      customSystemPrompt,
      locale,
      projects,
      runtimeOptions,
      selectedAssistantId,
      selectedProviderId,
      syncLocation,
    ]
  );

  const ensureSession = useCallback((overrideRuntime?: StandaloneRuntimeOptions) => {
    if (activeSessionIdRef.current) return Promise.resolve(activeSessionIdRef.current);
    if (!creatingRef.current) {
      const pending = createSession(overrideRuntime).finally(() => {
        if (creatingRef.current === pending) creatingRef.current = null;
      });
      creatingRef.current = pending;
    }
    return creatingRef.current;
  }, [createSession]);

  const handleStop = useCallback(async () => {
    const sid = activeSessionIdRef.current;
    if (!sid || stopPendingRef.current) return;
    const epoch = viewEpochRef.current;
    stopPendingRef.current = true;
    detachViewStreams();
    try {
      await stopStandaloneSessionApi(sid);
      const detail = await fetchSessionDetailApi(sid);
      if (epoch === viewEpochRef.current) setMessages(detail.messages);
    } catch (err) {
      if (epoch === viewEpochRef.current) {
        setErrorMsg(err instanceof Error ? err.message : translations[locale].chatStopFailed);
      }
    } finally {
      if (epoch === viewEpochRef.current) {
        stopPendingRef.current = false;
        markSessionRunning(sid, false);
        await refreshSessions();
      }
    }
  }, [detachViewStreams, locale, markSessionRunning, refreshSessions]);

  const handleUploadFiles = useCallback(async (files: File[]) => {
    if (files.length === 0) return;
    const remainingSlots = Math.max(0, 6 - attachments.length);
    if (remainingSlots === 0) return;
    const uploadEpoch = viewEpochRef.current;
    uploadCountRef.current += 1;
    setUploadingAttachments(true);
    setErrorMsg(null);
    const uploaded: ChatAttachmentItem[] = [];
    let uploadError: string | null = null;
    try {
      for (const file of files.slice(0, remainingSlots)) {
        try {
          const item = await uploadChatAttachmentApi(file);
          uploaded.push(item);
        } catch (err) {
          uploadError =
            err instanceof Error ? err.message : "Upload failed";
          break;
        }
      }
    } finally {
      if (uploadEpoch === viewEpochRef.current) {
        if (uploaded.length > 0) {
          setAttachments((prev) => [...prev, ...uploaded].slice(0, 6));
        }
        if (uploadError) setErrorMsg(uploadError);
        uploadCountRef.current = Math.max(0, uploadCountRef.current - 1);
        if (uploadCountRef.current === 0) setUploadingAttachments(false);
      }
    }
  }, [attachments.length]);

  const sendMessageImpl = useCallback(
    async (
      rawText: string,
      opts?: {
        regenerate?: boolean;
        editMessageId?: string;
        onChunk?: () => void;
      }
    ) => {
      const hasComposerContext =
        attachments.length > 0 ||
        Boolean(attachedImage) ||
        workspaceRefs.length > 0;
      const trimmed =
        rawText.trim() ||
        (!opts?.regenerate && hasComposerContext
          ? locale === "vi"
            ? "Hãy phân tích và sử dụng ngữ cảnh/tệp đính kèm này để trả lời câu hỏi của tôi."
            : "Analyze and use the attached context/file(s) to answer my question."
          : "");
      if (!trimmed && !opts?.regenerate) return;
      if (streaming || loadingMessages || uploadCountRef.current || branchPendingRef.current || stopPendingRef.current) return;
      const epoch = viewEpochRef.current;
      setRetryTurn(null);
      if (
        compareMode &&
        selectedProviderId &&
        compareProviderId &&
        selectedProviderId === compareProviderId &&
        !opts?.regenerate &&
        !opts?.editMessageId
      ) {
        setErrorMsg(
          locale === "vi"
            ? "Hai model so sánh đang trùng nhau. Hãy chọn model B khác model A."
            : "Both comparison slots use the same model. Pick a different Model B."
        );
        return;
      }

      const messagesSnapshot = messagesRef.current;
      const draftSnapshot = input || rawText;
      const attachmentsSnapshot = [...attachments];
      const imageSnapshot = attachedImage;
      setErrorMsg(null);

      // Apply slash command expansion if present
      let messageToSend = trimmed;
      let effectiveRuntime = sanitizeChatRuntimeOptions({ ...runtimeOptions });
      if (!opts?.regenerate && !opts?.editMessageId) {
        const matched = matchStandaloneSlashCommand(
          trimmed,
          effectiveSlashCommands
        );
        if (matched) {
          messageToSend = matched.cmd.buildPrompt(matched.arg, locale);
          if (matched.cmd.runtimePatch) {
            effectiveRuntime = sanitizeChatRuntimeOptions({
              ...effectiveRuntime,
              ...matched.cmd.runtimePatch,
            });
          }
        }
      }

      const newSession = !activeSessionIdRef.current;
      const retry = { text: rawText, regenerate: opts?.regenerate, editMessageId: opts?.editMessageId };
      let sessionId: string;
      try {
        // Slash-command runtime toggles apply to this turn only; do not bake
        // them into a new session's persisted defaults.
        sessionId = await ensureSession();
        if (epoch !== viewEpochRef.current) return;
      } catch (err) {
        if (epoch !== viewEpochRef.current) return;
        setRetryTurn(retry);
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to initialize chat session"
        );
        return;
      }

      const normalTurn = !opts?.regenerate && !opts?.editMessageId;
      const currentAttachments = normalTurn ? attachments : [];
      const currentImage = normalTurn ? attachedImage : null;
      const currentRefs = normalTurn ? workspaceRefs : [];
      const restoreComposerDraft = () => {
        if (epoch !== viewEpochRef.current) return;
        setRetryTurn(retry);
        if (!normalTurn) return;
        setInput((prev) => (prev.trim() ? prev : draftSnapshot));
        setAttachments((prev) => (prev.length > 0 ? prev : attachmentsSnapshot));
        setAttachedImage((prev) => prev ?? imageSnapshot);
      };

      if (!opts?.regenerate && !opts?.editMessageId) {
        setInput((value) => value === input ? "" : value);
        setAttachments([]);
        setAttachedImage(null);
      }

      markSessionRunning(sessionId, true);

      // ─── Compare Mode (2 parallel streams) ─────────────────────────────
      if (
        compareMode &&
        !opts?.regenerate &&
        !opts?.editMessageId &&
        selectedProviderId &&
        compareProviderId &&
        selectedProviderId !== compareProviderId
      ) {
        const ctrlA = new AbortController();
        const ctrlB = new AbortController();
        viewStreamControllersRef.current = [ctrlA, ctrlB];
        let detached = false;
        let comparePrepared = false;
        try {
          const prep = await prepareCompareTurnApi({
            sessionId,
            message: messageToSend,
            attachments: currentAttachments,
            imageDataUrl: currentImage || undefined,
            locale,
          });
          comparePrepared = true;
          ctrlA.signal.throwIfAborted();

          const tempAId = `temp-a-${Date.now()}`;
          const tempBId = `temp-b-${Date.now()}`;
          const userMsg: StandaloneMessageItem = {
            id: prep.userMessageId,
            role: "user",
            content: messageToSend,
            imageDataUrl: currentImage,
            attachments: currentAttachments,
            citations: [],
          };
          const msgA: ChatMessageItem = {
            id: tempAId,
            role: "assistant",
            content: "",
            citations: [],
            parts: [],
            meta: {
              providerId: selectedProviderId,
              providerName: activeProvider?.name,
              model: activeProvider?.model,
              compareGroupId: prep.compareGroupId,
              compareSlot: "A",
            },
            parentMessageId: prep.userMessageId,
            branchIndex: 0,
          };
          const msgB: ChatMessageItem = {
            id: tempBId,
            role: "assistant",
            content: "",
            citations: [],
            parts: [],
            meta: {
              providerId: compareProviderId,
              providerName: compareProvider?.name,
              model: compareProvider?.model,
              compareGroupId: prep.compareGroupId,
              compareSlot: "B",
            },
            parentMessageId: prep.userMessageId,
            branchIndex: 1,
          };

          if (activeSessionIdRef.current === sessionId) {
            setMessages((prev) => [
              ...prev,
              userMsg,
              { ...msgA, compareSiblings: [msgA, msgB] },
            ]);
          }

          const runSlot = async (
            slot: "A" | "B",
            providerId: string,
            signal: AbortSignal
          ) => {
            const res = await fetch("/api/chat/stream", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal,
              body: JSON.stringify({
                sessionId,
                message: messageToSend,
                providerId,
                locale,
                runtimeOptions: effectiveRuntime,
                customSystemPrompt,
                workspaceRefs: currentRefs,
                attachments: currentAttachments,
                imageDataUrl: currentImage || undefined,
                compareGroupId: prep.compareGroupId,
                compareSlot: slot,
                existingUserMessageId: prep.userMessageId,
              }),
            });
            const result = await receiveReply(res, {
              assistantId: slot === "A" ? tempAId : tempBId,
              slot,
              groupId: prep.compareGroupId,
            }, { locale, signal, setMessages, onChunk: opts?.onChunk });
            if (result.error) throw new Error(`${slot}: ${result.error}`);
          };

          const results = await Promise.allSettled([
            runSlot("A", selectedProviderId, ctrlA.signal),
            runSlot("B", compareProviderId, ctrlB.signal),
          ]);
          detached = ctrlA.signal.aborted || ctrlB.signal.aborted;
          if (detached) return;
          const errors = results.flatMap((result) =>
            result.status === "rejected" ? [String(result.reason)] : []
          );
          if (errors.length) setErrorMsg(errors.join(" | "));
          const detail = await fetchSessionDetailApi(sessionId).catch(() => null);
          if (ctrlA.signal.aborted || ctrlB.signal.aborted) return;
          if (detail) setMessages(detail.messages);
          if (errors.length === 2 && !detail?.messages.some((m) => m.id === prep.userMessageId)) {
            if (!detail) setMessages(messagesSnapshot);
            restoreComposerDraft();
          }
          await refreshSessions();
        } catch (err) {
          if (ctrlA.signal.aborted) {
            detached = true;
          } else {
            markSessionRunning(sessionId, false);
            if (activeSessionIdRef.current === sessionId) {
              if (!comparePrepared) {
                setMessages(messagesSnapshot);
                restoreComposerDraft();
              }
              setErrorMsg(err instanceof Error ? err.message : String(err));
            }
          }
        } finally {
          if (
            viewStreamControllersRef.current[0] === ctrlA &&
            viewStreamControllersRef.current[1] === ctrlB
          ) {
            viewStreamControllersRef.current = [];
          }
          if (!detached && !ctrlA.signal.aborted) {
            markSessionRunning(sessionId, false);
          }
        }
        return;
      }

      // ─── Standard Single-Model Stream ──────────────────────────────────
      const ctrl = new AbortController();
      viewStreamControllersRef.current = [ctrl];
      const tempUserId = `temp-u-${Date.now()}`;
      const tempAssistantId = `temp-a-${Date.now()}`;

      if (activeSessionIdRef.current === sessionId) {
        if (opts?.regenerate) {
          setMessages((prev) => {
            const copy = [...prev];
            if (copy[copy.length - 1]?.role === "assistant") copy.pop();
            copy.push({
              id: tempAssistantId,
              role: "assistant",
              content: "",
              citations: [],
              parts: [],
              meta: {
                providerName: activeProvider?.name,
                model: activeProvider?.model,
              },
            });
            return copy;
          });
        } else if (opts?.editMessageId) {
          setMessages((prev) => {
            const idx = prev.findIndex((m) => m.id === opts.editMessageId);
            const base = idx >= 0 ? prev.slice(0, idx) : prev;
            return [
              ...base,
              {
                id: tempUserId,
                role: "user",
                content: messageToSend,
                imageDataUrl: prev[idx]?.imageDataUrl,
                attachments: prev[idx]?.attachments,
                citations: [],
              },
              {
                id: tempAssistantId,
                role: "assistant",
                content: "",
                citations: [],
                parts: [],
              },
            ];
          });
        } else {
          setMessages((prev) => [
            ...prev,
            {
              id: tempUserId,
              role: "user",
              content: messageToSend,
              imageDataUrl: currentImage,
              attachments: currentAttachments,
              citations: [],
            },
            {
              id: tempAssistantId,
              role: "assistant",
              content: "",
              citations: [],
              parts: [],
              meta: {
                providerName: activeProvider?.name,
                model: activeProvider?.model,
              },
            },
          ]);
        }
      }

      let detached = false;
      let responseAccepted = false;
      try {
        const res = await fetch("/api/chat/stream", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ctrl.signal,
          body: JSON.stringify({
            sessionId,
            message: messageToSend || "Continue",
            providerId: newSession ? undefined : selectedProviderId || undefined,
            locale,
            runtimeOptions: effectiveRuntime,
            customSystemPrompt,
            workspaceRefs: currentRefs,
            attachments: currentAttachments,
            imageDataUrl: currentImage || undefined,
            regenerate: opts?.regenerate ?? false,
            editMessageId: opts?.editMessageId,
          }),
        });
        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(errData.error || `HTTP ${res.status}`);
        }
        responseAccepted = true;

        const reply = await receiveReply(res, {
          assistantId: tempAssistantId,
          userId: tempUserId,
        }, { locale, signal: ctrl.signal, setMessages, onChunk: opts?.onChunk });
        if (ctrl.signal.aborted) return;
        if (reply.error) setErrorMsg(reply.error);
        const detail = await fetchSessionDetailApi(sessionId).catch(() => null);
        if (ctrl.signal.aborted) return;
        if (detail && !detail.activeRuns.length) setMessages(detail.messages);
        if (detail?.activeRuns.length && reply.error) {
          viewStreamControllersRef.current = [];
          detached = true;
          void attachToActiveRuns(sessionId, detail.activeRuns, detail.messages);
          return;
        }
        if (!reply.visible && !detail?.activeRuns.length &&
            !detail?.messages.some((msg) => msg.id === reply.messageId)) {
          if (!detail) setMessages(messagesSnapshot);
          restoreComposerDraft();
        }
        await refreshSessions();
      } catch (err) {
        if (ctrl.signal.aborted) {
          // Locally detached (user switched sessions); server continues running
          detached = true;
        } else {
          markSessionRunning(sessionId, false);
          if (activeSessionIdRef.current === sessionId) {
            if (!responseAccepted) {
              setMessages(messagesSnapshot);
              restoreComposerDraft();
            }
            setErrorMsg(err instanceof Error ? err.message : String(err));
          }
        }
      } finally {
        if (
          viewStreamControllersRef.current.length === 1 &&
          viewStreamControllersRef.current[0] === ctrl
        ) {
          viewStreamControllersRef.current = [];
        }
        if (!detached && !ctrl.signal.aborted) {
          markSessionRunning(sessionId, false);
        }
      }
    },
    [
      activeProvider,
      attachToActiveRuns,
      attachedImage,
      attachments,
      compareMode,
      compareProvider,
      compareProviderId,
      customSystemPrompt,
      effectiveSlashCommands,
      ensureSession,
      input,
      loadingMessages,
      locale,
      markSessionRunning,
      refreshSessions,
      runtimeOptions,
      selectedProviderId,
      streaming,
      workspaceRefs,
    ]
  );

  const sendMessage = useCallback(
    async (
      rawText: string,
      opts?: {
        regenerate?: boolean;
        editMessageId?: string;
        onChunk?: () => void;
      }
    ) => {
      // A synchronous lock closes the window before React state reflects
      // `streaming` (notably while a brand-new session is being created).
      if (sendInFlightRef.current) return;
      const epoch = viewEpochRef.current;
      sendInFlightRef.current = true;
      try {
        await sendMessageImpl(rawText, opts);
      } finally {
        if (epoch === viewEpochRef.current) sendInFlightRef.current = false;
      }
    },
    [sendMessageImpl]
  );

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
      void patchStandaloneSessionApi({
        sessionId: sid,
        settings: next,
      })
        .then((res) => {
          setSessions((list) =>
            list.map((s) => (s.id === sid ? res.session : s))
          );
        })
        .catch((err) => {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : "Failed to save chat tool settings"
          );
        });
    },
    []
  );

  const handleUpdateCustomSystemPrompt = useCallback(
    (val: string) => {
      setCustomSystemPrompt(val);
      if (activeSessionId) {
        void patchStandaloneSessionApi({
          sessionId: activeSessionId,
          customSystemPrompt: val,
        }).catch(() => {});
      }
    },
    [activeSessionId]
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
      setRuntimeOptions(nextRuntime);
      if (activeSessionId) {
        void patchStandaloneSessionApi({
          sessionId: activeSessionId,
          assistantId,
          ...(asst?.defaultProviderId
            ? { providerId: asst.defaultProviderId }
            : {}),
          settings: nextRuntime,
        })
          .then(() => refreshSessions())
          .catch(() => {});
      }
    },
    [activeSessionId, appSettings, assistants, refreshSessions]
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
        void patchStandaloneSessionApi({
          sessionId: activeSessionId,
          providerId,
        })
          .then(() => refreshSessions())
          .catch(() => {});
      }
    },
    [
      activeSessionId,
      compareMode,
      compareProviderId,
      providers,
      refreshSessions,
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
    compareProviderId,
    customSystemPrompt,
    locale,
    runtimeOptions,
    selectedAssistantId,
    selectedProviderId,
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
    [appSettings.chatMemoryItems, locale, showToast]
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
    [activeSessionId, streaming]
  );

  const {
    handleRenameSession,
    handleTogglePinSession,
    handleMoveSessionToProject,
    handleDeleteSession,
    handleSaveProject,
    handleDeleteProject,
    handleSaveAssistant,
    handleDeleteAssistant,
    exportActiveSessionMarkdown,
    handleDeleteProvider,
    handleCloneProvider,
    handleSetDefaultProvider,
    handleBulkDeleteSessions,
    handleExportAllChats,
  } = useStandaloneCrudActions({
    locale,
    activeSessionId,
    activeSession,
    activeProjectFilter,
    selectedAssistantId,
    messages,
    setActiveProjectFilter,
    setSelectedAssistantId,
    setSelectedProviderId,
    refreshConfig,
    refreshSessions,
    startNewChat,
    showToast,
  });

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
  }, []);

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
    [flushSettingsPatch]
  );

  return {
    providers,
    appSettings,
    settingsSaveStatus,
    updateChatSettings,
    effectiveSlashCommands,
    skills,
    refreshSkills,
    projects,
    assistants,
    sessions,
    sidebarScope,
    setSidebarScope,
    activeProjectFilter,
    setActiveProjectFilter,
    searchQuery,
    setSearchQuery,
    activeSessionId,
    activeSession,
    messages,
    loadingMessages,
    selectedProviderId,
    setSelectedProviderId,
    handleSelectProvider,
    activeProvider,
    compareMode,
    setCompareMode,
    compareProviderId,
    setCompareProviderId,
    compareProvider,
    selectedAssistantId,
    activeAssistant,
    runtimeOptions,
    customSystemPrompt,
    workspaceRefs,
    setWorkspaceRefs,
    attachments,
    setAttachments,
    attachedImage,
    setAttachedImage,
    uploadingAttachments,
    input,
    setInput,
    streaming,
    runningSessionIds,
    errorMsg,
    setErrorMsg,
    statusToast,
    refreshConfig,
    refreshSessions,
    selectSession,
    startNewChat,
    ensureSession,
    sendMessage,
    retryFailedTurn: retryTurn && !loadingMessages && !streaming &&
      (retryTurn.regenerate || retryTurn.editMessageId || input === retryTurn.text)
      ? (onChunk?: () => void) => sendMessage(retryTurn.text, { ...retryTurn, onChunk })
      : null,
    handleStop,
    handleUploadFiles,
    handleUpdateRuntimeOptions,
    handleUpdateCustomSystemPrompt,
    handleSelectAssistant,
    handleSaveControlsAsDefault,
    handleSaveMemory,
    handleSwitchBranch,
    handleRenameSession,
    handleTogglePinSession,
    handleMoveSessionToProject,
    handleDeleteSession,
    handleSaveProject,
    handleDeleteProject,
    handleSaveAssistant,
    handleDeleteAssistant,
    handleDeleteProvider,
    handleCloneProvider,
    handleSetDefaultProvider,
    handleBulkDeleteSessions,
    handleExportAllChats,
    exportActiveSessionMarkdown,
  };
}
