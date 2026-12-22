"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  loadReaderPreferences,
  saveReaderPreferences,
} from "@/shared/reader-prefs";
import type { TextSelectionInfo, TutorMode } from "@/contracts";
import {
  DEFAULT_CHAT_RUNTIME_OPTIONS,
  type ChatAttachmentItem,
  type ChatCitation,
  type ChatMessageItem,
  type ChatProviderOption,
  type ChatRuntimeOptions,
  type ChatSessionItem,
  type ChatStudioContext,
  type PendingChatTrigger,
  type PinnedContextItem,
  type WorkspaceUiAction,
} from "../schemas";
import { translations } from "@/lib/i18n/translations";
import { consumeChatReply } from "../stream-reply";
import { matchSlashCommand, SLASH_COMMANDS } from "../slash-commands";
import { usePluginCommands } from "./usePluginCommands";
import { useChatExtrasActions } from "./useChatExtrasActions";

interface ReaderSendOptions {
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

interface UseChatSessionArgs {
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

// Deduplicates initial session fetch/creation per documentId across React 19 StrictMode remounts
const inFlightSessionInit = new Map<string, Promise<ChatSessionItem[] | null>>();

export function useChatSession({
  documentId,
  currentUnit,
  locale,
  newSessionLabel,
  pendingTrigger,
  videoStudy,
  studioContext,
  onConsumeTrigger,
  onNavigate,
  onUiAction,
  onCaptureCurrentPage,
}: UseChatSessionArgs) {
  const pluginCommands = usePluginCommands("reader");
  const abortControllerRef = useRef<AbortController | null>(null);
  const followupAbortRef = useRef<AbortController | null>(null);
  const stoppingRef = useRef(false);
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
  const loadedSessionIdRef = useRef("");
  const customPromptTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const runtimePatchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
  const [sessionLoadedNonce, setSessionLoadedNonce] = useState(0);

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

  const clearPendingTimers = useCallback(() => {
    if (customPromptTimerRef.current) {
      clearTimeout(customPromptTimerRef.current);
      customPromptTimerRef.current = null;
    }
    if (runtimePatchTimerRef.current) {
      clearTimeout(runtimePatchTimerRef.current);
      runtimePatchTimerRef.current = null;
    }
  }, []);

  const cancelPendingAsync = useCallback(() => {
    clearPendingTimers();
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    followupAbortRef.current?.abort();
    followupAbortRef.current = null;
    beforeSendRef.current = null;
    stoppingRef.current = false;
    isStreamingRef.current = false;
    setStreaming(false);
  }, [clearPendingTimers]);

  const resetComposerContext = useCallback(() => {
    uploadEpochRef.current += 1;
    branchSwitchRef.current = false;
    sendInFlightRef.current = false;
    uploadCountRef.current = 0;
    setFailedTurn(null);
    setUploadingAttachments(false);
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
    fetch("/api/settings/app")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        const val = Boolean(data?.settings?.chatAutoApproveSafeWrites);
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

  useEffect(() => {
    cancelPendingAsync();
    resetComposerContext();
    lastUserSelectionRef.current = null;
    sessionsRef.current = [];
    activeSessionIdRef.current = "";
    setSessions([]);
    setActiveSessionId("");
    setMessages([]);
    setFollowups([]);
    setAttachedSelection(null);
    setAttachedImage(null);
    setAttachments([]);
    setPageSnapshot(null);
    setPinnedContexts([]);
    setErrorMsg(null);
    setIsEditingTitle(false);
    setScope((prev) =>
      prev === "selection" ? lastNonSelectionScopeRef.current : prev
    );

    let cancelled = false;
    async function initSessions() {
      let promise = inFlightSessionInit.get(documentId);
      if (!promise) {
        promise = (async (): Promise<ChatSessionItem[] | null> => {
          const res = await fetch(`/api/ai/sessions?documentId=${documentId}`);
          if (!res.ok) return null;
          const data = await res.json();
          if (Array.isArray(data.runningSessionIds)) {
            setRunningSessionIds(new Set<string>(data.runningSessionIds));
          }
          const list: ChatSessionItem[] = data.sessions || [];
          if (list.length > 0) return list;

          const createRes = await fetch("/api/ai/sessions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              documentId,
              title: localeRef.current === "vi" ? "Hỏi đáp chính" : "Main Chat",
            }),
          });
          if (!createRes.ok) return null;
          const created = await createRes.json();
          return created?.session ? [created.session] : [];
        })().finally(() => {
          inFlightSessionInit.delete(documentId);
        });
        inFlightSessionInit.set(documentId, promise);
      }

      const list = await promise.catch(() => null);
      if (cancelled || !list || list.length === 0) return;
      sessionsRef.current = list;
      setSessions(list);
      setActiveSessionId((prev) =>
        list.some((s) => s.id === prev) ? prev : list[0].id
      );
    }
    void initSessions();
    return () => {
      cancelled = true;
    };
  }, [documentId, cancelPendingAsync, resetComposerContext]);

  // Load messages when activeSessionId changes, reconnecting to any active background run
  useEffect(() => {
    if (!activeSessionId) return;
    loadedSessionIdRef.current = "";
    setIsEditingTitle(false);
    setFollowups([]);
    const sess = sessionsRef.current.find((s) => s.id === activeSessionId);
    if (sess?.mode) setTutorMode(sess.mode);
    setCustomSystemPrompt(sess?.customSystemPrompt ?? "");
    const nextRuntime: ChatRuntimeOptions = {
      ...DEFAULT_CHAT_RUNTIME_OPTIONS,
      autoApproveSafeWrites: defaultAutoApproveRef.current,
      ...(sess?.settings ?? {}),
    };
    setRuntimeOptions(nextRuntime);
    setPinnedContexts(
      Array.isArray(nextRuntime.pinnedContexts) ? nextRuntime.pinnedContexts : []
    );

    let cancelled = false;
    const targetSessionId = activeSessionId;
    fetch(`/api/ai/sessions?sessionId=${encodeURIComponent(targetSessionId)}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(async (data) => {
        if (
          cancelled ||
          !data?.messages ||
          isStreamingRef.current ||
          activeSessionIdRef.current !== targetSessionId
        ) {
          return;
        }
        setMessages(data.messages);
        loadedSessionIdRef.current = targetSessionId;
        setSessionLoadedNonce((n) => n + 1);

        // Reconnect to a still-running background stream if the user switched tabs/sessions
        const activeRuns = Array.isArray(data.activeRuns) ? data.activeRuns : [];
        const firstRun = activeRuns[0] as
          | { runId?: string; assistantId?: string }
          | undefined;
        if (
          firstRun?.runId &&
          firstRun.assistantId &&
          activeSessionIdRef.current === targetSessionId &&
          !isStreamingRef.current
        ) {
          const ctrl = new AbortController();
          abortControllerRef.current = ctrl;
          isStreamingRef.current = true;
          setStreaming(true);
          const liveId = firstRun.assistantId;
          setMessages((prev) =>
            prev.some((m) => m.id === liveId)
              ? prev
              : [
                  ...prev,
                  { id: liveId, role: "assistant", content: "", citations: [] },
                ]
          );
          try {
            const runRes = await fetch(
              `/api/ai/chat?runId=${encodeURIComponent(firstRun.runId)}`,
              { signal: ctrl.signal }
            );
            if (runRes.ok) {
              // Replay may include old navigation and UI actions. Restore the message only.
              const reply = await consumeChatReply(runRes, {
                initialId: liveId,
                locale: localeRef.current,
                signal: ctrl.signal,
                onUpdate: (snapshot) => {
                  setMessages((prev) => prev.map((m) =>
                    m.id === liveId ? { ...m, ...snapshot } : m
                  ));
                },
              });
              if (reply.error && !ctrl.signal.aborted) setErrorMsg(reply.error);
            }
            ctrl.signal.throwIfAborted();
            if (activeSessionIdRef.current === targetSessionId && !cancelled) {
              const finalRes = await fetch(
                `/api/ai/sessions?sessionId=${encodeURIComponent(targetSessionId)}`
              );
              const finalData = finalRes.ok ? await finalRes.json() : null;
              if (
                !ctrl.signal.aborted && finalData?.messages &&
                activeSessionIdRef.current === targetSessionId
              ) {
                setMessages(finalData.messages);
              }
            }
          } catch {
            if (!ctrl.signal.aborted) {
              setErrorMsg(translations[localeRef.current].chatInterrupted);
              setMessages((prev) => prev.filter((msg) =>
                msg.id !== liveId || msg.content || msg.parts?.length
              ));
            }
          } finally {
            if (abortControllerRef.current === ctrl) {
              abortControllerRef.current = null;
              setRunningSessionIds((prev) => {
                const next = new Set(prev);
                next.delete(targetSessionId);
                return next;
              });
              isStreamingRef.current = false;
              setStreaming(false);
            }
          }
        }
      })
      .catch(() => {
        if (
          !cancelled &&
          activeSessionIdRef.current === targetSessionId &&
          !isStreamingRef.current
        ) {
          loadedSessionIdRef.current = targetSessionId;
          setSessionLoadedNonce((n) => n + 1);
          setErrorMsg(
            localeRef.current === "vi"
              ? "Không tải được tin nhắn của cuộc trò chuyện này. Hãy thử lại."
              : "Could not load messages for this conversation. Please try again."
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeSessionId]);

  const fetchFollowups = useCallback(
    async (
      sessionId: string,
      userText: string,
      assistantText: string,
      mode: TutorMode
    ) => {
      if (!assistantText.trim() || assistantText.length < 40) return;
      followupAbortRef.current?.abort();
      const ctrl = new AbortController();
      followupAbortRef.current = ctrl;
      try {
        const res = await fetch("/api/ai/followups", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ctrl.signal,
          body: JSON.stringify({
            documentId,
            userMessage: userText.slice(0, 1800),
            assistantMessage: assistantText.slice(0, 5500),
            tutorMode: mode,
            locale,
            providerId: selectedProviderId || undefined,
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (
          !ctrl.signal.aborted &&
          activeSessionIdRef.current === sessionId &&
          Array.isArray(data.suggestions)
        ) {
          setFollowups(data.suggestions);
        }
      } catch {
        // non-fatal
      }
    },
    [documentId, locale, selectedProviderId]
  );

  const handleStopStreaming = useCallback(async () => {
    const sid = activeSessionIdRef.current;
    if (!sid || stoppingRef.current || !isStreamingRef.current) return;
    stoppingRef.current = true;
    abortControllerRef.current?.abort();
    const stop = new AbortController();
    abortControllerRef.current = stop;
    const query = `?sessionId=${encodeURIComponent(sid)}`;
    try {
      const response = await fetch(`/api/ai/chat${query}`, { method: "DELETE" });
      if (!response.ok) throw new Error();
      const detail = await fetch(`/api/ai/sessions${query}`, { signal: stop.signal });
      if (!detail.ok) throw new Error();
      const data = await detail.json();
      if (!stop.signal.aborted && data.messages) setMessages(data.messages);
    } catch {
      if (!stop.signal.aborted) {
        setErrorMsg(translations[localeRef.current].chatStopFailed);
        const snapshot = beforeSendRef.current;
        if (snapshot) {
          setMessages((prev) => prev.at(-1)?.content ? prev : snapshot);
        }
      }
    } finally {
      if (abortControllerRef.current === stop) {
        abortControllerRef.current = null;
        stoppingRef.current = false;
        beforeSendRef.current = null;
        isStreamingRef.current = false;
        setStreaming(false);
        setRunningSessionIds((prev) => {
          const next = new Set(prev);
          next.delete(sid);
          return next;
        });
      }
    }
  }, []);

  const sendMessageImpl = useCallback(
    async (
      textToSend: string,
      opts?: ReaderSendOptions
    ) => {
      const isEditTurn = Boolean(opts?.editMessageId);
      const isRegenerateTurn = Boolean(opts?.regenerate || opts?.regenerateMessageId);
      // Video shortcuts should neither send nor discard the unfinished composer draft.
      const isNormalTurn = !isEditTurn && !isRegenerateTurn && !opts?.preserveDraft;

      const useImage =
        opts?.overrideImage !== undefined
          ? opts.overrideImage
          : isNormalTurn
            ? attachedImage
            : null;

      const useAttachments = isNormalTurn ? attachments : [];
      const usePinnedContexts = isNormalTurn ? pinnedContexts : [];
      const slashParsed = isNormalTurn ? matchSlashCommand(textToSend, pluginCommands) : null;
      const expandedText = slashParsed
        ? slashParsed.cmd.buildPrompt(slashParsed.arg, locale, currentUnit)
        : textToSend;

      // Resolve live visual page snapshot (explicitly captured or autoPageVision)
      let effectivePageSnapshot = isNormalTurn ? pageSnapshot : null;
      const effectiveSnapshotUnit = isNormalTurn ? pageSnapshotUnit : null;

      const trimmed =
        expandedText.trim() ||
        (useImage || useAttachments.length > 0 || effectivePageSnapshot
          ? locale === "vi"
            ? "Hãy phân tích và giải thích tệp/hình ảnh đính kèm này theo ngữ cảnh tài liệu."
            : "Analyze and explain the attached file(s)/image in context of the document."
          : "");
      const sessionId = activeSessionIdRef.current;
      if (!trimmed || isStreamingRef.current || !sessionId) return;

      const viewEpoch = uploadEpochRef.current;
      const effectiveRuntimeOpts: ChatRuntimeOptions = slashParsed?.cmd.runtimePatch
        ? { ...runtimeOptions, ...slashParsed.cmd.runtimePatch }
        : runtimeOptions;

      const useSelection =
        opts?.overrideSelection !== undefined
          ? opts.overrideSelection
          : isRegenerateTurn
            ? lastUserSelectionRef.current
            : isEditTurn
              ? null
              : attachedSelection;

      const rawScope =
        opts?.overrideScope ?? slashParsed?.cmd.overrideScope ?? scope;
      const effectiveScope: "selection" | "unit" | "book" = useSelection
        ? "selection"
        : rawScope === "selection"
          ? lastNonSelectionScopeRef.current
          : rawScope;

      const useUnit =
        opts?.overrideUnit ??
        useSelection?.unitIndex ??
        (effectivePageSnapshot ? effectiveSnapshotUnit ?? currentUnit : currentUnit);

      const effectiveProviderId = opts?.overrideProviderId || selectedProviderId;
      const currentProv =
        providers.find((p) => p.id === effectiveProviderId) || providers[0];
      if (
        !effectivePageSnapshot &&
        isNormalTurn &&
        (effectiveRuntimeOpts.autoPageVision ||
          slashParsed?.cmd.capturePageIfPossible) &&
        currentProv?.capabilities?.supportsVision &&
        onCaptureCurrentPage
      ) {
        try {
          effectivePageSnapshot = await onCaptureCurrentPage();
        } catch {
          effectivePageSnapshot = null;
        }
      }

      if (viewEpoch !== uploadEpochRef.current || activeSessionIdRef.current !== sessionId) return;
      if (isNormalTurn) {
        lastUserSelectionRef.current = useSelection ?? null;
      }

      setErrorMsg(null);
      setFollowups([]);
      followupAbortRef.current?.abort();
      isStreamingRef.current = true;
      setStreaming(true);
      setRunningSessionIds((prev) => {
        const next = new Set(prev);
        next.add(sessionId);
        return next;
      });
      setFailedTurn(null);
      const previousInput = input;
      const restoreTurn = () => {
        const draft = previousInput || (isNormalTurn ? textToSend : "");
        setFailedTurn({ text: textToSend, draft, options: opts });
        if (isNormalTurn) setInput((current) => current || draft);
      };
      if (isNormalTurn) setInput((current) => current === input ? "" : current);
      const messagesSnapshot = messagesRef.current;
      beforeSendRef.current = messagesSnapshot;
      const ctrl = new AbortController();
      abortControllerRef.current = ctrl;

      const tempUserId = `tmp-u-${Date.now()}`;
      const tempAssistantId = `tmp-a-${Date.now()}`;
      let liveAssistantId = tempAssistantId;
      const tempAssistantMsg: ChatMessageItem = {
        id: tempAssistantId,
        role: "assistant",
        content: "",
        citations: [],
      };

      if (opts?.editMessageId) {
        const tempUserMsg: ChatMessageItem = {
          id: tempUserId,
          role: "user",
          content: trimmed,
          citations: [],
        };
        setMessages((prev) => {
          const idx = prev.findIndex((m) => m.id === opts.editMessageId);
          const prefix = idx >= 0 ? prev.slice(0, idx) : prev;
          return [...prefix, tempUserMsg, tempAssistantMsg];
        });
      } else if (opts?.regenerateMessageId) {
        setMessages((prev) => {
          const idx = prev.findIndex((m) => m.id === opts.regenerateMessageId);
          const prefix = idx >= 0 ? prev.slice(0, idx) : prev;
          return [...prefix, tempAssistantMsg];
        });
      } else if (opts?.regenerate) {
        setMessages((prev) => {
          const copy = [...prev];
          if (copy.length > 0 && copy[copy.length - 1].role === "assistant") {
            copy.pop();
          }
          return [...copy, tempAssistantMsg];
        });
      } else {
        const tempUserMsg: ChatMessageItem = {
          id: tempUserId,
          role: "user",
          content: trimmed,
          contextSnippet: useSelection?.text?.slice(0, 280) || null,
          imageDataUrl: useImage || null,
          attachments: useAttachments.length > 0 ? useAttachments : undefined,
          citations: [],
        };
        setMessages((prev) => [...prev, tempUserMsg, tempAssistantMsg]);
      }

      try {
        const res = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ctrl.signal,
          body: JSON.stringify({
            documentId,
            sessionId,
            message: trimmed,
            scope: effectiveScope,
            mode: tutorMode,
            currentUnit: useUnit,
            selectedText: useSelection?.text,
            selectedUnitLabel: useSelection?.unitLabel,
            includeNotes,
            regenerate: Boolean(opts?.regenerate || opts?.regenerateMessageId),
            regenerateMessageId: opts?.regenerateMessageId || undefined,
            imageDataUrl: useImage || undefined,
            pageSnapshotDataUrl: effectivePageSnapshot || undefined,
            providerId: effectiveProviderId || undefined,
            locale,
            streamFormat: "events",
            runtimeOptions: effectiveRuntimeOpts,
            customSystemPrompt,
            pinnedContexts:
              usePinnedContexts.length > 0 ? usePinnedContexts : undefined,
            attachments:
              useAttachments.length > 0 ? useAttachments : undefined,
            editMessageId: opts?.editMessageId || undefined,
            studioContext: studioContextRef.current,
          }),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || `HTTP ${res.status}`);
        }

        const citationsHeader = res.headers.get("X-Pagewise-Citations");
        let parsedCitations: ChatCitation[] = [];
        if (citationsHeader) {
          try {
            parsedCitations = JSON.parse(decodeURIComponent(citationsHeader));
          } catch {
            // ignore
          }
        }

        const sessionTitleHeader = res.headers.get("X-Pagewise-Session-Title");
        if (sessionTitleHeader) {
          try {
            const decodedTitle = decodeURIComponent(sessionTitleHeader);
            if (decodedTitle) {
              setSessions((prev) =>
                prev.map((s) =>
                  s.id === sessionId
                    ? { ...s, title: decodedTitle, mode: tutorMode }
                    : s
                )
              );
            }
          } catch {
            // ignore
          }
        }

        const reply = await consumeChatReply(res, {
          initialId: tempAssistantId,
          initialCitations: parsedCitations,
          locale,
          signal: ctrl.signal,
          onViewerNavigate: onNavigate,
          onUiAction: (action) => onUiActionRef.current?.(action),
          onSessionTitle: (title) => {
            setSessions((prev) => prev.map((s) =>
              s.id === sessionId ? { ...s, title, mode: tutorMode } : s
            ));
          },
          onUpdate(snapshot, userId) {
            const previousId = liveAssistantId;
            liveAssistantId = snapshot.id;
            setMessages((prev) => prev.map((m) => {
              if (m.id === tempUserId && userId) return { ...m, id: userId };
              return m.id === previousId ? { ...m, ...snapshot } : m;
            }));
            opts?.onStreamChunk?.();
          },
        });
        if (ctrl.signal.aborted) return;
        if (reply.error) setErrorMsg(reply.error);

        // Reconcile IDs and siblings before unlocking, including after a partial stream.
        const detail = await fetch(
          `/api/ai/sessions?sessionId=${encodeURIComponent(sessionId)}`,
          { signal: ctrl.signal }
        ).then((r) => r.ok ? r.json() : null).catch(() => null);
        if (ctrl.signal.aborted || activeSessionIdRef.current !== sessionId) return;
        if (detail?.messages && !detail.activeRuns?.length) setMessages(detail.messages);
        if (!reply.visible && !detail?.messages?.some((m: ChatMessageItem) => m.id === reply.messageId)) {
          if (!detail?.messages) setMessages(messagesSnapshot);
          restoreTurn();
          return;
        }
        if (isNormalTurn) {
          setAttachedSelection(null);
          setAttachedImage(null);
          setAttachments([]);
          setPageSnapshot(null);
          setPageSnapshotUnit(null);
          setScope((prev) => prev === "selection" ? lastNonSelectionScopeRef.current : prev);
        }
        if (!reply.error && reply.content.trim()) {
          void fetchFollowups(sessionId, trimmed, reply.content, tutorMode);
        }
      } catch (err) {
        if (ctrl.signal.aborted) return;
        setErrorMsg(err instanceof Error ? err.message : translations[locale].chatInterrupted);
        setMessages(messagesSnapshot);
        restoreTurn();
      } finally {
        if (abortControllerRef.current === ctrl) {
          abortControllerRef.current = null;
          beforeSendRef.current = null;
          isStreamingRef.current = false;
          setStreaming(false);
          setRunningSessionIds((prev) => {
            const next = new Set(prev);
            next.delete(sessionId);
            return next;
          });
        }
      }
    },
    [
      attachedImage,
      attachedSelection,
      attachments,
      currentUnit,
      pluginCommands,
      customSystemPrompt,
      documentId,
      fetchFollowups,
      includeNotes,
      input,
      locale,
      onCaptureCurrentPage,
      onNavigate,
      pageSnapshot,
      pageSnapshotUnit,
      pinnedContexts,
      providers,
      runtimeOptions,
      scope,
      selectedProviderId,
      tutorMode,
    ]
  );

  const sendMessage = useCallback(
    async (
      textToSend: string,
      opts?: ReaderSendOptions
    ) => {
      // Synchronous guard against double Enter/click before React state reflects
      // the streaming flag. Also blocks sending while branch switch is in flight.
      if (
        sendInFlightRef.current ||
        branchSwitchRef.current ||
        uploadingAttachments
      ) {
        return;
      }
      const epoch = uploadEpochRef.current;
      sendInFlightRef.current = true;
      try {
        await sendMessageImpl(textToSend, opts);
      } finally {
        if (epoch === uploadEpochRef.current) sendInFlightRef.current = false;
      }
    },
    [sendMessageImpl, uploadingAttachments]
  );

  // Consume external pendingTrigger cleanly without dropping it if activeSessionId isn't ready yet
  const lastTriggerNonce = useRef<number>(0);
  useEffect(() => {
    if (!pendingTrigger || pendingTrigger.nonce === lastTriggerNonce.current) {
      return;
    }
    if (
      !activeSessionId ||
      uploadingAttachments ||
      streaming ||
      loadedSessionIdRef.current !== activeSessionId
    ) {
      return;
    }

    lastTriggerNonce.current = pendingTrigger.nonce;
    onConsumeTrigger?.();

    const { selection, customPrompt, imageDataUrl, overrideScope, unitIndex } =
      pendingTrigger;

    if (imageDataUrl) {
      setAttachedImage(imageDataUrl);
    }

    if (selection) {
      setAttachedSelection(selection);
      setScope("selection");
    } else if (overrideScope) {
      setAttachedSelection(null);
      if (overrideScope !== "selection") {
        lastNonSelectionScopeRef.current = overrideScope;
      }
      setScope(overrideScope);
    }

    if (customPrompt || imageDataUrl) {
      void sendMessage(customPrompt || "", {
        preserveDraft: videoStudy,
        overrideScope: selection ? "selection" : overrideScope || "book",
        overrideSelection: selection ?? null,
        overrideImage: imageDataUrl ?? null,
        overrideUnit: unitIndex ?? selection?.unitIndex ?? currentUnit,
      });
    }
  }, [
    pendingTrigger,
    videoStudy,
    activeSessionId,
    sessionLoadedNonce,
    uploadingAttachments,
    streaming,
    currentUnit,
    onConsumeTrigger,
    sendMessage,
  ]);

  const handleSelectSession = useCallback(
    (nextSessionId: string) => {
      if (nextSessionId === activeSessionIdRef.current) return;
      cancelPendingAsync();
      resetComposerContext();
      lastUserSelectionRef.current = null;
      setErrorMsg(null);
      // Never leave the previous conversation actionable while the next one
      // is loading; edit/regenerate would otherwise target the wrong session.
      setMessages([]);
      setFollowups([]);
      setIsEditingTitle(false);
      setActiveSessionId(nextSessionId);
    },
    [cancelPendingAsync, resetComposerContext]
  );

  const handleSelectTutorMode = useCallback((nextMode: TutorMode) => {
    setTutorMode(nextMode);
    const sid = activeSessionIdRef.current;
    if (!sid) return;
    setSessions((prev) =>
      prev.map((s) => (s.id === sid ? { ...s, mode: nextMode } : s))
    );
    fetch("/api/ai/sessions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: sid, mode: nextMode }),
    }).catch(() => {});
  }, []);

  const handleScopeChange = useCallback((nextScope: "unit" | "book") => {
    userChangedScopeRef.current = true;
    lastNonSelectionScopeRef.current = nextScope;
    setScope(nextScope);
    setAttachedSelection(null);
    saveReaderPreferences({ chatScope: nextScope });
  }, []);

  const handleClearSelection = useCallback(() => {
    setAttachedSelection(null);
    setScope(lastNonSelectionScopeRef.current);
  }, []);

  const handleCreateSession = useCallback(async (): Promise<string | null> => {
    cancelPendingAsync();
    resetComposerContext();
    lastUserSelectionRef.current = null;
    setIsEditingTitle(false);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/ai/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          title: newSessionLabel,
          mode: tutorMode,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      if (data.session) {
        sessionsRef.current = [data.session, ...sessionsRef.current];
        setSessions((prev) => [data.session, ...prev]);
        setActiveSessionId(data.session.id);
        setMessages([]);
        setFollowups([]);
        return data.session.id as string;
      }
      return null;
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to create session"
      );
      return null;
    }
  }, [
    cancelPendingAsync,
    documentId,
    newSessionLabel,
    resetComposerContext,
    tutorMode,
  ]);

  const activeSession = sessions.find((s) => s.id === activeSessionId) || null;

  const handleSaveRename = useCallback(async () => {
    if (!activeSessionId || savingTitle) return;
    const trimmed = editingTitle.trim();
    if (!trimmed) return;
    if (activeSession && trimmed === activeSession.title) {
      setIsEditingTitle(false);
      return;
    }

    setSavingTitle(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/ai/sessions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: activeSessionId, title: trimmed }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }
      const data = await res.json();
      const updatedTitle = data?.session?.title || trimmed;
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSessionId ? { ...s, title: updatedTitle } : s
        )
      );
      setIsEditingTitle(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to rename session"
      );
    } finally {
      setSavingTitle(false);
    }
  }, [activeSession, activeSessionId, editingTitle, savingTitle]);

  const handleDeleteSession = useCallback(async () => {
    if (!activeSessionId || sessionsRef.current.length <= 1) return;
    cancelPendingAsync();
    resetComposerContext();
    lastUserSelectionRef.current = null;
    setIsEditingTitle(false);
    setErrorMsg(null);
    const toDelete = activeSessionId;
    const nextList = sessionsRef.current.filter((s) => s.id !== toDelete);
    const nextActive = nextList[0]?.id || "";
    try {
      const res = await fetch(`/api/ai/sessions?sessionId=${toDelete}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `HTTP ${res.status}`);
      }
      sessionsRef.current = nextList;
      setSessions(nextList);
      if (nextActive) {
        setMessages([]);
        setActiveSessionId(nextActive);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to delete session"
      );
    }
  }, [activeSessionId, cancelPendingAsync, resetComposerContext]);

  const handleRegenerateMessage = useCallback(
    (
      messageId?: string,
      overrideProviderId?: string,
      onStreamChunk?: () => void
    ) => {
      const list = messagesRef.current;
      if (messageId) {
        const idx = list.findIndex((m) => m.id === messageId);
        const precedingUser =
          idx > 0
            ? [...list.slice(0, idx)].reverse().find((m) => m.role === "user")
            : [...list].reverse().find((m) => m.role === "user");
        if (!precedingUser) return;
        const isLatestAssistant =
          idx ===
          list.reduce((acc, m, i) => (m.role === "assistant" ? i : acc), -1);
        void sendMessage(precedingUser.content, {
          regenerate: true,
          regenerateMessageId: isLatestAssistant ? undefined : messageId,
          overrideProviderId,
          onStreamChunk,
        });
        return;
      }
      const lastUser = [...list].reverse().find((m) => m.role === "user");
      if (!lastUser) return;
      void sendMessage(lastUser.content, {
        regenerate: true,
        overrideProviderId,
        onStreamChunk,
      });
    },
    [sendMessage]
  );

  const handleRegenerateLast = useCallback(
    (onStreamChunk?: () => void) => {
      handleRegenerateMessage(undefined, undefined, onStreamChunk);
    },
    [handleRegenerateMessage]
  );

  const {
    handleTogglePinSession,
    handleUpdateRuntimeOptions,
    handleUpdateCustomSystemPrompt,
    handleUploadAttachments,
    removeAttachment,
    handleSwitchBranch,
    handleCaptureCurrentPage,
    addPinnedContext,
    removePinnedContext,
    clearAllPinnedContexts,
  } = useChatExtrasActions({
    currentUnit,
    attachments,
    capturingPage,
    onCaptureCurrentPage,
    activeSessionIdRef,
    runtimeOptionsRef,
    runtimePatchTimerRef,
    customPromptTimerRef,
    uploadEpochRef,
    uploadCountRef,
    isStreamingRef,
    branchSwitchRef,
    followupAbortRef,
    lastUserSelectionRef,
    setSessions,
    setRuntimeOptions,
    setCustomSystemPrompt,
    setAttachments,
    setUploadingAttachments,
    setErrorMsg,
    setFollowups,
    setMessages,
    setCapturingPage,
    setPageSnapshot,
    setPageSnapshotUnit,
    setPinnedContexts,
  });

  const handleEditMessage = useCallback(
    (messageId: string, nextContent: string) => {
      if (!nextContent.trim() || isStreamingRef.current) return;
      void sendMessage(nextContent, { editMessageId: messageId });
    },
    [sendMessage]
  );

  const activeProvider =
    providers.find((p) => p.id === selectedProviderId) || providers[0] || null;

  return {
    slashCommands: [...SLASH_COMMANDS, ...pluginCommands.filter((cmd) =>
      !SLASH_COMMANDS.some((item) => item.command === cmd.command)
    )],
    providers,
    activeProvider,
    selectedProviderId,
    setSelectedProviderId,
    sessions,
    activeSession,
    activeSessionId,
    messages,
    isEditingTitle,
    setIsEditingTitle,
    editingTitle,
    setEditingTitle,
    savingTitle,
    scope,
    tutorMode,
    runtimeOptions,
    customSystemPrompt,
    handleUpdateRuntimeOptions,
    handleUpdateCustomSystemPrompt,
    includeNotes,
    setIncludeNotes,
    attachedSelection,
    attachedImage,
    setAttachedImage,
    attachments,
    uploadingAttachments,
    handleUploadAttachments,
    removeAttachment,
    handleEditMessage,
    handleSwitchBranch,
    pageSnapshot,
    setPageSnapshot,
    pageSnapshotUnit,
    setPageSnapshotUnit,
    capturingPage,
    handleCaptureCurrentPage,
    pinnedContexts,
    addPinnedContext,
    removePinnedContext,
    clearAllPinnedContexts,
    runningSessionIds,
    handleTogglePinSession,
    input,
    setInput,
    streaming,
    errorMsg,
    followups,
    sendMessage,
    handleStopStreaming,
    handleSelectSession,
    handleSelectTutorMode,
    handleScopeChange,
    handleClearSelection,
    handleCreateSession,
    handleSaveRename,
    handleDeleteSession,
    retryFailedTurn: failedTurn && failedTurn.draft === input && !streaming
      ? (onStreamChunk?: () => void) => sendMessage(failedTurn.text, { ...failedTurn.options, onStreamChunk })
      : null,
    handleRegenerateLast,
    handleRegenerateMessage,
  };
}
