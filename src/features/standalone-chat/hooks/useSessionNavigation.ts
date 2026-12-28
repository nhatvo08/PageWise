import { useCallback, useEffect, useRef } from "react";
import {
  clearChatDraft,
  sanitizeChatRuntimeOptions,
  sessionDraftKey,
  standaloneNewDraftKey,
} from "@/features/chat";
import {
  createStandaloneSessionApi, fetchSessionDetailApi, StandaloneChatApiError,
} from "../api";
import type {
  StandaloneActiveRunSummary, StandaloneMessageItem, StandaloneRuntimeOptions,
} from "../types";
import {
  defaultRuntimeOptionsFrom, persistActiveSessionLocation, readStoredActiveSessionId,
} from "./standalone-chat-utils";
import type { StandaloneChatState } from "./useStandaloneChatState";

interface UseSessionNavigationArgs {
  attachToActiveRuns: (
    sessionId: string,
    activeRuns: StandaloneActiveRunSummary[],
    baseMessages: StandaloneMessageItem[]
  ) => Promise<void>;
}

type SessionResetDeps = Pick<
  StandaloneChatState,
  | "resetView"
  | "drafts"
  | "applyRestoredDraft"
  | "setActiveSessionId"
  | "activeSessionIdRef"
  | "syncedMetaSessionIdRef"
  | "syncLocation"
  | "setErrorMsg"
  | "setMessages"
>;

function resetSessionSelectionUI(deps: SessionResetDeps, sessionId: string | null) {
  deps.drafts.flush();
  const nextDraftKey = sessionId
    ? sessionDraftKey(sessionId)
    : standaloneNewDraftKey(deps.syncLocation);
  const restored = deps.drafts.restoreForKey(nextDraftKey);
  deps.resetView();
  deps.setActiveSessionId(sessionId);
  deps.activeSessionIdRef.current = sessionId;
  deps.syncedMetaSessionIdRef.current = null;
  persistActiveSessionLocation(sessionId, deps.syncLocation);
  deps.setErrorMsg(null);
  deps.setMessages([]);
  deps.applyRestoredDraft(restored);
}

async function fetchAndHydrateSession(
  params: Pick<
    StandaloneChatState,
    | "viewEpochRef"
    | "setActiveSessionId"
    | "activeSessionIdRef"
    | "syncedMetaSessionIdRef"
    | "syncLocation"
    | "setErrorMsg"
    | "setMessages"
    | "setActiveSessionDetail"
    | "setCustomSystemPrompt"
    | "setSelectedAssistantId"
    | "appSettings"
    | "setRuntimeOptions"
    | "setLoadingMessages"
    | "edits"
    | "sessions"
    | "providers"
    | "setSelectedProviderId"
    | "locale"
    | "drafts"
    | "applyRestoredDraft"
  > & {
    sessionId: string;
    epoch: number;
    attachToActiveRuns: UseSessionNavigationArgs["attachToActiveRuns"];
  }
) {
  params.setLoadingMessages(true);
  let loadedMsgs: StandaloneMessageItem[] = [];
  let activeRuns: StandaloneActiveRunSummary[] = [];
  try {
    await params.edits.flush(params.sessionId);
    if (params.viewEpochRef.current !== params.epoch) return;
    const detail = await fetchSessionDetailApi(params.sessionId);
    if (params.viewEpochRef.current !== params.epoch) return;
    loadedMsgs = detail.messages;
    activeRuns = detail.activeRuns;
    if (detail.session) params.setActiveSessionDetail(detail.session);
    params.setMessages(loadedMsgs);
    const found = detail.session ?? params.sessions.find((s) => s.id === params.sessionId);
    if (found) {
      params.syncedMetaSessionIdRef.current = params.providers.length ? params.sessionId : null;
      params.setRuntimeOptions({
        ...defaultRuntimeOptionsFrom(params.appSettings),
        ...(found.settings ?? {}),
      });
      params.setCustomSystemPrompt(found.customSystemPrompt ?? "");
      params.setSelectedAssistantId(
        found.assistantId || params.appSettings.chatDefaultAssistantId || "general"
      );
      if (found.providerId && params.providers.some((p) => p.id === found.providerId)) {
        params.setSelectedProviderId(found.providerId);
      }
    }
  } catch (err) {
    if (params.viewEpochRef.current === params.epoch) {
      if (err instanceof StandaloneChatApiError && err.status === 404) {
        // Session was deleted; clear its stale draft and reset to a new chat.
        clearChatDraft(sessionDraftKey(params.sessionId));
        const restored = params.drafts.restoreForKey(
          standaloneNewDraftKey(params.syncLocation)
        );
        params.setActiveSessionId(null);
        params.setActiveSessionDetail(null);
        params.activeSessionIdRef.current = null;
        persistActiveSessionLocation(null, params.syncLocation);
        params.setMessages([]);
        params.applyRestoredDraft(restored);
      } else {
        params.setErrorMsg(
          err instanceof Error
            ? err.message
            : params.locale === "vi"
              ? "Không tải được cuộc trò chuyện"
              : "Could not load the conversation"
        );
      }
    }
    return;
  } finally {
    if (params.viewEpochRef.current === params.epoch) params.setLoadingMessages(false);
  }

  if (activeRuns.length > 0 && params.activeSessionIdRef.current === params.sessionId) {
    void params.attachToActiveRuns(params.sessionId, activeRuns, loadedMsgs);
  }
}

async function createAndActivateSession(
  params: Pick<
    StandaloneChatState,
    | "activeSessionIdRef"
    | "runtimeOptions"
    | "activeProjectFilter"
    | "projects"
    | "assistants"
    | "selectedAssistantId"
    | "providerTouchedRef"
    | "compareMode"
    | "selectedProviderId"
    | "viewEpochRef"
    | "customSystemPrompt"
    | "locale"
    | "setActiveSessionId"
    | "setActiveSessionDetail"
    | "syncedMetaSessionIdRef"
    | "syncLocation"
    | "setSessions"
    | "setSelectedProviderId"
    | "drafts"
  > & { overrideRuntime?: StandaloneRuntimeOptions }
): Promise<string> {
  if (params.activeSessionIdRef.current) return params.activeSessionIdRef.current;
  const sanitizedSettings = sanitizeChatRuntimeOptions(
    params.overrideRuntime ?? params.runtimeOptions
  );
  const activeProject = params.activeProjectFilter
    ? params.projects.find((p) => p.id === params.activeProjectFilter)
    : null;
  const activeAssistant = params.assistants.find((a) => a.id === params.selectedAssistantId);
  const providerId =
    ((params.providerTouchedRef.current || params.compareMode) && params.selectedProviderId
      ? params.selectedProviderId
      : activeProject?.defaultProviderId ||
        activeAssistant?.defaultProviderId ||
        params.selectedProviderId ||
        null) || null;
  const epoch = params.viewEpochRef.current;
  const created = await createStandaloneSessionApi({
    projectId: params.activeProjectFilter,
    assistantId: params.selectedAssistantId,
    providerId,
    customSystemPrompt: params.customSystemPrompt,
    settings: sanitizedSettings,
    locale: params.locale,
  });
  if (epoch !== params.viewEpochRef.current) {
    throw new DOMException("Session changed", "AbortError");
  }
  params.drafts.migrateTo(sessionDraftKey(created.id));
  params.setActiveSessionId(created.id);
  params.setActiveSessionDetail(created);
  params.activeSessionIdRef.current = created.id;
  params.syncedMetaSessionIdRef.current = created.id;
  persistActiveSessionLocation(created.id, params.syncLocation);
  params.setSessions((prev) => [created, ...prev]);
  if (created.providerId) params.setSelectedProviderId(created.providerId);
  return created.id;
}

export function useSessionNavigation(
  {
    resetView, drafts, applyRestoredDraft, viewEpochRef, setActiveSessionId, activeSessionIdRef,
    syncedMetaSessionIdRef, syncLocation, setErrorMsg, setMessages, setActiveSessionDetail,
    setCustomSystemPrompt, setSelectedAssistantId, appSettings, setRuntimeOptions,
    setLoadingMessages, edits, sessions, providers, setSelectedProviderId, locale, startNew,
    initialSessionId, setActiveProjectFilter, assistants, runtimeOptions, activeProjectFilter,
    projects, selectedAssistantId, providerTouchedRef, compareMode, selectedProviderId,
    customSystemPrompt, setSessions, creatingRef,
  }: StandaloneChatState,
  { attachToActiveRuns }: UseSessionNavigationArgs
) {
  const selectSession = useCallback(
    async (sessionId: string | null) => {
      resetSessionSelectionUI(
        {
          resetView, drafts, applyRestoredDraft, setActiveSessionId, activeSessionIdRef,
          syncedMetaSessionIdRef, syncLocation, setErrorMsg, setMessages,
        },
        sessionId
      );
      const epoch = viewEpochRef.current;
      if (!sessionId) {
        setActiveSessionDetail(null);
        setCustomSystemPrompt("");
        setSelectedAssistantId(appSettings.chatDefaultAssistantId || "general");
        setRuntimeOptions(defaultRuntimeOptionsFrom(appSettings));
        return;
      }
      await fetchAndHydrateSession({
        sessionId, epoch, attachToActiveRuns, viewEpochRef, setActiveSessionId,
        activeSessionIdRef, syncedMetaSessionIdRef, syncLocation, setErrorMsg, setMessages,
        setActiveSessionDetail, setCustomSystemPrompt, setSelectedAssistantId, appSettings,
        setRuntimeOptions, setLoadingMessages, edits, sessions, providers, setSelectedProviderId,
        locale, drafts, applyRestoredDraft,
      });
    },
    [
      resetView, drafts, applyRestoredDraft, viewEpochRef, setActiveSessionId, activeSessionIdRef,
      syncedMetaSessionIdRef, syncLocation, setErrorMsg, setMessages, setLoadingMessages,
      setActiveSessionDetail, setCustomSystemPrompt, setSelectedAssistantId, appSettings,
      setRuntimeOptions, edits, sessions, providers, setSelectedProviderId, locale,
      attachToActiveRuns,
    ]
  );

  const startNewChat = useCallback(
    (opts?: { projectId?: string | null; assistantId?: string }) => {
      resetSessionSelectionUI(
        {
          resetView, drafts, applyRestoredDraft, setActiveSessionId, activeSessionIdRef,
          syncedMetaSessionIdRef, syncLocation, setErrorMsg, setMessages,
        },
        null
      );
      setActiveSessionDetail(null);
      if (opts?.projectId !== undefined) setActiveProjectFilter(opts.projectId);
      const nextAsstId = opts?.assistantId ?? appSettings.chatDefaultAssistantId ?? "general";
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
    [
      activeSessionIdRef, appSettings.chatDefaultAssistantId,
      appSettings.chatDefaultCodeExecution, appSettings.chatDefaultReasoningEffort,
      appSettings.chatDefaultUrlContext, appSettings.chatDefaultWebSearch,
      appSettings.chatDefaultWorkspaceTools, applyRestoredDraft, assistants, drafts, resetView,
      setActiveProjectFilter, setActiveSessionDetail, setActiveSessionId,
      setCustomSystemPrompt, setErrorMsg, setMessages, setRuntimeOptions, setSelectedAssistantId,
      syncLocation, syncedMetaSessionIdRef,
    ]
  );

  const didRestoreRef = useRef(false);
  useEffect(() => {
    if (startNew) {
      didRestoreRef.current = true;
      if (syncLocation && new URLSearchParams(location.search).get("new") === "1") {
        startNewChat();
        history.replaceState(null, "", "/chat");
      }
      return;
    }
    if (didRestoreRef.current) return;
    didRestoreRef.current = true;
    const restoredId = initialSessionId || readStoredActiveSessionId();
    if (restoredId) void selectSession(restoredId);
  }, [initialSessionId, selectSession, startNew, startNewChat, syncLocation]);

  const createSession = useCallback(
    (overrideRuntime?: StandaloneRuntimeOptions) =>
      createAndActivateSession({
        activeSessionIdRef, runtimeOptions, activeProjectFilter, projects, assistants,
        selectedAssistantId, providerTouchedRef, compareMode, selectedProviderId, viewEpochRef,
        customSystemPrompt, locale, setActiveSessionId, setActiveSessionDetail,
        syncedMetaSessionIdRef, syncLocation, setSessions, setSelectedProviderId, drafts,
        overrideRuntime,
      }),
    [
      activeProjectFilter, activeSessionIdRef, assistants, compareMode, customSystemPrompt,
      drafts, locale, projects, providerTouchedRef, runtimeOptions, selectedAssistantId,
      selectedProviderId, setActiveSessionDetail, setActiveSessionId, setSelectedProviderId,
      setSessions, syncLocation, syncedMetaSessionIdRef, viewEpochRef,
    ]
  );

  const ensureSession = useCallback(
    (overrideRuntime?: StandaloneRuntimeOptions) => {
      if (activeSessionIdRef.current) return Promise.resolve(activeSessionIdRef.current);
      if (!creatingRef.current) {
        const pending = createSession(overrideRuntime).finally(() => {
          if (creatingRef.current === pending) creatingRef.current = null;
        });
        creatingRef.current = pending;
      }
      return creatingRef.current;
    },
    [activeSessionIdRef, createSession, creatingRef]
  );

  return { ensureSession, startNewChat, selectSession };
}
