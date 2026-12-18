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
  type ChatStreamEvent,
  type PendingChatTrigger,
  type PinnedContextItem,
} from "../schemas";
import {
  applyStreamEvent,
  buildAccumulatorParts,
  createStreamAccumulator,
} from "../stream-client";
import { matchSlashCommand } from "../slash-commands";

interface UseChatSessionArgs {
  documentId: string;
  currentUnit: number;
  locale: "vi" | "en";
  newSessionLabel: string;
  pendingTrigger: PendingChatTrigger | null;
  onConsumeTrigger?: () => void;
  onNavigate?: (unitIndex: number, snippet?: string) => void;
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
  onConsumeTrigger,
  onNavigate,
  onCaptureCurrentPage,
}: UseChatSessionArgs) {
  const abortControllerRef = useRef<AbortController | null>(null);
  const followupAbortRef = useRef<AbortController | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const isStreamingRef = useRef(false);
  const activeSessionIdRef = useRef("");
  const sessionsRef = useRef<ChatSessionItem[]>([]);
  const lastNonSelectionScopeRef = useRef<"unit" | "book">("book");
  const lastUserSelectionRef = useRef<TextSelectionInfo | null>(null);
  const pendingRegeneratePrevRef = useRef<ChatMessageItem | null>(null);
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
  const [capturingPage, setCapturingPage] = useState(false);
  const [pinnedContexts, setPinnedContexts] = useState<PinnedContextItem[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [followups, setFollowups] = useState<string[]>([]);

  sessionsRef.current = sessions;
  activeSessionIdRef.current = activeSessionId;
  isStreamingRef.current = streaming;
  messagesRef.current = messages;

  const cancelPendingAsync = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    followupAbortRef.current?.abort();
    followupAbortRef.current = null;
    pendingRegeneratePrevRef.current = null;
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    isStreamingRef.current = false;
    setStreaming(false);
  }, []);

  const resetComposerContext = useCallback(() => {
    uploadEpochRef.current += 1;
    uploadCountRef.current = 0;
    setUploadingAttachments(false);
    setAttachedSelection(null);
    setAttachedImage(null);
    setAttachments([]);
    setPinnedContexts([]);
    setPageSnapshot(null);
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

  // Load messages when activeSessionId changes, never clobbering an active stream
  useEffect(() => {
    if (!activeSessionId) return;
    setIsEditingTitle(false);
    setFollowups([]);
    const sess = sessionsRef.current.find((s) => s.id === activeSessionId);
    if (sess?.mode) setTutorMode(sess.mode);
    setCustomSystemPrompt(sess?.customSystemPrompt ?? "");
    setRuntimeOptions({
      ...DEFAULT_CHAT_RUNTIME_OPTIONS,
      ...(sess?.settings ?? {}),
    });

    let cancelled = false;
    const targetSessionId = activeSessionId;
    fetch(`/api/ai/sessions?sessionId=${targetSessionId}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => {
        if (
          cancelled ||
          !data?.messages ||
          isStreamingRef.current ||
          activeSessionIdRef.current !== targetSessionId
        ) {
          return;
        }
        setMessages(data.messages);
      })
      .catch(() => {
        if (
          !cancelled &&
          activeSessionIdRef.current === targetSessionId &&
          !isStreamingRef.current
        ) {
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

  const handleStopStreaming = useCallback(() => {
    const stoppedSessionId = activeSessionIdRef.current;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    isStreamingRef.current = false;
    setStreaming(false);
    const prevRegen = pendingRegeneratePrevRef.current;
    pendingRegeneratePrevRef.current = null;
    // Remove empty placeholder if stopped before first token arrived,
    // restoring the previous assistant reply on aborted regenerate.
    setMessages((prev) => {
      const hadEmptyTemp = prev.some(
        (m) => m.id.startsWith("tmp-a-") && !m.content.trim() && !m.parts?.some((p) => p.type === "action-card")
      );
      const cleaned = prev.filter(
        (m) => !(m.id.startsWith("tmp-a-") && !m.content.trim() && !m.parts?.some((p) => p.type === "action-card"))
      );
      if (
        hadEmptyTemp &&
        prevRegen &&
        !cleaned.some((m) => m.id === prevRegen.id)
      ) {
        return [...cleaned, prevRegen];
      }
      return cleaned;
    });
    // The aborted request may have persisted a partial assistant message under
    // its real ID. Re-read once the server has flushed the abort so approval
    // cards and edit/regenerate use durable IDs.
    if (stoppedSessionId) {
      setTimeout(() => {
        if (
          activeSessionIdRef.current !== stoppedSessionId ||
          isStreamingRef.current ||
          branchSwitchRef.current
        ) {
          return;
        }
        fetch(`/api/ai/sessions?sessionId=${encodeURIComponent(stoppedSessionId)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (
              data?.messages &&
              activeSessionIdRef.current === stoppedSessionId &&
              !isStreamingRef.current
            ) {
              setMessages(data.messages);
            }
          })
          .catch(() => {});
      }, 350);
    }
  }, []);

  const sendMessageImpl = useCallback(
    async (
      textToSend: string,
      opts?: {
        overrideScope?: "selection" | "unit" | "book";
        overrideSelection?: TextSelectionInfo | null;
        overrideImage?: string | null;
        overrideUnit?: number;
        regenerate?: boolean;
        editMessageId?: string;
        onStreamChunk?: () => void;
      }
    ) => {
      const useImage =
        opts?.overrideImage !== undefined
          ? opts.overrideImage
          : opts?.regenerate
            ? null
            : attachedImage;

      const useAttachments = opts?.regenerate || opts?.editMessageId ? [] : attachments;
      const slashParsed =
        !opts?.regenerate && !opts?.editMessageId
          ? matchSlashCommand(textToSend)
          : null;
      const expandedText = slashParsed
        ? slashParsed.cmd.buildPrompt(slashParsed.arg, locale, currentUnit)
        : textToSend;

      const trimmed =
        expandedText.trim() ||
        (useImage || useAttachments.length > 0
          ? locale === "vi"
            ? "Hãy phân tích và giải thích tệp/hình ảnh đính kèm này theo ngữ cảnh tài liệu."
            : "Analyze and explain the attached file(s)/image in context of the document."
          : "");
      const sessionId = activeSessionIdRef.current;
      if (!trimmed || isStreamingRef.current || !sessionId) return;

      const effectiveRuntimeOpts: ChatRuntimeOptions = slashParsed?.cmd.runtimePatch
        ? { ...runtimeOptions, ...slashParsed.cmd.runtimePatch }
        : runtimeOptions;

      const useSelection =
        opts?.overrideSelection !== undefined
          ? opts.overrideSelection
          : opts?.regenerate
            ? lastUserSelectionRef.current
            : attachedSelection;

      const rawScope =
        opts?.overrideScope ?? slashParsed?.cmd.overrideScope ?? scope;
      const effectiveScope: "selection" | "unit" | "book" = useSelection
        ? "selection"
        : rawScope === "selection"
          ? lastNonSelectionScopeRef.current
          : rawScope;

      const useUnit =
        opts?.overrideUnit ?? useSelection?.unitIndex ?? currentUnit;

      // Resolve live visual page snapshot (explicitly captured or autoPageVision)
      let effectivePageSnapshot = opts?.regenerate ? null : pageSnapshot;
      const currentProv =
        providers.find((p) => p.id === selectedProviderId) || providers[0];
      if (
        !effectivePageSnapshot &&
        !opts?.regenerate &&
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

      if (!opts?.regenerate) {
        lastUserSelectionRef.current = useSelection ?? null;
      }

      setErrorMsg(null);
      setFollowups([]);
      followupAbortRef.current?.abort();
      isStreamingRef.current = true;
      setStreaming(true);
      const previousInput = input;
      if (!opts?.regenerate) setInput("");
      const messagesSnapshot = messagesRef.current;
      const previousAssistant =
        opts?.regenerate &&
        messagesRef.current.length > 0 &&
        messagesRef.current[messagesRef.current.length - 1].role === "assistant"
          ? messagesRef.current[messagesRef.current.length - 1]
          : null;
      pendingRegeneratePrevRef.current = previousAssistant;

      const ctrl = new AbortController();
      abortControllerRef.current = ctrl;
      let sawStreamContent = false;

      const tempUserId = `tmp-u-${Date.now()}`;
      const tempAssistantId = `tmp-a-${Date.now()}`;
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
            regenerate: Boolean(opts?.regenerate),
            imageDataUrl: useImage || undefined,
            pageSnapshotDataUrl: effectivePageSnapshot || undefined,
            providerId: selectedProviderId || undefined,
            locale,
            streamFormat: "events",
            runtimeOptions: effectiveRuntimeOpts,
            customSystemPrompt,
            pinnedContexts:
              pinnedContexts.length > 0 ? pinnedContexts : undefined,
            attachments:
              useAttachments.length > 0 ? useAttachments : undefined,
            editMessageId: opts?.editMessageId || undefined,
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

        const contentType = res.headers.get("content-type") || "";
        const isNdjson = contentType.includes("application/x-ndjson");
        const reader = res.body?.getReader();
        const decoder = new TextDecoder();
        const acc = createStreamAccumulator(tempAssistantId, parsedCitations);
        let ndjsonBuffer = "";

        const flushStream = () => {
          rafIdRef.current = null;
          const snapshotText = acc.content;
          const snapshotParts = buildAccumulatorParts(acc);
          const snapshotMeta = { ...acc.meta };
          const snapshotCitations = acc.citations;
          if (snapshotText.trim() || snapshotParts.length > 0) {
            pendingRegeneratePrevRef.current = null;
            sawStreamContent = true;
          }
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId
                ? {
                    ...m,
                    content: snapshotText,
                    citations: snapshotCitations,
                    parts: snapshotParts,
                    meta: snapshotMeta,
                  }
                : m
            )
          );
          opts?.onStreamChunk?.();
        };

        const processNdjsonLine = (line: string) => {
          const clean = line.trim();
          if (!clean) return;
          try {
            const ev = JSON.parse(clean) as ChatStreamEvent;
            applyStreamEvent(acc, ev, {
              onViewerNavigate: onNavigate,
              onSessionTitle: (title) => {
                setSessions((prev) =>
                  prev.map((s) =>
                    s.id === sessionId ? { ...s, title, mode: tutorMode } : s
                  )
                );
              },
            });
          } catch {
            // ignore malformed line
          }
        };

        if (reader) {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            const decoded = decoder.decode(value, { stream: true });
            if (isNdjson) {
              ndjsonBuffer += decoded;
              const lines = ndjsonBuffer.split("\n");
              ndjsonBuffer = lines.pop() ?? "";
              for (const line of lines) processNdjsonLine(line);
            } else {
              acc.content += decoded;
            }
            if (rafIdRef.current === null) {
              rafIdRef.current = requestAnimationFrame(flushStream);
            }
          }
          const tail = decoder.decode();
          if (tail) {
            if (isNdjson) ndjsonBuffer += tail;
            else acc.content += tail;
          }
          if (isNdjson && ndjsonBuffer.trim()) {
            processNdjsonLine(ndjsonBuffer);
          }
          if (rafIdRef.current !== null) {
            cancelAnimationFrame(rafIdRef.current);
            rafIdRef.current = null;
          }
          flushStream();
        }

        const accumulated = acc.content;
        if (acc.error && !accumulated.trim() && !acc.actionCards.length) {
          throw new Error(acc.error);
        }

        if (!accumulated.trim() && buildAccumulatorParts(acc).length === 0) {
          setMessages((prev) => {
            const cleaned = prev.filter((m) => m.id !== tempAssistantId);
            if (
              opts?.regenerate &&
              previousAssistant &&
              !cleaned.some((m) => m.id === previousAssistant.id)
            ) {
              return [...cleaned, previousAssistant];
            }
            return cleaned;
          });
          setErrorMsg(
            locale === "vi"
              ? "AI không trả về nội dung (có thể do lỗi API key, hết quota hoặc model không phản hồi)."
              : "AI returned an empty response (check API key, quota, or model configuration)."
          );
        } else {
          if (acc.messageId !== tempAssistantId) {
            setMessages((prev) => prev.map((m) =>
              m.id === tempAssistantId ? { ...m, id: acc.messageId } : m
            ));
          }
          // Clear attached selection, image, attachments, page snapshot & pins cleanly
          setAttachedSelection(null);
          setAttachedImage(null);
          setAttachments([]);
          setPageSnapshot(null);
          setPinnedContexts([]);
          setScope((prev) =>
            prev === "selection" ? lastNonSelectionScopeRef.current : prev
          );
          // Always reconcile real message IDs, stored parts, and branch sibling
          // metadata before re-enabling the action buttons/composer.
          try {
            const detailRes = await fetch(
              `/api/ai/sessions?sessionId=${encodeURIComponent(sessionId)}`
            );
            const data = detailRes.ok ? await detailRes.json() : null;
            if (
              data?.messages &&
              activeSessionIdRef.current === sessionId
            ) {
              setMessages(data.messages);
            }
          } catch {
            // The live state is still usable; a later refresh will reconcile.
          }
          void fetchFollowups(sessionId, trimmed, accumulated, tutorMode);
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to call AI provider"
        );
        if (!sawStreamContent) {
          // Failed before any streamed content (validation, HTTP error, or an
          // error event after an empty response): restore the exact prior UI.
          setMessages(messagesSnapshot);
        } else {
          setMessages((prev) => {
            const cleaned = prev.filter(
              (m) => m.id !== tempAssistantId && m.id !== tempUserId
            );
            // A failed regenerate must put the previous assistant reply back.
            if (
              opts?.regenerate &&
              previousAssistant &&
              !cleaned.some((m) => m.id === previousAssistant.id)
            ) {
              return [...cleaned, previousAssistant];
            }
            return cleaned;
          });
        }
        if (!opts?.regenerate && !previousInput) {
          setInput(trimmed);
        } else if (!opts?.regenerate) {
          setInput(previousInput);
        }
      } finally {
        // A stopped request may already have been replaced by a new send.
        // Only the current request is allowed to clear streaming state.
        if (abortControllerRef.current === ctrl) {
          abortControllerRef.current = null;
          pendingRegeneratePrevRef.current = null;
          isStreamingRef.current = false;
          setStreaming(false);
        }
      }
    },
    [
      attachedImage,
      attachedSelection,
      attachments,
      currentUnit,
      customSystemPrompt,
      documentId,
      fetchFollowups,
      includeNotes,
      input,
      locale,
      onCaptureCurrentPage,
      onNavigate,
      pageSnapshot,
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
      opts?: {
        overrideScope?: "selection" | "unit" | "book";
        overrideSelection?: TextSelectionInfo | null;
        overrideImage?: string | null;
        overrideUnit?: number;
        regenerate?: boolean;
        editMessageId?: string;
        onStreamChunk?: () => void;
      }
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
      sendInFlightRef.current = true;
      try {
        await sendMessageImpl(textToSend, opts);
      } finally {
        sendInFlightRef.current = false;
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
    if (!activeSessionId || streaming) return;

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
        overrideScope: selection ? "selection" : overrideScope || "book",
        overrideSelection: selection ?? null,
        overrideImage: imageDataUrl ?? null,
        overrideUnit: unitIndex ?? selection?.unitIndex ?? currentUnit,
      });
    }
  }, [
    pendingTrigger,
    activeSessionId,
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

  const handleCreateSession = useCallback(async () => {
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
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to create session"
      );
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

  const handleRegenerateLast = useCallback((onStreamChunk?: () => void) => {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    if (!lastUser) return;
    void sendMessage(lastUser.content, { regenerate: true, onStreamChunk });
  }, [messages, sendMessage]);

  const handleUpdateRuntimeOptions = useCallback(
    (patch: Partial<ChatRuntimeOptions>) => {
      setRuntimeOptions((prev) => {
        const next = { ...prev, ...patch };
        const sid = activeSessionIdRef.current;
        if (sid) {
          setSessions((list) =>
            list.map((s) => (s.id === sid ? { ...s, settings: next } : s))
          );
          fetch("/api/ai/sessions", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId: sid, settings: next }),
          }).catch(() => {});
        }
        return next;
      });
    },
    []
  );

  const customPromptTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const handleUpdateCustomSystemPrompt = useCallback((value: string) => {
    setCustomSystemPrompt(value);
    const sid = activeSessionIdRef.current;
    if (!sid) return;
    setSessions((list) =>
      list.map((s) =>
        s.id === sid ? { ...s, customSystemPrompt: value } : s
      )
    );
    if (customPromptTimerRef.current) {
      clearTimeout(customPromptTimerRef.current);
    }
    customPromptTimerRef.current = setTimeout(() => {
      fetch("/api/ai/sessions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: sid, customSystemPrompt: value }),
      }).catch(() => {});
    }, 500);
  }, []);

  const handleUploadAttachments = useCallback(async (files: File[]) => {
    if (files.length === 0) return;
    const remainingSlots = Math.max(0, 5 - attachments.length);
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
          const fd = new FormData();
          fd.append("file", file);
          const res = await fetch("/api/ai/chat/attachments", {
            method: "POST",
            body: fd,
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            throw new Error(data.error || `Upload failed (${res.status})`);
          }
          if (data.attachment) uploaded.push(data.attachment);
        } catch (err) {
          uploadError =
            err instanceof Error ? err.message : "Failed to upload attachment";
          break;
        }
      }
    } finally {
      if (uploadEpoch === uploadEpochRef.current) {
        if (uploaded.length > 0) {
          setAttachments((prev) => [...prev, ...uploaded].slice(0, 5));
        }
        if (uploadError) setErrorMsg(uploadError);
        uploadCountRef.current = Math.max(0, uploadCountRef.current - 1);
        if (uploadCountRef.current === 0) setUploadingAttachments(false);
      }
    }
  }, [attachments.length]);

  const removeAttachment = useCallback((id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const handleEditMessage = useCallback(
    (messageId: string, nextContent: string) => {
      if (!nextContent.trim() || isStreamingRef.current) return;
      void sendMessage(nextContent, { editMessageId: messageId });
    },
    [sendMessage]
  );

  const handleSwitchBranch = useCallback(async (targetMessageId: string) => {
    const sid = activeSessionIdRef.current;
    if (!sid || isStreamingRef.current || branchSwitchRef.current) return;
    branchSwitchRef.current = true;
    followupAbortRef.current?.abort();
    setFollowups([]);
    try {
      const res = await fetch("/api/ai/sessions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: sid,
          activeBranchMessageId: targetMessageId,
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (
        Array.isArray(data.messages) &&
        activeSessionIdRef.current === sid &&
        !isStreamingRef.current
      ) {
        setMessages(data.messages);
        lastUserSelectionRef.current = null;
      }
    } catch {
      // ignore
    } finally {
      branchSwitchRef.current = false;
    }
  }, []);

  const handleCaptureCurrentPage = useCallback(async () => {
    if (!onCaptureCurrentPage || capturingPage) return;
    const captureEpoch = uploadEpochRef.current;
    const sessionIdAtStart = activeSessionIdRef.current;
    setCapturingPage(true);
    try {
      const dataUrl = await onCaptureCurrentPage();
      if (
        dataUrl &&
        captureEpoch === uploadEpochRef.current &&
        activeSessionIdRef.current === sessionIdAtStart
      ) {
        setPageSnapshot(dataUrl);
      }
    } finally {
      setCapturingPage(false);
    }
  }, [capturingPage, onCaptureCurrentPage]);

  const addPinnedContext = useCallback((item: PinnedContextItem) => {
    setPinnedContexts((prev) =>
      prev.some((p) => p.id === item.id) ? prev : [...prev.slice(0, 9), item]
    );
  }, []);

  const removePinnedContext = useCallback((id: string) => {
    setPinnedContexts((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const activeProvider =
    providers.find((p) => p.id === selectedProviderId) || providers[0] || null;

  return {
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
    capturingPage,
    handleCaptureCurrentPage,
    pinnedContexts,
    addPinnedContext,
    removePinnedContext,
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
    handleRegenerateLast,
  };
}
