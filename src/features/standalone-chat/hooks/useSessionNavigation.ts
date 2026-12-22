import { useCallback, useEffect, useRef } from "react";
import { sanitizeChatRuntimeOptions } from "@/features/chat";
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
  attachToActiveRuns: (sessionId: string, activeRuns: StandaloneActiveRunSummary[], baseMessages: StandaloneMessageItem[]) => Promise<void>;
}

export function useSessionNavigation(
  {
    resetView, viewEpochRef, setActiveSessionId, activeSessionIdRef, syncedMetaSessionIdRef,
    syncLocation, setErrorMsg, setMessages, setWorkspaceRefs, setAttachments, setAttachedImage,
    setActiveSessionDetail, setCustomSystemPrompt, setSelectedAssistantId, appSettings,
    setRuntimeOptions, setLoadingMessages, edits, sessions, providers, setSelectedProviderId,
    locale, startNew, initialSessionId, setActiveProjectFilter, assistants, runtimeOptions,
    activeProjectFilter, projects, selectedAssistantId, providerTouchedRef, compareMode,
    selectedProviderId, customSystemPrompt, setSessions, creatingRef,
  }: StandaloneChatState,
  { attachToActiveRuns }: UseSessionNavigationArgs
) {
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
        await edits.flush(sessionId);
        if (viewEpochRef.current !== epoch) return;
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
      resetView, viewEpochRef, setActiveSessionId, activeSessionIdRef, syncedMetaSessionIdRef,
      syncLocation, setErrorMsg, setMessages, setWorkspaceRefs, setAttachments, setAttachedImage,
      setLoadingMessages, setActiveSessionDetail, setCustomSystemPrompt, setSelectedAssistantId,
      appSettings, setRuntimeOptions, edits, sessions, providers, setSelectedProviderId, locale,
      attachToActiveRuns,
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
    [
      activeSessionIdRef, appSettings.chatDefaultAssistantId,
      appSettings.chatDefaultCodeExecution, appSettings.chatDefaultReasoningEffort,
      appSettings.chatDefaultUrlContext, appSettings.chatDefaultWebSearch,
      appSettings.chatDefaultWorkspaceTools, assistants, resetView, setActiveProjectFilter,
      setActiveSessionDetail, setActiveSessionId, setAttachedImage, setAttachments,
      setCustomSystemPrompt, setErrorMsg, setMessages, setRuntimeOptions, setSelectedAssistantId,
      setWorkspaceRefs, syncLocation, syncedMetaSessionIdRef,
    ]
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
      activeProjectFilter, activeSessionIdRef, assistants, compareMode, customSystemPrompt,
      locale, projects, providerTouchedRef, runtimeOptions, selectedAssistantId,
      selectedProviderId, setActiveSessionDetail, setActiveSessionId, setSelectedProviderId,
      setSessions, syncLocation, syncedMetaSessionIdRef, viewEpochRef,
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
  }, [activeSessionIdRef, createSession, creatingRef]);

  return { ensureSession, startNewChat, selectSession };
}
