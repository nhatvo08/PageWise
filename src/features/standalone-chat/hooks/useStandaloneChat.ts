"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  consumeChatEventStream,
  sanitizeChatRuntimeOptions,
  type ChatAttachmentItem,
  type ChatMessageItem,
  type ChatMessagePart,
  type ChatStreamEvent,
} from "@/features/chat";
import {
  AI_SETTINGS_UPDATED_EVENT,
  DEFAULT_APP_SETTINGS,
  cloneProviderApi,
  deleteProviderApi,
  emitAiSettingsUpdated,
  fetchAppSettingsApi,
  fetchProvidersApi,
  parseAppSettingsRecord,
  patchProviderRoleApi,
  updateAppSettingsApi,
  type AppSettingsValues,
  type ProviderRow,
  type SaveIndicatorState,
} from "@/features/settings";
import {
  bulkDeleteStandaloneSessionsApi,
  createStandaloneSessionApi,
  deleteAssistantApi,
  deleteProjectApi,
  deleteStandaloneSessionApi,
  fetchAssistantsApi,
  fetchProjectsApi,
  fetchRunningSessionIdsApi,
  fetchSessionDetailApi,
  fetchStandaloneChatDataApi,
  fetchStandaloneSessionsWithStatusApi,
  patchStandaloneSessionApi,
  prepareCompareTurnApi,
  saveAssistantApi,
  saveProjectApi,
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

const ACTIVE_SESSION_STORAGE_KEY = "pw_standalone_active_session_v1";

function defaultRuntimeOptionsFrom(
  settings: Pick<
    AppSettingsValues,
    | "chatDefaultWebSearch"
    | "chatDefaultUrlContext"
    | "chatDefaultCodeExecution"
    | "chatDefaultWorkspaceTools"
    | "chatDefaultReasoningEffort"
  >
): StandaloneRuntimeOptions {
  return {
    webSearch: settings.chatDefaultWebSearch,
    urlContext: settings.chatDefaultUrlContext,
    codeExecution: settings.chatDefaultCodeExecution,
    workspaceTools: settings.chatDefaultWorkspaceTools,
    reasoningEffort: settings.chatDefaultReasoningEffort,
  };
}

function persistActiveSessionLocation(
  sessionId: string | null,
  syncUrl = true
): void {
  if (typeof window === "undefined") return;
  try {
    if (sessionId) {
      window.localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, sessionId);
    } else {
      window.localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota / privacy mode errors
  }
  if (!syncUrl) return;
  try {
    const url = new URL(window.location.href);
    if (sessionId) {
      url.searchParams.set("session", sessionId);
    } else {
      url.searchParams.delete("session");
    }
    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(window.history.state, "", nextUrl);
  } catch {
    // ignore history errors
  }
}

function readStoredActiveSessionId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const saved = window.localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY);
    return saved && saved.trim() ? saved.trim() : null;
  } catch {
    return null;
  }
}

function applyStreamEventToMessage(
  msg: ChatMessageItem,
  ev: ChatStreamEvent
): ChatMessageItem {
  if (ev.type === "text-delta") {
    return { ...msg, content: msg.content + ev.text };
  }
  if (ev.type === "reasoning-delta") {
    const parts = [...(msg.parts ?? [])];
    const last = parts[parts.length - 1];
    if (last && last.type === "reasoning") {
      parts[parts.length - 1] = { ...last, text: last.text + ev.text };
    } else {
      parts.push({ type: "reasoning", text: ev.text });
    }
    return { ...msg, parts };
  }
  if (ev.type === "tool-call") {
    if (
      (msg.parts ?? []).some(
        (p) => p.type === "tool-invocation" && p.id === ev.id
      )
    ) {
      return msg;
    }
    const parts: ChatMessagePart[] = [
      ...(msg.parts ?? []),
      {
        type: "tool-invocation",
        id: ev.id,
        toolName: ev.toolName,
        label: ev.label,
        args: ev.args,
        status: "running",
      },
    ];
    return { ...msg, parts };
  }
  if (ev.type === "tool-result") {
    const parts = (msg.parts ?? []).map((p) =>
      p.type === "tool-invocation" && p.id === ev.id
        ? {
            ...p,
            summary: ev.summary,
            status: ev.status,
            durationMs: ev.durationMs,
          }
        : p
    );
    return { ...msg, parts };
  }
  if (ev.type === "code-exec") {
    if (
      (msg.parts ?? []).some(
        (p) => p.type === "code-execution" && p.id === ev.part.id
      )
    ) {
      return msg;
    }
    return { ...msg, parts: [...(msg.parts ?? []), ev.part] };
  }
  if (ev.type === "source") {
    const parts = [...(msg.parts ?? [])];
    const existingIdx = parts.findIndex((p) => p.type === "sources");
    if (existingIdx >= 0 && parts[existingIdx].type === "sources") {
      const existing = parts[existingIdx];
      if (!existing.sources.some((s) => s.url === ev.source.url)) {
        parts[existingIdx] = {
          ...existing,
          sources: [...existing.sources, ev.source],
        };
      }
    } else {
      parts.push({ type: "sources", sources: [ev.source] });
    }
    return { ...msg, parts };
  }
  if (ev.type === "action-card") {
    if (
      (msg.parts ?? []).some(
        (p) => p.type === "action-card" && p.id === ev.part.id
      )
    ) {
      return msg;
    }
    return { ...msg, parts: [...(msg.parts ?? []), ev.part] };
  }
  if (ev.type === "usage" || ev.type === "done") {
    return { ...msg, meta: { ...(msg.meta ?? {}), ...ev.meta } };
  }
  if (ev.type === "meta") {
    return {
      ...msg,
      id: ev.messageId || msg.id,
      meta: {
        ...(msg.meta ?? {}),
        model: ev.model,
        providerName: ev.providerName,
      },
    };
  }
  return msg;
}

export function useStandaloneChat(args: {
  locale: "vi" | "en";
  initialSessionId?: string | null;
  syncLocation?: boolean;
}) {
  const { locale, initialSessionId, syncLocation = true } = args;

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
  const [loadingMessages, setLoadingMessages] = useState(false);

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
  const messagesRef = useRef<StandaloneMessageItem[]>([]);
  messagesRef.current = messages;
  const uploadEpochRef = useRef(0);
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
      setRuntimeOptions(defaultRuntimeOptionsFrom(parsedSettings));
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
      const { sessions: list, runningSessionIds: running } =
        await fetchStandaloneSessionsWithStatusApi({
          scope: override?.scope ?? sidebarScope,
          projectId:
            override?.projectId !== undefined
              ? override.projectId
              : activeProjectFilter,
          search:
            override?.search !== undefined ? override.search : searchQuery,
        }).catch(() => ({
          sessions: [] as StandaloneSessionItem[],
          runningSessionIds: [] as string[],
        }));
      setSessions(list);
      setRunningSessionIds((prev) => {
        if (!sendInFlightRef.current || !activeSessionIdRef.current) {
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

  const effectiveSlashCommands = useMemo(
    () =>
      resolveEffectiveSlashCommands(
        appSettings.chatCustomSlashCommands,
        appSettings.chatDisabledSlashCommands
      ),
    [appSettings.chatCustomSlashCommands, appSettings.chatDisabledSlashCommands]
  );

  // Poll background running sessions so sidebar spinners clear when off-screen runs finish
  const hasBackgroundRunning = useMemo(
    () => runningSessionIds.some((id) => id !== activeSessionId),
    [runningSessionIds, activeSessionId]
  );

  useEffect(() => {
    if (!hasBackgroundRunning) return;
    const timer = setInterval(() => {
      void fetchRunningSessionIdsApi().then((latest) => {
        setRunningSessionIds((prev) => {
          const prevSet = new Set(prev);
          const nextSet = new Set(latest);
          const someFinished = prev.some((id) => !nextSet.has(id));
          const changed =
            prevSet.size !== nextSet.size ||
            prev.some((id) => !nextSet.has(id));
          if (someFinished) {
            void refreshSessions();
          }
          return changed ? latest : prev;
        });
      });
    }, 2500);
    return () => clearInterval(timer);
  }, [hasBackgroundRunning, refreshSessions]);

  // When sessions list finishes loading after mount, hydrate settings for the restored session
  useEffect(() => {
    if (!activeSessionId || !activeSession) return;
    if (syncedMetaSessionIdRef.current === activeSessionId) return;
    // Wait for the provider list before applying a session's saved provider;
    // otherwise a restored conversation silently keeps the previous model.
    if (activeSession.providerId && providers.length === 0) return;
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
  }, [activeSession, activeSessionId, appSettings, providers]);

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
          if (!res.ok) return;
          const slot: "A" | "B" = run.compareSlot === "B" ? "B" : "A";
          await consumeChatEventStream(res, (ev) => {
            if (activeSessionIdRef.current !== sessionId) return;
            if (ev.type === "error") {
              setErrorMsg(ev.message);
              return;
            }
            setMessages((prev) =>
              prev.map((m) => {
                if (
                  m.meta?.compareGroupId !== compareGroupId ||
                  !m.compareSiblings
                ) {
                  return m;
                }
                const idx = slot === "A" ? 0 : 1;
                const nextSiblings = [...m.compareSiblings];
                nextSiblings[idx] = applyStreamEventToMessage(
                  nextSiblings[idx],
                  ev
                );
                return {
                  ...(slot === "A" ? nextSiblings[0] : m),
                  compareSiblings: nextSiblings,
                };
              })
            );
          });
        };

        viewStreamControllersRef.current = controllers;
        const results = await Promise.allSettled(
          activeRuns.map((r) => reconnectSlot(r))
        );
        const wasDetached = results.some(
          (r) =>
            r.status === "rejected" &&
            r.reason instanceof Error &&
            r.reason.name === "AbortError"
        );
        if (!wasDetached) {
          markSessionRunning(sessionId, false);
          if (activeSessionIdRef.current === sessionId) {
            const refreshed = await fetchSessionDetailApi(sessionId).catch(
              () => null
            );
            if (refreshed && activeSessionIdRef.current === sessionId) {
              setMessages(refreshed.messages);
            }
          }
          await refreshSessions();
        }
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
        if (!res.ok) {
          markSessionRunning(sessionId, false);
          return;
        }
        await consumeChatEventStream(res, (ev) => {
          if (activeSessionIdRef.current !== sessionId) return;
          if (ev.type === "error") {
            setErrorMsg(ev.message);
            return;
          }
          setMessages((prev) =>
            prev.map((m) =>
              m.id === run.assistantId ? applyStreamEventToMessage(m, ev) : m
            )
          );
        });
        markSessionRunning(sessionId, false);
        if (activeSessionIdRef.current === sessionId) {
          const refreshed = await fetchSessionDetailApi(sessionId).catch(
            () => null
          );
          if (refreshed && activeSessionIdRef.current === sessionId) {
            setMessages(refreshed.messages);
          }
        }
        await refreshSessions();
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          // Locally detached while switching sessions; server keeps running
          return;
        }
        markSessionRunning(sessionId, false);
      }
    },
    [markSessionRunning, refreshSessions]
  );

  const selectSession = useCallback(
    async (sessionId: string | null) => {
      detachViewStreams();
      uploadEpochRef.current += 1;
      uploadCountRef.current = 0;
      setUploadingAttachments(false);
      providerTouchedRef.current = false;
      setActiveSessionId(sessionId);
      activeSessionIdRef.current = sessionId;
      syncedMetaSessionIdRef.current = null;
      persistActiveSessionLocation(sessionId, syncLocation);
      setErrorMsg(null);
      setMessages([]);
      setWorkspaceRefs([]);
      setAttachments([]);
      setAttachedImage(null);
      setInput("");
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
        if (activeSessionIdRef.current !== sessionId) return;
        loadedMsgs = detail.messages;
        activeRuns = detail.activeRuns;
        if (detail.session) {
          setActiveSessionDetail(detail.session);
        }
        setMessages(loadedMsgs);
        const found = detail.session ?? sessions.find((s) => s.id === sessionId);
        if (found) {
          syncedMetaSessionIdRef.current = sessionId;
          setRuntimeOptions({
            ...defaultRuntimeOptionsFrom(appSettings),
            ...(found.settings ?? {}),
          });
          setCustomSystemPrompt(found.customSystemPrompt ?? "");
          if (found.assistantId) setSelectedAssistantId(found.assistantId);
          if (
            found.providerId &&
            providers.some((p) => p.id === found.providerId)
          ) {
            setSelectedProviderId(found.providerId);
          }
        }
      } catch (err) {
        if (activeSessionIdRef.current === sessionId) {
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
        setLoadingMessages(false);
      }

      if (activeRuns.length > 0 && activeSessionIdRef.current === sessionId) {
        void attachToActiveRuns(sessionId, activeRuns, loadedMsgs);
      }
    },
    [
      appSettings,
      attachToActiveRuns,
      detachViewStreams,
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
    const restoredId = initialSessionId || readStoredActiveSessionId();
    if (restoredId) {
      void selectSession(restoredId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSessionId]);

  const startNewChat = useCallback(
    (opts?: { projectId?: string | null; assistantId?: string }) => {
      detachViewStreams();
      uploadEpochRef.current += 1;
      uploadCountRef.current = 0;
      setUploadingAttachments(false);
      providerTouchedRef.current = false;
      runtimeTouchedRef.current = false;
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
    [appSettings, assistants, detachViewStreams, syncLocation]
  );

  const ensureSession = useCallback(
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
        providerTouchedRef.current && selectedProviderId
          ? selectedProviderId
          : activeProject?.defaultProviderId ??
            activeAssistant?.defaultProviderId ??
            selectedProviderId ??
            null;
      const created = await createStandaloneSessionApi({
        projectId: activeProjectFilter,
        assistantId: selectedAssistantId,
        providerId,
        customSystemPrompt,
        settings: sanitizedSettings,
        locale,
      });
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
      customSystemPrompt,
      locale,
      projects,
      runtimeOptions,
      selectedAssistantId,
      selectedProviderId,
      syncLocation,
    ]
  );

  const handleStop = useCallback(async () => {
    const sid = activeSessionIdRef.current;
    detachViewStreams();
    if (!sid) return;
    try {
      await stopStandaloneSessionApi(sid);
    } catch (err) {
      // The run may already have finished; only surface a real failure.
      if (!(err instanceof StandaloneChatApiError && err.status === 404)) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : locale === "vi"
              ? "Không thể dừng tạo phản hồi"
              : "Could not stop generation"
        );
      }
    }
    if (activeSessionIdRef.current === sid) {
      const detail = await fetchSessionDetailApi(sid).catch(() => null);
      if (detail && activeSessionIdRef.current === sid) {
        setMessages(detail.messages);
      }
    }
    try {
      await refreshSessions();
    } finally {
      // Keep the composer locked until the aborted run has flushed its partial
      // message, so a new turn cannot race the stop refresh.
      markSessionRunning(sid, false);
    }
  }, [
    detachViewStreams,
    locale,
    markSessionRunning,
    refreshSessions,
  ]);

  const handleUploadFiles = useCallback(async (files: File[]) => {
    if (files.length === 0) return;
    const remainingSlots = Math.max(0, 6 - attachments.length);
    if (remainingSlots === 0) return;
    const uploadEpoch = uploadEpochRef.current;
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
      if (uploadEpoch === uploadEpochRef.current) {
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
      if (streaming) return;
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
      const draftSnapshot = input;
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

      let sessionId: string;
      try {
        // Slash-command runtime toggles apply to this turn only; do not bake
        // them into a new session's persisted defaults.
        sessionId = await ensureSession();
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to initialize chat session"
        );
        return;
      }

      const currentAttachments = [...attachments];
      const currentImage = attachedImage;
      const currentRefs = [...workspaceRefs];
      const restoreComposerDraft = () => {
        if (activeSessionIdRef.current !== sessionId) return;
        setInput((prev) => (prev.trim() ? prev : draftSnapshot));
        setAttachments((prev) => (prev.length > 0 ? prev : attachmentsSnapshot));
        setAttachedImage((prev) => prev ?? imageSnapshot);
      };

      if (!opts?.regenerate && !opts?.editMessageId) {
        setInput("");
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
            if (!res.ok) {
              const errData = (await res.json().catch(() => ({}))) as {
                error?: string;
              };
              throw new Error(errData.error || `HTTP ${res.status}`);
            }
            await consumeChatEventStream(res, (ev) => {
              if (activeSessionIdRef.current !== sessionId) return;
              if (ev.type === "error") {
                setErrorMsg(ev.message);
                return;
              }
              setMessages((prev) =>
                prev.map((m) => {
                  if (
                    m.meta?.compareGroupId !== prep.compareGroupId ||
                    !m.compareSiblings
                  ) {
                    return m;
                  }
                  const idx = slot === "A" ? 0 : 1;
                  const nextSiblings = [...m.compareSiblings];
                  nextSiblings[idx] = applyStreamEventToMessage(
                    nextSiblings[idx],
                    ev
                  );
                  return {
                    ...(slot === "A" ? nextSiblings[0] : m),
                    compareSiblings: nextSiblings,
                  };
                })
              );
              opts?.onChunk?.();
            });
          };

          const results = await Promise.allSettled([
            runSlot("A", selectedProviderId, ctrlA.signal),
            runSlot("B", compareProviderId, ctrlB.signal),
          ]);
          detached = results.some(
            (r) =>
              r.status === "rejected" &&
              r.reason instanceof Error &&
              r.reason.name === "AbortError"
          );
          const errs = results
            .filter((r): r is PromiseRejectedResult => r.status === "rejected")
            .map((r) =>
              r.reason instanceof Error ? r.reason.message : String(r.reason)
            )
            .filter((msg) => !msg.toLowerCase().includes("abort"));
          if (errs.length > 0 && activeSessionIdRef.current === sessionId) {
            setErrorMsg(errs.join(" | "));
          }
          if (!detached) {
            if (activeSessionIdRef.current === sessionId) {
              const refreshed = await fetchSessionDetailApi(sessionId).catch(
                () => null
              );
              if (refreshed && activeSessionIdRef.current === sessionId) {
                setMessages(refreshed.messages);
              }
            }
            await refreshSessions();
          }
        } catch (err) {
          if (err instanceof Error && err.name === "AbortError") {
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
          if (!detached) {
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
            providerId: selectedProviderId || undefined,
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

        let resolvedAssistantId = tempAssistantId;
        await consumeChatEventStream(res, (ev) => {
          if (activeSessionIdRef.current !== sessionId) return;
          if (ev.type === "meta") {
            if (ev.messageId) resolvedAssistantId = ev.messageId;
            setMessages((prev) =>
              prev.map((m) => {
                if (m.id === tempUserId && ev.userMessageId) {
                  return { ...m, id: ev.userMessageId };
                }
                if (m.id === tempAssistantId || m.id === resolvedAssistantId) {
                  return applyStreamEventToMessage(m, ev);
                }
                return m;
              })
            );
            return;
          }
          if (ev.type === "error") {
            setErrorMsg(ev.message);
            return;
          }
          setMessages((prev) =>
            prev.map((m) =>
              m.id === resolvedAssistantId || m.id === tempAssistantId
                ? applyStreamEventToMessage(m, ev)
                : m
            )
          );
          opts?.onChunk?.();
        });
        // Reconcile persisted parts (e.g. fallback approval cards) with the
        // server; the live stream can finish before onFinish persists.
        if (!detached && activeSessionIdRef.current === sessionId) {
          const refreshed = await fetchSessionDetailApi(sessionId).catch(
            () => null
          );
          if (refreshed && activeSessionIdRef.current === sessionId) {
            setMessages(refreshed.messages);
          }
        }
        await refreshSessions();
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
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
        if (!detached) {
          markSessionRunning(sessionId, false);
        }
      }
    },
    [
      activeProvider,
      attachedImage,
      attachments,
      compareMode,
      compareProvider,
      compareProviderId,
      customSystemPrompt,
      effectiveSlashCommands,
      ensureSession,
      input,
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
      sendInFlightRef.current = true;
      try {
        await sendMessageImpl(rawText, opts);
      } finally {
        sendInFlightRef.current = false;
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
      if (!activeSessionId) return;
      const res = await patchStandaloneSessionApi({
        sessionId: activeSessionId,
        activeBranchMessageId: targetMessageId,
      });
      if (res.messages) setMessages(res.messages);
    },
    [activeSessionId]
  );

  const handleRenameSession = useCallback(
    async (sessionId: string, title: string) => {
      if (!title.trim()) return;
      await patchStandaloneSessionApi({ sessionId, title: title.trim() });
      await refreshSessions();
    },
    [refreshSessions]
  );

  const handleTogglePinSession = useCallback(
    async (sessionId: string, isPinned: boolean) => {
      await patchStandaloneSessionApi({ sessionId, isPinned });
      await refreshSessions();
    },
    [refreshSessions]
  );

  const handleMoveSessionToProject = useCallback(
    async (sessionId: string, projectId: string | null) => {
      await patchStandaloneSessionApi({ sessionId, projectId });
      await Promise.all([refreshSessions(), refreshConfig()]);
    },
    [refreshConfig, refreshSessions]
  );

  const handleDeleteSession = useCallback(
    async (sessionId: string) => {
      await deleteStandaloneSessionApi(sessionId);
      if (activeSessionId === sessionId) {
        startNewChat();
      }
      await Promise.all([refreshSessions(), refreshConfig()]);
    },
    [activeSessionId, refreshConfig, refreshSessions, startNewChat]
  );

  const handleSaveProject = useCallback(
    async (payload: Partial<ChatProjectItem> & { name: string }) => {
      await saveProjectApi(payload);
      await refreshConfig();
    },
    [refreshConfig]
  );

  const handleDeleteProject = useCallback(
    async (id: string) => {
      await deleteProjectApi(id);
      if (activeProjectFilter === id) setActiveProjectFilter(null);
      await Promise.all([refreshConfig(), refreshSessions()]);
    },
    [activeProjectFilter, refreshConfig, refreshSessions]
  );

  const handleSaveAssistant = useCallback(
    async (payload: Partial<ChatAssistantItem> & { name: string }) => {
      const saved = await saveAssistantApi(payload);
      await refreshConfig();
      setSelectedAssistantId(saved.id);
    },
    [refreshConfig]
  );

  const handleDeleteAssistant = useCallback(
    async (id: string) => {
      await deleteAssistantApi(id);
      if (selectedAssistantId === id) setSelectedAssistantId("general");
      await refreshConfig();
    },
    [refreshConfig, selectedAssistantId]
  );

  const exportActiveSessionMarkdown = useCallback(() => {
    if (messages.length === 0) return;
    const title = activeSession?.title || "PageWise Chat";
    const lines = [
      `# ${title}`,
      "",
      ...messages.flatMap((m) => [
        `## ${m.role === "user" ? "User" : `Assistant${m.meta?.model ? ` (${m.meta.model})` : ""}`}`,
        "",
        m.content,
        "",
      ]),
    ];
    const blob = new Blob([lines.join("\n")], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.replace(/[^a-zA-Z0-9\u00C0-\u024F\u1E00-\u1EFF_-]+/g, "-").slice(0, 60) || "chat"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }, [activeSession?.title, messages]);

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

  const handleDeleteProvider = useCallback(
    async (id: string) => {
      await deleteProviderApi(id);
      emitAiSettingsUpdated();
      await refreshConfig();
    },
    [refreshConfig]
  );

  const handleCloneProvider = useCallback(
    async (id: string) => {
      await cloneProviderApi(id);
      emitAiSettingsUpdated();
      await refreshConfig();
    },
    [refreshConfig]
  );

  const handleSetDefaultProvider = useCallback(
    async (id: string) => {
      await patchProviderRoleApi(id, { isDefaultChat: true });
      emitAiSettingsUpdated();
      await refreshConfig();
      setSelectedProviderId(id);
    },
    [refreshConfig]
  );

  const handleBulkDeleteSessions = useCallback(
    async (scope: "unpinned" | "all") => {
      const res = await bulkDeleteStandaloneSessionsApi(scope);
      if (
        scope === "all" ||
        (activeSession && !activeSession.isPinned)
      ) {
        startNewChat();
      }
      await Promise.all([refreshSessions(), refreshConfig()]);
      showToast(
        locale === "vi"
          ? `Đã xóa ${res.deletedCount} cuộc trò chuyện`
          : `Deleted ${res.deletedCount} conversation(s)`
      );
      return res;
    },
    [
      activeSession,
      locale,
      refreshConfig,
      refreshSessions,
      showToast,
      startNewChat,
    ]
  );

  const handleExportAllChats = useCallback(
    async (format: "json" | "md") => {
      const data = await fetchStandaloneChatDataApi(true);
      const list = data.sessions ?? [];
      const stamp = new Date().toISOString().slice(0, 10);
      if (format === "json") {
        const blob = new Blob([JSON.stringify(data, null, 2)], {
          type: "application/json;charset=utf-8",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `pagewise-chats-${stamp}.json`;
        a.click();
        URL.revokeObjectURL(url);
      } else {
        const md = list
          .map((s) => {
            const header = `# ${s.title}\n\n_${new Date(s.updatedAt).toLocaleString()}_\n`;
            const body = s.messages
              .map(
                (m) =>
                  `### ${m.role === "user" ? "User" : "Assistant"}\n\n${m.content}`
              )
              .join("\n\n");
            return `${header}\n${body}`;
          })
          .join("\n\n---\n\n");
        const blob = new Blob([md || "# PageWise Chats\n"], {
          type: "text/markdown;charset=utf-8",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `pagewise-chats-${stamp}.md`;
        a.click();
        URL.revokeObjectURL(url);
      }
      showToast(
        locale === "vi"
          ? `Đã xuất ${list.length} hội thoại (.${format})`
          : `Exported ${list.length} chat(s) (.${format})`
      );
    },
    [locale, showToast]
  );

  return {
    providers,
    appSettings,
    settingsSaveStatus,
    updateChatSettings,
    effectiveSlashCommands,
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
    sendMessage,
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
