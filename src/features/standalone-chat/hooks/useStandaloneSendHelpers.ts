import {
  extractLeadingSkillTokens,
  sanitizeChatRuntimeOptions,
  type ChatAttachmentItem,
} from "@/features/chat";
import { type ProviderRow } from "@/features/settings";
import { fetchSessionDetailApi } from "../api";
import { matchStandaloneSlashCommand, type StandaloneSlashCommand } from "../presets";
import type {
  StandaloneActiveRunSummary,
  StandaloneMessageItem,
  StandaloneRuntimeOptions,
  WorkspaceRefItem,
} from "../types";
import { receiveReply } from "./receive-reply";
import type { StandaloneChatState } from "./useStandaloneChatState";

export interface SendMessageOpts {
  preserveDraft?: boolean;
  claimQueueItem?: () => boolean;
  regenerate?: boolean;
  editMessageId?: string;
  onChunk?: () => void;
}

export function resolveSendPreconditions(
  state: StandaloneChatState,
  rawText: string,
  opts?: SendMessageOpts
): { trimmed: string } | null {
  const {
    attachments,
    attachedImage,
    workspaceRefs,
    locale,
    streaming,
    loadingMessages,
    uploadCountRef,
    branchPendingRef,
    stopPendingRef,
    setRetryTurn,
    compareMode,
    selectedProviderId,
    compareProviderId,
    setErrorMsg,
  } = state;

  const hasComposerContext =
    attachments.length > 0 || Boolean(attachedImage) || workspaceRefs.length > 0;
  const fallbackPrompt =
    locale === "vi"
      ? "Hãy phân tích và sử dụng ngữ cảnh/tệp đính kèm này để trả lời câu hỏi của tôi."
      : "Analyze and use the attached context/file(s) to answer my question.";
  const trimmed =
    rawText.trim() || (!opts?.regenerate && hasComposerContext ? fallbackPrompt : "");

  if (!trimmed && !opts?.regenerate) return null;
  if (
    streaming ||
    loadingMessages ||
    uploadCountRef.current ||
    branchPendingRef.current ||
    stopPendingRef.current
  ) {
    return null;
  }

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
    return null;
  }

  return { trimmed };
}

export function expandSlashCommand(
  trimmed: string,
  runtimeOptions: StandaloneRuntimeOptions,
  effectiveSlashCommands: StandaloneSlashCommand[],
  locale: "vi" | "en",
  opts?: SendMessageOpts
) {
  let messageToSend = trimmed;
  let effectiveRuntime = sanitizeChatRuntimeOptions({ ...runtimeOptions });
  if (opts?.regenerate || opts?.editMessageId) {
    return { messageToSend, effectiveRuntime };
  }
  const parsed = extractLeadingSkillTokens(trimmed);
  if (parsed.commands.length === 0) {
    return { messageToSend, effectiveRuntime };
  }

  const matchedCmds = parsed.commands
    .map((token) => effectiveSlashCommands.find((c) => c.command === token))
    .filter((c): c is StandaloneSlashCommand => Boolean(c));

  if (matchedCmds.length === 0) {
    return { messageToSend, effectiveRuntime };
  }

  for (const cmd of matchedCmds) {
    if (cmd.runtimePatch) {
      effectiveRuntime = sanitizeChatRuntimeOptions({
        ...effectiveRuntime,
        ...cmd.runtimePatch,
      });
    }
  }

  // Pure user-defined custom slash templates (without a backend skill/built-in directive)
  // still expand client-side so custom promptTemplate placeholders continue working.
  const first = matchedCmds[0];
  const isCustomOnly =
    matchedCmds.length === 1 &&
    (first.category === "custom" || first.isCustomized) &&
    !first.isSkill &&
    !first.skillSlug;
  if (isCustomOnly) {
    const matched = matchStandaloneSlashCommand(trimmed, effectiveSlashCommands);
    if (matched) {
      messageToSend = matched.cmd.buildPrompt(matched.arg, locale);
    }
  }

  return { messageToSend, effectiveRuntime };
}

function buildOptimisticMessages(
  prev: StandaloneMessageItem[],
  params: {
    opts?: SendMessageOpts;
    messageToSend: string;
    currentImage: string | null;
    currentAttachments: ChatAttachmentItem[];
    tempUserId: string;
    tempAssistantId: string;
    activeProvider: ProviderRow;
  }
): StandaloneMessageItem[] {
  const {
    opts,
    messageToSend,
    currentImage,
    currentAttachments,
    tempUserId,
    tempAssistantId,
    activeProvider,
  } = params;

  if (opts?.regenerate) {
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
  }

  if (opts?.editMessageId) {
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
  }

  return [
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
  ];
}

export async function executeSingleModelStream(params: {
  state: StandaloneChatState;
  sessionId: string;
  newSession: boolean;
  messageToSend: string;
  effectiveRuntime: StandaloneRuntimeOptions;
  currentRefs: WorkspaceRefItem[];
  currentAttachments: ChatAttachmentItem[];
  currentImage: string | null;
  activeProvider: ProviderRow;
  messagesSnapshot: StandaloneMessageItem[];
  restoreComposerDraft: () => void;
  refreshSessions: () => Promise<unknown>;
  attachToActiveRuns: (
    sessionId: string,
    activeRuns: StandaloneActiveRunSummary[],
    baseMessages: StandaloneMessageItem[]
  ) => Promise<void>;
  opts?: SendMessageOpts;
}) {
  const {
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
  } = params;
  const {
    locale,
    selectedProviderId,
    customSystemPrompt,
    activeSessionIdRef,
    viewStreamControllersRef,
    setMessages,
    setErrorMsg,
    markSessionRunning,
  } = state;

  const ctrl = new AbortController();
  viewStreamControllersRef.current = [ctrl];
  const tempUserId = `temp-u-${Date.now()}`;
  const tempAssistantId = `temp-a-${Date.now()}`;

  if (activeSessionIdRef.current === sessionId) {
    setMessages((prev) =>
      buildOptimisticMessages(prev, {
        opts,
        messageToSend,
        currentImage,
        currentAttachments,
        tempUserId,
        tempAssistantId,
        activeProvider,
      })
    );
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
      const errData = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || `HTTP ${res.status}`);
    }
    responseAccepted = true;

    const reply = await receiveReply(
      res,
      { assistantId: tempAssistantId, userId: tempUserId },
      { locale, signal: ctrl.signal, setMessages, onChunk: opts?.onChunk }
    );
    if (ctrl.signal.aborted) return;
    if (reply.error) setErrorMsg(reply.error);
    const detail = await fetchSessionDetailApi(sessionId).catch(() => null);
    if (ctrl.signal.aborted) return;
    const persisted = detail?.messages.some((msg) => msg.id === reply.messageId);
    if (detail && !detail.activeRuns.length && (!reply.visible || persisted)) setMessages(detail.messages);
    if (detail?.activeRuns.length && reply.error) {
      viewStreamControllersRef.current = [];
      detached = true;
      void attachToActiveRuns(sessionId, detail.activeRuns, detail.messages);
      return;
    }
    if (
      !reply.visible &&
      !detail?.activeRuns.length &&
      !persisted
    ) {
      if (!detail) setMessages(messagesSnapshot);
      restoreComposerDraft();
    }
    await refreshSessions();
  } catch (err) {
    if (ctrl.signal.aborted) {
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
}
