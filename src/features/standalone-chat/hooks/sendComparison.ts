import { type ChatAttachmentItem, type ChatMessageItem } from "@/features/chat";
import { type ProviderRow } from "@/features/settings";
import { fetchSessionDetailApi, prepareCompareTurnApi } from "../api";
import type { StandaloneMessageItem, WorkspaceRefItem } from "../types";
import { receiveReply } from "./receive-reply";
import type { ChatRuntimeOptions } from "@/features/chat";
import { useChatConfiguration } from "./useChatConfiguration";

interface SendComparisonArgs {
  viewStreamControllersRef: React.RefObject<AbortController[]>;
  sessionId: string;
  messageToSend: string;
  currentAttachments: ChatAttachmentItem[];
  currentImage: string | null;
  locale: 'vi' | 'en';
  selectedProviderId: string;
  activeProvider: ProviderRow;
  compareProviderId: string;
  compareProvider: ProviderRow;
  activeSessionIdRef: React.RefObject<string | null>;
  setMessages: React.Dispatch<React.SetStateAction<StandaloneMessageItem[]>>;
  effectiveRuntime: ChatRuntimeOptions;
  customSystemPrompt: string;
  currentRefs: WorkspaceRefItem[];
  opts: { regenerate?: boolean; editMessageId?: string; onChunk?: () => void; } | undefined;
  setErrorMsg: React.Dispatch<React.SetStateAction<string | null>>;
  messagesSnapshot: StandaloneMessageItem[];
  restoreComposerDraft: () => void;
  refreshSessions: ReturnType<typeof useChatConfiguration>["refreshSessions"];
  markSessionRunning: (sessionId: string, isRunning: boolean) => void;
}

export async function sendComparison({
  viewStreamControllersRef, sessionId, messageToSend, currentAttachments, currentImage,
  locale, selectedProviderId, activeProvider, compareProviderId, compareProvider,
  activeSessionIdRef, setMessages, effectiveRuntime, customSystemPrompt, currentRefs, opts,
  setErrorMsg, messagesSnapshot, restoreComposerDraft, refreshSessions, markSessionRunning,
}: SendComparisonArgs) {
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
    ctrlA.signal.throwIfAborted();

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
      const result = await receiveReply(res, {
        assistantId: slot === "A" ? tempAId : tempBId,
        slot,
        groupId: prep.compareGroupId,
      }, { locale, signal, setMessages, onChunk: opts?.onChunk });
      if (result.error) throw new Error(`${slot}: ${result.error}`);
    };

    const results = await Promise.allSettled([
      runSlot("A", selectedProviderId, ctrlA.signal),
      runSlot("B", compareProviderId, ctrlB.signal),
    ]);
    detached = ctrlA.signal.aborted || ctrlB.signal.aborted;
    if (detached) return;
    const errors = results.flatMap((result) =>
      result.status === "rejected" ? [String(result.reason)] : []
    );
    if (errors.length) setErrorMsg(errors.join(" | "));
    const detail = await fetchSessionDetailApi(sessionId).catch(() => null);
    if (ctrlA.signal.aborted || ctrlB.signal.aborted) return;
    if (detail && !detail.activeRuns.length) setMessages(detail.messages);
    if (errors.length === 2 && !detail?.messages.some((m) => m.id === prep.userMessageId)) {
      if (!detail) setMessages(messagesSnapshot);
      restoreComposerDraft();
    }
    await refreshSessions();
  } catch (err) {
    if (ctrlA.signal.aborted) {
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
    if (!detached && !ctrlA.signal.aborted) {
      markSessionRunning(sessionId, false);
    }
  }
  return;
}
