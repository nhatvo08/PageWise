import { useCallback, useEffect, useRef, useState } from "react";
import {
  sessionDraftKey,
  standaloneNewDraftKey,
  useChatDraftSync,
  useSessionEdits,
  type ChatAttachmentItem,
  type RestoredChatDraft,
} from "@/features/chat";
import {
  DEFAULT_APP_SETTINGS, type AppSettingsValues, type ProviderRow, type SaveIndicatorState,
} from "@/features/settings";
import { patchStandaloneSessionApi } from "../api";
import type {
  ChatAssistantItem, ChatProjectItem, StandaloneMessageItem, StandaloneRuntimeOptions,
  StandaloneSessionItem, WorkspaceRefItem,
} from "../types";
import { defaultRuntimeOptionsFrom } from "./standalone-chat-utils";
import { translations } from "@/lib/i18n/translations";

export interface StandaloneChatArgs {
  locale: "vi" | "en";
  initialSessionId?: string | null;
  startNew?: boolean;
  syncLocation?: boolean;
}

function useStandaloneChatRefs(
  activeSessionId: string | null,
  messages: StandaloneMessageItem[],
  runtimeOptions: StandaloneRuntimeOptions
) {
  const activeSessionIdRef = useRef<string | null>(activeSessionId);
  activeSessionIdRef.current = activeSessionId;
  const syncedMetaSessionIdRef = useRef<string | null>(null);
  const viewStreamControllersRef = useRef<AbortController[]>([]);
  const sendInFlightRef = useRef(false);
  const listRequestRef = useRef<AbortController | null>(null);
  const cancelListRequest = useCallback(() => listRequestRef.current?.abort(), []);
  const creatingRef = useRef<Promise<string> | null>(null);
  const branchPendingRef = useRef(false);
  const stopPendingRef = useRef(false);
  const messagesRef = useRef<StandaloneMessageItem[]>([]);
  messagesRef.current = messages;
  const viewEpochRef = useRef(0);
  const uploadCountRef = useRef(0);
  const providerTouchedRef = useRef(false);
  const settingsSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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

  return {
    activeSessionIdRef, syncedMetaSessionIdRef, viewStreamControllersRef, sendInFlightRef,
    listRequestRef, cancelListRequest, creatingRef, branchPendingRef, stopPendingRef,
    messagesRef, viewEpochRef, uploadCountRef, providerTouchedRef, settingsSaveTimerRef,
    pendingSettingsPatchRef, runtimeTouchedRef, runtimeOptionsRef, detachViewStreams,
  };
}

export function useStandaloneChatState(args: StandaloneChatArgs) {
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
    preserveDraft?: boolean;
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

  const refs = useStandaloneChatRefs(activeSessionId, messages, runtimeOptions);
  const {
    viewEpochRef, creatingRef, sendInFlightRef, branchPendingRef, stopPendingRef,
    uploadCountRef, providerTouchedRef, runtimeTouchedRef, detachViewStreams,
  } = refs;

  const edits = useSessionEdits(
    (sessionId, patch) => patchStandaloneSessionApi({ sessionId, ...patch }, true),
    () => setErrorMsg(translations[locale].chatSessionSaveFailed)
  );

  const draftKey = activeSessionId
    ? sessionDraftKey(activeSessionId)
    : standaloneNewDraftKey(syncLocation);

  const applyRestoredDraft = useCallback((restored: RestoredChatDraft) => {
    setInput(restored.text);
    setWorkspaceRefs(restored.workspaceRefs);
    setAttachments(restored.attachments);
    setAttachedImage(restored.attachedImage);
  }, []);

  const drafts = useChatDraftSync({
    draftKey,
    text: input,
    attachments,
    workspaceRefs,
    attachedImage,
    onRestore: applyRestoredDraft,
  });

  const resetView = useCallback(() => {
    edits.flushAll();
    detachViewStreams();
    viewEpochRef.current += 1;
    creatingRef.current = null;
    sendInFlightRef.current = false;
    branchPendingRef.current = false;
    stopPendingRef.current = false;
    setRetryTurn(null);
    setLoadingMessages(false);
    uploadCountRef.current = 0;
    setUploadingAttachments(false);
    providerTouchedRef.current = false;
    runtimeTouchedRef.current = false;
  }, [
    branchPendingRef, creatingRef, detachViewStreams, edits, providerTouchedRef,
    runtimeTouchedRef, sendInFlightRef, stopPendingRef, uploadCountRef, viewEpochRef,
  ]);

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

  return {
    locale, initialSessionId, startNew, syncLocation, providers, setProviders, appSettings,
    setAppSettings, projects, setProjects, assistants, setAssistants, sessions, setSessions,
    sidebarScope, setSidebarScope, activeProjectFilter, setActiveProjectFilter, searchQuery,
    setSearchQuery, activeSessionId, setActiveSessionId, activeSessionDetail,
    setActiveSessionDetail, messages, setMessages, loadingMessages, setLoadingMessages,
    retryTurn, setRetryTurn, selectedProviderId, setSelectedProviderId, compareMode,
    setCompareMode, compareProviderId, setCompareProviderId, selectedAssistantId,
    setSelectedAssistantId, runtimeOptions, setRuntimeOptions, customSystemPrompt,
    setCustomSystemPrompt, workspaceRefs, setWorkspaceRefs, attachments, setAttachments,
    attachedImage, setAttachedImage, uploadingAttachments, setUploadingAttachments, input,
    setInput, runningSessionIds, setRunningSessionIds, errorMsg, setErrorMsg, statusToast,
    settingsSaveStatus, setSettingsSaveStatus, streaming, ...refs, edits,
    drafts, applyRestoredDraft, resetView, markSessionRunning, showToast,
  };
}

export type StandaloneChatState = ReturnType<typeof useStandaloneChatState>;
