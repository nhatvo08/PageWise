import { useCallback } from "react";
import type { TutorMode } from "@/contracts";
import { type ChatCitation, type ChatMessageItem, type ChatRuntimeOptions } from "../schemas";
import { translations } from "@/lib/i18n/translations";
import { consumeChatReply } from "../stream-reply";
import { matchSlashCommand } from "../slash-commands";
import type { ReaderSendOptions } from "./useReaderChatState";
import type { ReaderChatState } from "./useReaderChatState";

interface UseReaderSendArgs {
  fetchFollowups: (sessionId: string, userText: string, assistantText: string, mode: TutorMode) => Promise<void>;
}

export function useReaderSend(
  {
    attachedImage, attachments, pinnedContexts, pluginCommands, locale, currentUnit,
    pageSnapshot, pageSnapshotUnit, activeSessionIdRef, isStreamingRef, creatingSession,
    deletingSession, uploadEpochRef, runtimeOptions, lastUserSelectionRef, attachedSelection,
    scope, lastNonSelectionScopeRef, selectedProviderId, providers, onCaptureCurrentPage,
    branchSwitchRef, setErrorMsg, setFollowups, followupAbortRef, setStreaming,
    setRunningSessionIds, setFailedTurn, input, setInput, messagesRef, beforeSendRef,
    abortControllerRef, setMessages, documentId, tutorMode, includeNotes, customSystemPrompt,
    studioContextRef, setSessions, onNavigate, onUiActionRef, setAttachedSelection,
    setAttachedImage, setAttachments, setPageSnapshot, setPageSnapshotUnit, setScope,
    loadedSessionId, sendInFlightRef, uploadingAttachments, studyMode,
  }: ReaderChatState,
  { fetchFollowups }: UseReaderSendArgs
) {
  const sendMessageImpl = useCallback(
    async (
      textToSend: string,
      opts?: ReaderSendOptions
    ) => {
      const isEditTurn = Boolean(opts?.editMessageId);
      const isRegenerateTurn = Boolean(opts?.regenerate || opts?.regenerateMessageId);
      // Study material shortcuts should neither send nor discard the unfinished composer draft.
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
      if (!trimmed || isStreamingRef.current || !sessionId || creatingSession.current || deletingSession.current) return;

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

      if (viewEpoch !== uploadEpochRef.current || activeSessionIdRef.current !== sessionId ||
          isStreamingRef.current || branchSwitchRef.current) return;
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
            commandId: slashParsed?.cmd.id === "summarize" ? "summarize" : undefined,
            scope: effectiveScope,
            mode: tutorMode,
            currentUnit: useUnit,
            selectedText: useSelection?.text,
            selectedUnitLabel: useSelection?.unitLabel,
            includeNotes,
            studyMode: Boolean(studyMode),
            escapeHatch: Boolean(opts?.escapeHatch),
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
        if (!reply.visible && !detail?.activeRuns?.length && !detail?.messages?.some((m: ChatMessageItem) => m.id === reply.messageId)) {
          if (!detail?.messages) setMessages(messagesSnapshot);
          restoreTurn();
          return;
        }
        if (isNormalTurn) {
          setAttachedSelection(null);
          setAttachedImage((prev) => prev === useImage ? null : prev);
          setAttachments((prev) => prev.filter((item) => !useAttachments.includes(item)));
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
      attachedImage, attachments, pinnedContexts, pluginCommands, locale, currentUnit,
      pageSnapshot, pageSnapshotUnit, activeSessionIdRef, isStreamingRef, creatingSession,
      deletingSession, uploadEpochRef, runtimeOptions, lastUserSelectionRef, attachedSelection,
      scope, lastNonSelectionScopeRef, selectedProviderId, providers, onCaptureCurrentPage,
      branchSwitchRef, setErrorMsg, setFollowups, followupAbortRef, setStreaming,
      setRunningSessionIds, setFailedTurn, input, setInput, messagesRef, beforeSendRef,
      abortControllerRef, setMessages, documentId, tutorMode, includeNotes, customSystemPrompt,
      studioContextRef, onNavigate, setSessions, onUiActionRef, setAttachedSelection,
      setAttachedImage, setAttachments, setPageSnapshot, setPageSnapshotUnit, setScope,
      fetchFollowups, studyMode,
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
        !loadedSessionId || loadedSessionId !== activeSessionIdRef.current ||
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
    [
      loadedSessionId, activeSessionIdRef, sendInFlightRef, branchSwitchRef,
      uploadingAttachments, uploadEpochRef, sendMessageImpl,
    ]
  );

  return { sendMessage };
}
