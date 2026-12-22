import { useCallback } from "react";
import { type ChatMessageItem } from "@/features/chat";
import { fetchSessionDetailApi } from "../api";
import type { StandaloneActiveRunSummary, StandaloneMessageItem } from "../types";
import { receiveReply } from "./receive-reply";
import { useChatConfiguration } from "./useChatConfiguration";
import type { StandaloneChatState } from "./useStandaloneChatState";

interface UseChatReconnectionArgs {
  refreshSessions: ReturnType<typeof useChatConfiguration>["refreshSessions"];
}

export function useChatReconnection(
  {
    activeSessionIdRef, markSessionRunning, setMessages, locale, viewStreamControllersRef,
    setErrorMsg,
  }: StandaloneChatState,
  { refreshSessions }: UseChatReconnectionArgs
) {
  const attachToActiveRuns = useCallback(
    async (
      sessionId: string,
      activeRuns: StandaloneActiveRunSummary[],
      baseMessages: StandaloneMessageItem[]
    ) => {
      if (activeRuns.length === 0) return;
      if (activeSessionIdRef.current !== sessionId) return;

      markSessionRunning(sessionId, true);

      const isCompare = activeRuns.some((r) => Boolean(r.compareGroupId));

      if (isCompare) {
        const compareGroupId = activeRuns.find((r) => r.compareGroupId)
          ?.compareGroupId;
        const runA = activeRuns.find((r) => r.compareSlot === "A");
        const runB = activeRuns.find((r) => r.compareSlot === "B");

        const existingGroupIdx = baseMessages.findIndex(
          (m) =>
            m.role === "assistant" && m.meta?.compareGroupId === compareGroupId
        );

        const buildSlotPlaceholder = (
          run: StandaloneActiveRunSummary | undefined,
          slot: "A" | "B",
          existingSibling?: ChatMessageItem
        ): ChatMessageItem => {
          if (existingSibling && !run) return existingSibling;
          return {
            id: run?.assistantId ?? existingSibling?.id ?? `temp-${slot}-${Date.now()}`,
            role: "assistant",
            content: "",
            citations: [],
            parts: [],
            meta: {
              providerId: run?.providerId ?? existingSibling?.meta?.providerId,
              providerName:
                run?.providerName ?? existingSibling?.meta?.providerName,
              model: run?.model ?? existingSibling?.meta?.model,
              compareGroupId,
              compareSlot: slot,
            },
            parentMessageId:
              run?.userMessageId ?? existingSibling?.parentMessageId,
            branchIndex: slot === "B" ? 1 : 0,
          };
        };

        const existingSiblings =
          existingGroupIdx >= 0
            ? baseMessages[existingGroupIdx].compareSiblings ?? [
                baseMessages[existingGroupIdx],
              ]
            : [];
        const existingA = existingSiblings.find(
          (s) => (s.meta?.compareSlot ?? "A") === "A"
        );
        const existingB = existingSiblings.find(
          (s) => s.meta?.compareSlot === "B"
        );
        const slotA = buildSlotPlaceholder(runA, "A", existingA);
        const slotB = buildSlotPlaceholder(runB, "B", existingB);
        const mergedCompareMsg: StandaloneMessageItem = {
          ...slotA,
          compareSiblings: [slotA, slotB],
        };

        const nextBase =
          existingGroupIdx >= 0
            ? baseMessages.map((m, idx) =>
                idx === existingGroupIdx ? mergedCompareMsg : m
              )
            : [...baseMessages, mergedCompareMsg];
        setMessages(nextBase);

        const controllers: AbortController[] = [];
        const reconnectSlot = async (run: StandaloneActiveRunSummary) => {
          const ctrl = new AbortController();
          controllers.push(ctrl);
          const res = await fetch(
            `/api/chat/stream?runId=${encodeURIComponent(run.runId)}`,
            { signal: ctrl.signal }
          );
          const result = await receiveReply(res, {
            assistantId: run.assistantId,
            groupId: compareGroupId,
            slot: run.compareSlot ?? "A",
          }, { locale, signal: ctrl.signal, setMessages });
          if (result.error) throw new Error(result.error);
        };

        viewStreamControllersRef.current = controllers;
        const results = await Promise.allSettled(
          activeRuns.map((r) => reconnectSlot(r))
        );
        if (controllers.some((ctrl) => ctrl.signal.aborted)) return;
        const failed = results.find((result) => result.status === "rejected");
        if (failed) setErrorMsg(String(failed.reason));
        const refreshed = await fetchSessionDetailApi(sessionId).catch(() => null);
        if (controllers.some((ctrl) => ctrl.signal.aborted)) return;
        setMessages(refreshed?.messages ?? baseMessages);
        viewStreamControllersRef.current = [];
        markSessionRunning(sessionId, false);
        await refreshSessions();
        return;
      }

      // Single-model active run reconnect
      const run = activeRuns[0];
      // Rebuild this assistant from the buffered run events. If onFinish has
      // already persisted a partial/final message, appending the replay on top
      // of it would duplicate text, tool traces and approval cards.
      setMessages([
        ...baseMessages.filter((m) => m.id !== run.assistantId),
        {
          id: run.assistantId,
          role: "assistant",
          content: "",
          citations: [],
          parts: [],
          meta: {
            providerId: run.providerId,
            providerName: run.providerName,
            model: run.model,
          },
          parentMessageId: run.userMessageId,
        },
      ]);

      const ctrl = new AbortController();
      viewStreamControllersRef.current = [ctrl];
      try {
        const res = await fetch(
          `/api/chat/stream?runId=${encodeURIComponent(run.runId)}`,
          { signal: ctrl.signal }
        );
        const result = await receiveReply(res, { assistantId: run.assistantId }, {
          locale, signal: ctrl.signal, setMessages,
        });
        if (result.error && !ctrl.signal.aborted) setErrorMsg(result.error);
      } catch (err) {
        if (ctrl.signal.aborted) return;
        setErrorMsg(err instanceof Error ? err.message : String(err));
      }
      const refreshed = await fetchSessionDetailApi(sessionId).catch(() => null);
      if (ctrl.signal.aborted) return;
      if (refreshed) setMessages(refreshed.messages);
      else setMessages((prev) => prev.filter((msg) =>
        msg.id !== run.assistantId || msg.content || msg.parts?.length
      ));
      viewStreamControllersRef.current = [];
      markSessionRunning(sessionId, false);
      await refreshSessions();
    },
    [
      activeSessionIdRef, locale, markSessionRunning, refreshSessions, setErrorMsg, setMessages,
      viewStreamControllersRef,
    ]
  );

  return { attachToActiveRuns };
}
