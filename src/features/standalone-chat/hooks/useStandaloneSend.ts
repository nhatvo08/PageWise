import { useCallback } from "react";
import { sanitizeChatRuntimeOptions } from "@/features/chat";
import { type ProviderRow } from "@/features/settings";
import { fetchSessionDetailApi } from "../api";
import { matchStandaloneSlashCommand } from "../presets";
import type {
  StandaloneActiveRunSummary, StandaloneMessageItem, StandaloneRuntimeOptions,
} from "../types";
import { receiveReply } from "./receive-reply";
import type { StandaloneSlashCommand } from "../presets";
import { useChatConfiguration } from "./useChatConfiguration";
import { sendComparison } from "./sendComparison";
import type { StandaloneChatState } from "./useStandaloneChatState";

interface UseStandaloneSendArgs {
  effectiveSlashCommands: StandaloneSlashCommand[];
  ensureSession: (overrideRuntime?: StandaloneRuntimeOptions) => Promise<string>;
  activeProvider: ProviderRow;
  compareProvider: ProviderRow;
  refreshSessions: ReturnType<typeof useChatConfiguration>["refreshSessions"];
  attachToActiveRuns: (sessionId: string, activeRuns: StandaloneActiveRunSummary[], baseMessages: StandaloneMessageItem[]) => Promise<void>;
}

export function useStandaloneSend(
  {
    attachments, attachedImage, workspaceRefs, locale, streaming, loadingMessages,
    uploadCountRef, branchPendingRef, stopPendingRef, viewEpochRef, setRetryTurn, compareMode,
    selectedProviderId, compareProviderId, setErrorMsg, messagesRef, input, runtimeOptions,
    activeSessionIdRef, edits, setInput, setAttachments, setAttachedImage, markSessionRunning,
    viewStreamControllersRef, setMessages, customSystemPrompt, sendInFlightRef,
  }: StandaloneChatState,
  {
    effectiveSlashCommands, ensureSession, activeProvider, compareProvider, refreshSessions,
    attachToActiveRuns,
  }: UseStandaloneSendArgs
) {
  const sendMessageImpl = useCallback(
    async (
      rawText: string,
      opts?: {
        regenerate?: boolean;
        editMessageId?: string;
        onChunk?: () => void;
      }
    ) => {
      const hasComposerContext =
        attachments.length > 0 ||
        Boolean(attachedImage) ||
        workspaceRefs.length > 0;
      const trimmed =
        rawText.trim() ||
        (!opts?.regenerate && hasComposerContext
          ? locale === "vi"
            ? "Hãy phân tích và sử dụng ngữ cảnh/tệp đính kèm này để trả lời câu hỏi của tôi."
            : "Analyze and use the attached context/file(s) to answer my question."
          : "");
      if (!trimmed && !opts?.regenerate) return;
      if (streaming || loadingMessages || uploadCountRef.current || branchPendingRef.current || stopPendingRef.current) return;
      const epoch = viewEpochRef.current;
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
        return;
      }

      const messagesSnapshot = messagesRef.current;
      const draftSnapshot = input || rawText;
      const attachmentsSnapshot = [...attachments];
      const imageSnapshot = attachedImage;
      setErrorMsg(null);

      // Apply slash command expansion if present
      let messageToSend = trimmed;
      let effectiveRuntime = sanitizeChatRuntimeOptions({ ...runtimeOptions });
      if (!opts?.regenerate && !opts?.editMessageId) {
        const matched = matchStandaloneSlashCommand(
          trimmed,
          effectiveSlashCommands
        );
        if (matched) {
          messageToSend = matched.cmd.buildPrompt(matched.arg, locale);
          if (matched.cmd.runtimePatch) {
            effectiveRuntime = sanitizeChatRuntimeOptions({
              ...effectiveRuntime,
              ...matched.cmd.runtimePatch,
            });
          }
        }
      }

      const newSession = !activeSessionIdRef.current;
      const retry = { text: rawText, regenerate: opts?.regenerate, editMessageId: opts?.editMessageId };
      let sessionId: string;
      try {
        // Slash-command runtime toggles apply to this turn only; do not bake
        // them into a new session's persisted defaults.
        sessionId = await ensureSession();
        await edits.flush(sessionId);
        if (epoch !== viewEpochRef.current) return;
      } catch (err) {
        if (epoch !== viewEpochRef.current) return;
        setRetryTurn(retry);
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to initialize chat session"
        );
        return;
      }

      const normalTurn = !opts?.regenerate && !opts?.editMessageId;
      const currentAttachments = normalTurn ? attachments : [];
      const currentImage = normalTurn ? attachedImage : null;
      const currentRefs = normalTurn ? workspaceRefs : [];
      const restoreComposerDraft = () => {
        if (epoch !== viewEpochRef.current) return;
        setRetryTurn(retry);
        if (!normalTurn) return;
        setInput((prev) => (prev.trim() ? prev : draftSnapshot));
        setAttachments((prev) => (prev.length > 0 ? prev : attachmentsSnapshot));
        setAttachedImage((prev) => prev ?? imageSnapshot);
      };

      if (!opts?.regenerate && !opts?.editMessageId) {
        setInput((value) => value === input ? "" : value);
        setAttachments((prev) => prev.filter((item) => !currentAttachments.includes(item)));
        setAttachedImage((prev) => prev === currentImage ? null : prev);
      }

      markSessionRunning(sessionId, true);

      // ─── Compare Mode (2 parallel streams) ─────────────────────────────
      if (
        compareMode &&
        !opts?.regenerate &&
        !opts?.editMessageId &&
        selectedProviderId &&
        compareProviderId &&
        selectedProviderId !== compareProviderId
      ) {
        return await sendComparison({
          viewStreamControllersRef, sessionId, messageToSend, currentAttachments,
          currentImage, locale, selectedProviderId, activeProvider, compareProviderId,
          compareProvider, activeSessionIdRef, setMessages, effectiveRuntime,
          customSystemPrompt, currentRefs, opts, setErrorMsg, messagesSnapshot,
          restoreComposerDraft, refreshSessions, markSessionRunning,
        });
      }

      // ─── Standard Single-Model Stream ──────────────────────────────────
      const ctrl = new AbortController();
      viewStreamControllersRef.current = [ctrl];
      const tempUserId = `temp-u-${Date.now()}`;
      const tempAssistantId = `temp-a-${Date.now()}`;

      if (activeSessionIdRef.current === sessionId) {
        if (opts?.regenerate) {
          setMessages((prev) => {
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
          });
        } else if (opts?.editMessageId) {
          setMessages((prev) => {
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
          });
        } else {
          setMessages((prev) => [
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
          ]);
        }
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
          const errData = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(errData.error || `HTTP ${res.status}`);
        }
        responseAccepted = true;

        const reply = await receiveReply(res, {
          assistantId: tempAssistantId,
          userId: tempUserId,
        }, { locale, signal: ctrl.signal, setMessages, onChunk: opts?.onChunk });
        if (ctrl.signal.aborted) return;
        if (reply.error) setErrorMsg(reply.error);
        const detail = await fetchSessionDetailApi(sessionId).catch(() => null);
        if (ctrl.signal.aborted) return;
        if (detail && !detail.activeRuns.length) setMessages(detail.messages);
        if (detail?.activeRuns.length && reply.error) {
          viewStreamControllersRef.current = [];
          detached = true;
          void attachToActiveRuns(sessionId, detail.activeRuns, detail.messages);
          return;
        }
        if (!reply.visible && !detail?.activeRuns.length &&
            !detail?.messages.some((msg) => msg.id === reply.messageId)) {
          if (!detail) setMessages(messagesSnapshot);
          restoreComposerDraft();
        }
        await refreshSessions();
      } catch (err) {
        if (ctrl.signal.aborted) {
          // Locally detached (user switched sessions); server continues running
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
    },
    [
      attachments, attachedImage, workspaceRefs, locale, streaming, loadingMessages,
      uploadCountRef, branchPendingRef, stopPendingRef, viewEpochRef, setRetryTurn, compareMode,
      selectedProviderId, compareProviderId, messagesRef, input, setErrorMsg, runtimeOptions,
      activeSessionIdRef, markSessionRunning, viewStreamControllersRef, effectiveSlashCommands,
      ensureSession, edits, setInput, setAttachments, setAttachedImage, activeProvider,
      compareProvider, setMessages, customSystemPrompt, refreshSessions, attachToActiveRuns,
    ]
  );

  const sendMessage = useCallback(
    async (
      rawText: string,
      opts?: {
        regenerate?: boolean;
        editMessageId?: string;
        onChunk?: () => void;
      }
    ) => {
      // A synchronous lock closes the window before React state reflects
      // `streaming` (notably while a brand-new session is being created).
      if (sendInFlightRef.current) return;
      const epoch = viewEpochRef.current;
      sendInFlightRef.current = true;
      try {
        await sendMessageImpl(rawText, opts);
      } finally {
        if (epoch === viewEpochRef.current) sendInFlightRef.current = false;
      }
    },
    [sendInFlightRef, sendMessageImpl, viewEpochRef]
  );

  return { sendMessage };
}
