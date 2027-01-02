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

interface ReconnectContext {
  sessionId: string;
  baseMessages: StandaloneMessageItem[];
  locale: StandaloneChatState["locale"];
  setMessages: StandaloneChatState["setMessages"];
  setErrorMsg: StandaloneChatState["setErrorMsg"];
  viewStreamControllersRef: StandaloneChatState["viewStreamControllersRef"];
  markSessionRunning: StandaloneChatState["markSessionRunning"];
  refreshSessions: UseChatReconnectionArgs["refreshSessions"];
}

function buildSlotPlaceholder(
  run: StandaloneActiveRunSummary | undefined,
  slot: "A" | "B",
  compareGroupId: string | undefined,
  existingSibling?: ChatMessageItem
): ChatMessageItem {
  if (existingSibling && !run) return existingSibling;
  return {
    id: run?.assistantId ?? existingSibling?.id ?? `temp-${slot}-${Date.now()}`,
    role: "assistant",
    content: "",
    citations: [],
    parts: [],
    meta: {
      providerId: run?.providerId ?? existingSibling?.meta?.providerId,
      providerName: run?.providerName ?? existingSibling?.meta?.providerName,
      model: run?.model ?? existingSibling?.meta?.model,
      compareGroupId,
      compareSlot: slot,
    },
    parentMessageId: run?.userMessageId ?? existingSibling?.parentMessageId,
    branchIndex: slot === "B" ? 1 : 0,
  };
}

function mergeCompareActiveRuns(
  activeRuns: StandaloneActiveRunSummary[],
  baseMessages: StandaloneMessageItem[],
  compareGroupId: string | undefined
): StandaloneMessageItem[] {
  const runA = activeRuns.find((r) => r.compareSlot === "A");
  const runB = activeRuns.find((r) => r.compareSlot === "B");
  const existingGroupIdx = baseMessages.findIndex(
    (m) => m.role === "assistant" && m.meta?.compareGroupId === compareGroupId
  );
  const existingSiblings =
    existingGroupIdx >= 0
      ? baseMessages[existingGroupIdx].compareSiblings ?? [baseMessages[existingGroupIdx]]
      : [];
  const existingA = existingSiblings.find((s) => (s.meta?.compareSlot ?? "A") === "A");
  const existingB = existingSiblings.find((s) => s.meta?.compareSlot === "B");
  const slotA = buildSlotPlaceholder(runA, "A", compareGroupId, existingA);
  const slotB = buildSlotPlaceholder(runB, "B", compareGroupId, existingB);
  const mergedCompareMsg: StandaloneMessageItem = {
    ...slotA,
    compareSiblings: [slotA, slotB],
  };
  return existingGroupIdx >= 0
    ? baseMessages.map((m, idx) => (idx === existingGroupIdx ? mergedCompareMsg : m))
    : [...baseMessages, mergedCompareMsg];
}

async function reconnectCompareRuns(
  activeRuns: StandaloneActiveRunSummary[],
  ctx: ReconnectContext
) {
  const compareGroupId = activeRuns.find((r) => r.compareGroupId)?.compareGroupId;
  ctx.setMessages(mergeCompareActiveRuns(activeRuns, ctx.baseMessages, compareGroupId));

  const controllers: AbortController[] = [];
  const reconnectSlot = async (run: StandaloneActiveRunSummary) => {
    const ctrl = new AbortController();
    controllers.push(ctrl);
    const res = await fetch(
      `/api/chat/stream?runId=${encodeURIComponent(run.runId)}`,
      { signal: ctrl.signal }
    );
    const result = await receiveReply(
      res,
      { assistantId: run.assistantId, groupId: compareGroupId, slot: run.compareSlot ?? "A" },
      { locale: ctx.locale, signal: ctrl.signal, setMessages: ctx.setMessages }
    );
    if (result.error) throw new Error(result.error);
  };

  ctx.viewStreamControllersRef.current = controllers;
  const results = await Promise.allSettled(activeRuns.map((r) => reconnectSlot(r)));
  if (controllers.some((ctrl) => ctrl.signal.aborted)) return;
  const failed = results.find((result) => result.status === "rejected");
  if (failed) ctx.setErrorMsg(String(failed.reason));
  const refreshed = await fetchSessionDetailApi(ctx.sessionId).catch(() => null);
  if (controllers.some((ctrl) => ctrl.signal.aborted)) return;
  if (refreshed && !refreshed.activeRuns.length) ctx.setMessages(refreshed.messages);
  ctx.viewStreamControllersRef.current = [];
  ctx.markSessionRunning(ctx.sessionId, false);
  await ctx.refreshSessions();
}

async function reconnectSingleRun(
  run: StandaloneActiveRunSummary,
  ctx: ReconnectContext
) {
  // Rebuild this assistant from the buffered run events. If onFinish has
  // already persisted a partial/final message, appending the replay on top
  // of it would duplicate text, tool traces and approval cards.
  ctx.setMessages([
    ...ctx.baseMessages.filter((m) => m.id !== run.assistantId),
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
  ctx.viewStreamControllersRef.current = [ctrl];
  try {
    const res = await fetch(
      `/api/chat/stream?runId=${encodeURIComponent(run.runId)}`,
      { signal: ctrl.signal }
    );
    const result = await receiveReply(
      res,
      { assistantId: run.assistantId },
      { locale: ctx.locale, signal: ctrl.signal, setMessages: ctx.setMessages }
    );
    if (result.error && !ctrl.signal.aborted) ctx.setErrorMsg(result.error);
  } catch (err) {
    if (ctrl.signal.aborted) return;
    ctx.setErrorMsg(err instanceof Error ? err.message : String(err));
  }
  const refreshed = await fetchSessionDetailApi(ctx.sessionId).catch(() => null);
  if (ctrl.signal.aborted) return;
  if (refreshed && !refreshed.activeRuns.length) ctx.setMessages(refreshed.messages);
  else {
    ctx.setMessages((prev) =>
      prev.filter((msg) => msg.id !== run.assistantId || msg.content || msg.parts?.length)
    );
  }
  ctx.viewStreamControllersRef.current = [];
  ctx.markSessionRunning(ctx.sessionId, false);
  await ctx.refreshSessions();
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
      const ctx: ReconnectContext = {
        sessionId, baseMessages, locale, setMessages, setErrorMsg,
        viewStreamControllersRef, markSessionRunning, refreshSessions,
      };
      if (activeRuns.some((r) => Boolean(r.compareGroupId))) {
        await reconnectCompareRuns(activeRuns, ctx);
        return;
      }
      await reconnectSingleRun(activeRuns[0], ctx);
    },
    [
      activeSessionIdRef, locale, markSessionRunning, refreshSessions, setErrorMsg, setMessages,
      viewStreamControllersRef,
    ]
  );

  return { attachToActiveRuns };
}
