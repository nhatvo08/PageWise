import { useCallback } from "react";
import {
  consumeStatefulContinuationStream,
  sessionDraftKey,
  standaloneNewDraftKey,
  type HarnessStatefulResumeDetail,
} from "@/features/chat";
import { fetchSessionDetailApi } from "../api";
import { type ProviderRow } from "@/features/settings";
import type { StandaloneSlashCommand } from "../presets";
import type {
  StandaloneActiveRunSummary,
  StandaloneMessageItem,
  StandaloneRuntimeOptions,
} from "../types";
import { sendComparison } from "./sendComparison";
import { useChatConfiguration } from "./useChatConfiguration";
import type { StandaloneChatState } from "./useStandaloneChatState";
import {
  executeSingleModelStream,
  expandSlashCommand,
  resolveSendPreconditions,
  type SendMessageOpts,
} from "./useStandaloneSendHelpers";

interface UseStandaloneSendArgs {
  effectiveSlashCommands: StandaloneSlashCommand[];
  ensureSession: (overrideRuntime?: StandaloneRuntimeOptions) => Promise<string>;
  activeProvider: ProviderRow;
  compareProvider: ProviderRow;
  refreshSessions: ReturnType<typeof useChatConfiguration>["refreshSessions"];
  attachToActiveRuns: (
    sessionId: string,
    activeRuns: StandaloneActiveRunSummary[],
    baseMessages: StandaloneMessageItem[]
  ) => Promise<void>;
}

async function runSendMessageTurn(
  state: StandaloneChatState,
  args: UseStandaloneSendArgs,
  rawText: string,
  opts?: SendMessageOpts
) {
  const checked = resolveSendPreconditions(state, rawText, opts);
  if (!checked) return;

  const {
    attachments,
    attachedImage,
    workspaceRefs,
    locale,
    viewEpochRef,
    setRetryTurn,
    compareMode,
    selectedProviderId,
    compareProviderId,
    setErrorMsg,
    messagesRef,
    input,
    runtimeOptions,
    activeSessionIdRef,
    edits,
    setInput,
    setAttachments,
    setAttachedImage,
    markSessionRunning,
    viewStreamControllersRef,
    setMessages,
    customSystemPrompt,
  } = state;
  const {
    effectiveSlashCommands,
    ensureSession,
    activeProvider,
    compareProvider,
    refreshSessions,
    attachToActiveRuns,
  } = args;

  const epoch = viewEpochRef.current;
  const messagesSnapshot = messagesRef.current;
  const draftSnapshot = input || rawText;
  const attachmentsSnapshot = [...attachments];
  const imageSnapshot = attachedImage;
  setErrorMsg(null);

  const { messageToSend, effectiveRuntime } = expandSlashCommand(
    checked.trimmed,
    runtimeOptions,
    effectiveSlashCommands,
    locale,
    opts
  );

  const newSession = !activeSessionIdRef.current;
  const draftKeyBeforeSend = activeSessionIdRef.current
    ? sessionDraftKey(activeSessionIdRef.current)
    : standaloneNewDraftKey(state.syncLocation);
  const retry = {
    text: rawText,
    preserveDraft: opts?.preserveDraft,
    regenerate: opts?.regenerate,
    editMessageId: opts?.editMessageId,
  };
  let sessionId: string;
  try {
    // Slash-command runtime toggles apply to this turn only; do not bake
    // them into a new session's persisted defaults.
    sessionId = await ensureSession();
    await edits.flush(sessionId);
    if (epoch !== viewEpochRef.current) return;
  } catch (err) {
    if (epoch !== viewEpochRef.current) return;
    if (!opts?.claimQueueItem) setRetryTurn(retry);
    setErrorMsg(
      err instanceof Error ? err.message : "Failed to initialize chat session"
    );
    return;
  }

  const normalTurn = !opts?.regenerate && !opts?.editMessageId;
  if (opts?.claimQueueItem && !opts.claimQueueItem()) return;
  const useDraft = normalTurn && !opts?.preserveDraft;
  const currentAttachments = useDraft ? attachments : [];
  const currentImage = useDraft ? attachedImage : null;
  const currentRefs = useDraft ? workspaceRefs : [];
  const restoreComposerDraft = () => {
    if (epoch !== viewEpochRef.current) return;
    setRetryTurn(retry);
    if (!useDraft) return;
    setInput((prev) => (prev.trim() ? prev : draftSnapshot));
    setAttachments((prev) => (prev.length > 0 ? prev : attachmentsSnapshot));
    setAttachedImage((prev) => prev ?? imageSnapshot);
  };

  if (useDraft) {
    state.drafts.clear(draftKeyBeforeSend);
    state.drafts.clear(sessionDraftKey(sessionId));
    setInput((value) => (value === input ? "" : value));
    setAttachments((prev) =>
      prev.filter((item) => !currentAttachments.includes(item))
    );
    setAttachedImage((prev) => (prev === currentImage ? null : prev));
  }

  markSessionRunning(sessionId, true);

  if (
    compareMode &&
    normalTurn &&
    selectedProviderId &&
    compareProviderId &&
    selectedProviderId !== compareProviderId
  ) {
    return await sendComparison({
      viewStreamControllersRef,
      sessionId,
      messageToSend,
      currentAttachments,
      currentImage,
      locale,
      selectedProviderId,
      activeProvider,
      compareProviderId,
      compareProvider,
      activeSessionIdRef,
      setMessages,
      effectiveRuntime,
      customSystemPrompt,
      currentRefs,
      opts,
      setErrorMsg,
      messagesSnapshot,
      restoreComposerDraft,
      refreshSessions,
      markSessionRunning,
    });
  }

  return await executeSingleModelStream({
    state,
    sessionId,
    newSession,
    messageToSend,
    effectiveRuntime,
    currentRefs,
    currentAttachments,
    currentImage,
    activeProvider,
    messagesSnapshot,
    restoreComposerDraft,
    refreshSessions,
    attachToActiveRuns,
    opts,
  });
}

export function useStandaloneSend(
  state: StandaloneChatState,
  {
    effectiveSlashCommands,
    ensureSession,
    activeProvider,
    compareProvider,
    refreshSessions,
    attachToActiveRuns,
  }: UseStandaloneSendArgs
) {
  const { sendInFlightRef, viewEpochRef } = state;

  const sendMessage = useCallback(
    async (rawText: string, opts?: SendMessageOpts) => {
      // A synchronous lock closes the window before React state reflects
      // `streaming` (notably while a brand-new session is being created).
      if (sendInFlightRef.current) return;
      const epoch = viewEpochRef.current;
      sendInFlightRef.current = true;
      try {
        await runSendMessageTurn(
          state,
          {
            effectiveSlashCommands,
            ensureSession,
            activeProvider,
            compareProvider,
            refreshSessions,
            attachToActiveRuns,
          },
          rawText,
          opts
        );
      } finally {
        if (epoch === viewEpochRef.current) sendInFlightRef.current = false;
      }
    },
    [
      state,
      effectiveSlashCommands,
      ensureSession,
      activeProvider,
      compareProvider,
      refreshSessions,
      attachToActiveRuns,
      sendInFlightRef,
      viewEpochRef,
    ]
  );

  const resumeStatefulRun = useCallback(
    async (detail: HarnessStatefulResumeDetail, onChunk?: () => void) => {
      const sessionId = state.activeSessionIdRef.current;
      if (!sessionId || sessionId !== detail.sessionId || sendInFlightRef.current ||
          state.viewStreamControllersRef.current.length || state.stopPendingRef.current) return;
      const epoch = viewEpochRef.current;
      sendInFlightRef.current = true;
      state.setErrorMsg(null);
      state.markSessionRunning(sessionId, true);
      const ctrl = new AbortController();
      state.viewStreamControllersRef.current = [ctrl];
      try {
        const res = await consumeStatefulContinuationStream({
          detail,
          locale: state.locale,
          signal: ctrl.signal,
          setMessages: state.setMessages,
          onChunk,
        });
        if (ctrl.signal.aborted || epoch !== viewEpochRef.current) return;
        if (res.error) state.setErrorMsg(res.error);
        const updated = await fetchSessionDetailApi(sessionId).catch(() => null);
        if (!ctrl.signal.aborted && updated && !updated.activeRuns.length) {
          state.setMessages(updated.messages);
        }
        void refreshSessions();
      } catch (err) {
        if (!ctrl.signal.aborted && epoch === viewEpochRef.current) {
          state.setErrorMsg(err instanceof Error ? err.message : String(err));
        }
      } finally {
        if (epoch === viewEpochRef.current) {
          sendInFlightRef.current = false;
          if (state.viewStreamControllersRef.current[0] === ctrl) {
            state.viewStreamControllersRef.current = [];
            state.markSessionRunning(sessionId, false);
          }
        }
      }
    },
    [refreshSessions, sendInFlightRef, state, viewEpochRef]
  );

  return { sendMessage, resumeStatefulRun };
}
