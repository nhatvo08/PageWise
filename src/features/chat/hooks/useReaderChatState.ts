import { fetchAppSettingsApi, parseAppSettingsRecord } from "@/features/settings";
import { useCallback, useEffect, useRef, useState } from "react";
import { loadReaderPreferences, saveReaderPreferences } from "@/shared/reader-prefs";
import type { TextSelectionInfo, TutorMode } from "@/contracts";
import {
  DEFAULT_CHAT_RUNTIME_OPTIONS, type ChatAttachmentItem, type ChatMessageItem,
  type ChatProviderOption, type ChatRuntimeOptions, type ChatSessionItem,
  type ChatStudioContext, type PendingChatTrigger, type PinnedContextItem,
  type WorkspaceUiAction,
} from "../schemas";
import { translations } from "@/lib/i18n/translations";
import { usePluginCommands } from "./usePluginCommands";
import { useSessionEdits } from "../session-edits";

export interface ReaderSendOptions {
  preserveDraft?: boolean;
  overrideScope?: "selection" | "unit" | "book";
  overrideSelection?: TextSelectionInfo | null;
  overrideImage?: string | null;
  overrideUnit?: number;
  regenerate?: boolean;
  regenerateMessageId?: string;
  overrideProviderId?: string;
  editMessageId?: string;
  onStreamChunk?: () => void;
}

export interface UseChatSessionArgs {
  videoStudy?: boolean;
  documentId: string;
  currentUnit: number;
  locale: "vi" | "en";
  newSessionLabel: string;
  pendingTrigger: PendingChatTrigger | null;
  studioContext?: ChatStudioContext;
  onConsumeTrigger?: () => void;
  onNavigate?: (unitIndex: number, snippet?: string) => void;
  onUiAction?: (action: WorkspaceUiAction) => void;
  onCaptureCurrentPage?: () => Promise<string | null>;
}

export function useReaderChatState(args: UseChatSessionArgs) {
  const { studioContext, onUiAction, locale } = args;
  const pluginCommands = usePluginCommands("reader");
  const abortControllerRef = useRef<AbortController | null>(null);
  const followupAbortRef = useRef<AbortController | null>(null);
  const stoppingRef = useRef(false);
  const creatingSession = useRef(false);
  const deletingSession = useRef(false);
  const isStreamingRef = useRef(false);
  const activeSessionIdRef = useRef("");
  const sessionsRef = useRef<ChatSessionItem[]>([]);
  const lastNonSelectionScopeRef = useRef<"unit" | "book">("book");
  const lastUserSelectionRef = useRef<TextSelectionInfo | null>(null);
  const beforeSendRef = useRef<ChatMessageItem[] | null>(null);
  const messagesRef = useRef<ChatMessageItem[]>([]);
  const sendInFlightRef = useRef(false);
  const branchSwitchRef = useRef(false);
  const uploadEpochRef = useRef(0);
  const uploadCountRef = useRef(0);

  const [providers, setProviders] = useState<ChatProviderOption[]>([]);
  const [selectedProviderId, setSelectedProviderId] = useState<string>("");
  const [sessions, setSessions] = useState<ChatSessionItem[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>("");
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editingTitle, setEditingTitle] = useState("");
  const [savingTitle, setSavingTitle] = useState(false);

  const [scope, setScope] = useState<"selection" | "unit" | "book">("book");
  const [tutorMode, setTutorMode] = useState<TutorMode>("standard");
  const [runtimeOptions, setRuntimeOptions] = useState<ChatRuntimeOptions>({
    ...DEFAULT_CHAT_RUNTIME_OPTIONS,
  });
  const [customSystemPrompt, setCustomSystemPrompt] = useState("");
  const [includeNotes, setIncludeNotesState] = useState(false);
  const userChangedScopeRef = useRef(false);
  const userChangedIncludeNotesRef = useRef(false);

  useEffect(() => {
    const prefs = loadReaderPreferences();
    if (!userChangedScopeRef.current) {
      lastNonSelectionScopeRef.current = prefs.chatScope;
      setScope((prev) => (prev === "selection" ? prev : prefs.chatScope));
    }
    if (!userChangedIncludeNotesRef.current && prefs.chatIncludeNotes) {
      setIncludeNotesState(true);
    }
  }, []);

  const setIncludeNotes = useCallback(
    (value: boolean | ((prev: boolean) => boolean)) => {
      userChangedIncludeNotesRef.current = true;
      setIncludeNotesState((prev) => {
        const next = typeof value === "function" ? value(prev) : value;
        saveReaderPreferences({ chatIncludeNotes: next });
        return next;
      });
    },
    []
  );
  const [attachedSelection, setAttachedSelection] =
    useState<TextSelectionInfo | null>(null);
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<ChatAttachmentItem[]>([]);
  const [uploadingAttachments, setUploadingAttachments] = useState(false);
  const [pageSnapshot, setPageSnapshot] = useState<string | null>(null);
  const [pageSnapshotUnit, setPageSnapshotUnit] = useState<number | null>(null);
  const [capturingPage, setCapturingPage] = useState(false);
  const [pinnedContexts, setPinnedContexts] = useState<PinnedContextItem[]>([]);
  const [runningSessionIds, setRunningSessionIds] = useState<Set<string>>(
    () => new Set()
  );
  const defaultAutoApproveRef = useRef(false);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [failedTurn, setFailedTurn] = useState<{
    text: string;
    draft: string;
    options?: ReaderSendOptions;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [followups, setFollowups] = useState<string[]>([]);
  const [loadedSessionId, setLoadedSessionId] = useState("");
  const [loadError, setLoadError] = useState<"list" | "messages" | null>(null);
  const [listRetry, setListRetry] = useState(0);
  const [messageRetry, setMessageRetry] = useState(0);

  sessionsRef.current = sessions;
  activeSessionIdRef.current = activeSessionId;
  isStreamingRef.current = streaming;
  messagesRef.current = messages;
  const runtimeOptionsRef = useRef(runtimeOptions);
  runtimeOptionsRef.current = runtimeOptions;
  const studioContextRef = useRef(studioContext);
  studioContextRef.current = studioContext;
  const onUiActionRef = useRef(onUiAction);
  onUiActionRef.current = onUiAction;

  const edits = useSessionEdits(async (sessionId, patch) => {
    const body = JSON.stringify({ sessionId, ...patch });
    const response = await fetch("/api/ai/sessions", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body, keepalive: new Blob([body]).size < 60 * 1024,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  }, () => setErrorMsg(translations[locale].chatSessionSaveFailed));

  const cancelPendingAsync = useCallback(() => {
    edits.flushAll();
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    followupAbortRef.current?.abort();
    followupAbortRef.current = null;
    beforeSendRef.current = null;
    stoppingRef.current = false;
    isStreamingRef.current = false;
    setStreaming(false);
  }, [edits]);

  const resetComposerContext = useCallback(() => {
    uploadEpochRef.current += 1;
    branchSwitchRef.current = false;
    sendInFlightRef.current = false;
    uploadCountRef.current = 0;
    setFailedTurn(null);
    setUploadingAttachments(false);
    setCapturingPage(false);
    setInput("");
    setAttachedSelection(null);
    setAttachedImage(null);
    setAttachments([]);
    setPinnedContexts([]);
    setPageSnapshot(null);
    setPageSnapshotUnit(null);
    setFollowups([]);
    setScope((prev) =>
      prev === "selection" ? lastNonSelectionScopeRef.current : prev
    );
    lastUserSelectionRef.current = null;
    followupAbortRef.current?.abort();
  }, []);

  // Cleanup all async operations on unmount
  useEffect(() => cancelPendingAsync, [cancelPendingAsync]);

  // Load providers once per mount (decoupled from locale so switching language keeps user's choice)
  useEffect(() => {
    let cancelled = false;
    fetch("/api/settings/providers")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data?.providers) return;
        setProviders(data.providers);
        setSelectedProviderId((prev) => {
          if (
            prev &&
            data.providers.some((p: ChatProviderOption) => p.id === prev)
          ) {
            return prev;
          }
          const def =
            data.providers.find((p: ChatProviderOption) => p.isDefaultChat) ||
            data.providers[0];
          return def?.id || "";
        });
      })
      .catch(() => {});
    fetchAppSettingsApi()
      .then((settings) => {
        if (cancelled) return;
        const val = parseAppSettingsRecord(settings).chatAutoApproveSafeWrites;
        defaultAutoApproveRef.current = val;
        if (val) {
          setRuntimeOptions((prev) =>
            prev.autoApproveSafeWrites === undefined
              ? { ...prev, autoApproveSafeWrites: true }
              : prev
          );
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Load sessions once per documentId (guarded against StrictMode double default-session POST)
  const localeRef = useRef(locale);
  localeRef.current = locale;

  return {
    ...args, pluginCommands, abortControllerRef, followupAbortRef, stoppingRef,
    creatingSession, deletingSession, isStreamingRef, activeSessionIdRef, sessionsRef,
    lastNonSelectionScopeRef, lastUserSelectionRef, beforeSendRef, messagesRef,
    sendInFlightRef, branchSwitchRef, uploadEpochRef, uploadCountRef, providers,
    selectedProviderId, setSelectedProviderId, sessions, setSessions, activeSessionId,
    setActiveSessionId, messages, setMessages, isEditingTitle, setIsEditingTitle, editingTitle,
    setEditingTitle, savingTitle, setSavingTitle, scope, setScope, tutorMode, setTutorMode,
    runtimeOptions, setRuntimeOptions, customSystemPrompt, setCustomSystemPrompt, includeNotes,
    userChangedScopeRef, setIncludeNotes, attachedSelection, setAttachedSelection,
    attachedImage, setAttachedImage, attachments, setAttachments, uploadingAttachments,
    setUploadingAttachments, pageSnapshot, setPageSnapshot, pageSnapshotUnit,
    setPageSnapshotUnit, capturingPage, setCapturingPage, pinnedContexts, setPinnedContexts,
    runningSessionIds, setRunningSessionIds, defaultAutoApproveRef, input, setInput, streaming,
    setStreaming, failedTurn, setFailedTurn, errorMsg, setErrorMsg, followups, setFollowups,
    loadedSessionId, setLoadedSessionId, loadError, setLoadError, listRetry, setListRetry,
    messageRetry, setMessageRetry, runtimeOptionsRef, studioContextRef, onUiActionRef, edits,
    cancelPendingAsync, resetComposerContext, localeRef,
  };
}

export type ReaderChatState = ReturnType<typeof useReaderChatState>;
