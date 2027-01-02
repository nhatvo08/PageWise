import { ApiError } from "@/shared/api/route-handler";
import { consumeChatEventStream } from "./stream-client";
import type { ChatStreamEvent } from "./types";

const FINISHED_RUN_TTL_MS = 30_000;

export interface ActiveChatRunSummary {
  runId: string;
  sessionId: string;
  assistantId: string;
  userMessageId?: string;
  compareGroupId?: string;
  compareSlot?: "A" | "B";
  providerId?: string;
  providerName?: string;
  model?: string;
  startedAt: number;
  status: "running" | "done" | "error" | "aborted";
}

export interface ChatTurnLock {
  sessionId: string;
  kind: "single" | "compare";
  compareGroupId?: string;
  compareSlots?: Set<"A" | "B">;
  compareExpired?: boolean;
  expiryTimer?: ReturnType<typeof setTimeout>;
  pending: number;
  runIds: Set<string>;
  abortController: AbortController;
  idleWaiters: Set<() => void>;
  onDispose?: () => void;
}

interface InternalActiveRun {
  summary: ActiveChatRunSummary;
  abortController: AbortController;
  events: ChatStreamEvent[];
  listeners: Set<(ev: ChatStreamEvent | null) => void>;
  cleanupTimer?: ReturnType<typeof setTimeout>;
  done: Promise<void>;
  resolveDone: () => void;
  turnLock?: ChatTurnLock;
}

interface RunManagerState {
  runsById: Map<string, InternalActiveRun>;
  runsBySessionId: Map<string, Set<string>>;
  turnLocks: Map<string, ChatTurnLock>;
}

declare global {
  var __pwStandaloneRunManager: RunManagerState | undefined;
}

function getState(): RunManagerState {
  return globalThis.__pwStandaloneRunManager ??= {
    runsById: new Map(),
    runsBySessionId: new Map(),
    turnLocks: new Map(),
  };
}

function maybeDeleteTurnLock(lock: ChatTurnLock): void {
  const state = getState();
  // A fast failure in slot A must not discard the prepared question before B arrives.
  if (lock.compareSlots?.size === 1 && !lock.compareExpired && !lock.abortController.signal.aborted) return;
  if (
    lock.pending <= 0 &&
    lock.runIds.size === 0 &&
    state.turnLocks.get(lock.sessionId) === lock
  ) {
    clearTimeout(lock.expiryTimer);
    state.turnLocks.delete(lock.sessionId);
    for (const resolve of lock.idleWaiters) resolve();
    lock.idleWaiters.clear();
    try {
      lock.onDispose?.();
    } catch {
      // Cleanup must never prevent the session from being released.
    }
  }
}

export function assertChatSessionIdle(sessionId: string): void {
  if (getState().turnLocks.has(sessionId) || getActiveChatRunsForSession(sessionId).length) {
    throw new ApiError(
      409,
      "This conversation is already generating a response. Wait for it to finish or stop it first."
    );
  }
}

export function prepareSessionCompareTurn(sessionId: string): ChatTurnLock {
  const state = getState();
  assertChatSessionIdle(sessionId);
  const lock: ChatTurnLock = {
    sessionId,
    kind: "compare",
    compareGroupId: undefined,
    pending: 0,
    runIds: new Set(),
    abortController: new AbortController(),
    idleWaiters: new Set(),
  };
  state.turnLocks.set(sessionId, lock);
  return lock;
}

export function bindSessionCompareTurn(
  lock: ChatTurnLock,
  compareGroupId: string
): void {
  lock.compareGroupId = compareGroupId;
  lock.expiryTimer = setTimeout(() => {
    lock.compareExpired = true;
    maybeDeleteTurnLock(lock);
  }, 45_000);
  lock.expiryTimer.unref?.();
}

export function cancelSessionTurn(lock: ChatTurnLock): void {
  lock.compareSlots = undefined;
  maybeDeleteTurnLock(lock);
}

export function reserveSessionTurn(
  sessionId: string,
  compareGroupId?: string,
  compareSlot?: "A" | "B"
): ChatTurnLock {
  const state = getState();
  const existing = state.turnLocks.get(sessionId);
  if (compareSlot) {
    if (!existing || existing.compareExpired || !compareGroupId || existing.compareGroupId !== compareGroupId ||
        existing.abortController.signal.aborted || existing.compareSlots?.has(compareSlot)) {
      throw new ApiError(409, "Comparison slot is unavailable or already requested.");
    }
    (existing.compareSlots ??= new Set()).add(compareSlot);
  }
  if (existing && compareGroupId && existing.compareGroupId === compareGroupId) {
    existing.pending += 1;
    return existing;
  }
  assertChatSessionIdle(sessionId);
  const lock: ChatTurnLock = {
    sessionId,
    kind: compareGroupId ? "compare" : "single",
    compareGroupId,
    pending: 1,
    runIds: new Set(),
    abortController: new AbortController(),
    idleWaiters: new Set(),
  };
  state.turnLocks.set(sessionId, lock);
  return lock;
}

export function releaseSessionTurn(lock: ChatTurnLock): void {
  lock.pending = Math.max(0, lock.pending - 1);
  maybeDeleteTurnLock(lock);
}

function scheduleCleanup(run: InternalActiveRun): void {
  if (run.cleanupTimer) clearTimeout(run.cleanupTimer);
  run.cleanupTimer = setTimeout(() => {
    const state = getState();
    state.runsById.delete(run.summary.runId);
    const set = state.runsBySessionId.get(run.summary.sessionId);
    if (set) {
      set.delete(run.summary.runId);
      if (set.size === 0) {
        state.runsBySessionId.delete(run.summary.sessionId);
      }
    }
  }, FINISHED_RUN_TTL_MS);
  if (typeof run.cleanupTimer.unref === "function") {
    run.cleanupTimer.unref();
  }
}

function emitToRun(run: InternalActiveRun, ev: ChatStreamEvent): void {
  // Coalesce consecutive text-delta / reasoning-delta events for the same
  // stepIndex inside the replay buffer so long streams do not leak memory and
  // reconnecting clients receive an instant, compact replay.
  const last = run.events[run.events.length - 1];
  if (
    last &&
    ((last.type === "text-delta" &&
      ev.type === "text-delta" &&
      last.stepIndex === ev.stepIndex) ||
      (last.type === "reasoning-delta" &&
        ev.type === "reasoning-delta" &&
        last.stepIndex === ev.stepIndex))
  ) {
    run.events[run.events.length - 1] = {
      ...last,
      text: last.text + ev.text,
    };
  } else {
    run.events.push(ev);
  }
  for (const listener of Array.from(run.listeners)) {
    try {
      listener(ev);
    } catch {
      run.listeners.delete(listener);
    }
  }
}

function finalizeRun(
  run: InternalActiveRun,
  finalStatus: "done" | "error" | "aborted"
): void {
  if (run.summary.status === "running") {
    run.summary.status = finalStatus;
  }
  for (const listener of Array.from(run.listeners)) {
    try {
      listener(null);
    } catch {
      // ignore
    }
  }
  run.listeners.clear();
  run.resolveDone();
  if (run.turnLock) {
    run.turnLock.runIds.delete(run.summary.runId);
    maybeDeleteTurnLock(run.turnLock);
  }
  scheduleCleanup(run);
}

async function pumpRunResponse(
  run: InternalActiveRun,
  sourceResponse: Response
): Promise<void> {
  let sawError = false;
  try {
    await consumeChatEventStream(sourceResponse, (ev) => {
      if (ev.type === "error") sawError = true;
      emitToRun(run, ev);
    });

    const nextStatus = run.abortController.signal.aborted
      ? "aborted"
      : sawError
        ? "error"
        : "done";
    finalizeRun(run, nextStatus);
  } catch {
    if (run.abortController.signal.aborted) {
      finalizeRun(run, "aborted");
      return;
    }
    emitToRun(run, {
      type: "error",
      message: "Stream interrupted",
    });
    finalizeRun(run, "error");
  }
}

export function registerChatRun(args: {
  summary: Omit<ActiveChatRunSummary, "status" | "startedAt">;
  abortController: AbortController;
  sourceResponse: Response;
  turnLock?: ChatTurnLock;
}): ActiveChatRunSummary {
  const state = getState();
  const fullSummary: ActiveChatRunSummary = {
    ...args.summary,
    status: "running",
    startedAt: Date.now(),
  };

  let resolveDone!: () => void;
  const done = new Promise<void>((resolve) => {
    resolveDone = resolve;
  });
  const run: InternalActiveRun = {
    summary: fullSummary,
    abortController: args.abortController,
    events: [],
    listeners: new Set(),
    done,
    resolveDone,
    turnLock: args.turnLock,
  };
  if (args.turnLock) {
    args.turnLock.pending = Math.max(0, args.turnLock.pending - 1);
    args.turnLock.runIds.add(fullSummary.runId);
  }

  state.runsById.set(fullSummary.runId, run);
  let sessionSet = state.runsBySessionId.get(fullSummary.sessionId);
  if (!sessionSet) {
    sessionSet = new Set();
    state.runsBySessionId.set(fullSummary.sessionId, sessionSet);
  }
  sessionSet.add(fullSummary.runId);

  void pumpRunResponse(run, args.sourceResponse);
  return fullSummary;
}

export function createChatRunStreamResponse(
  runId: string,
  extraHeaders?: Record<string, string>,
  expectedSessionId?: string
): Response {
  const state = getState();
  const run = state.runsById.get(runId);
  if (!run || (expectedSessionId && run.summary.sessionId !== expectedSessionId)) {
    throw new ApiError(404, "Chat run not found or already completed");
  }

  const encoder = new TextEncoder();
  let attachedListener: ((ev: ChatStreamEvent | null) => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const safeEnqueue = (ev: ChatStreamEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(ev)}\n`));
        } catch {
          closed = true;
          if (attachedListener) run.listeners.delete(attachedListener);
        }
      };
      const safeClose = () => {
        if (closed) return;
        closed = true;
        if (attachedListener) run.listeners.delete(attachedListener);
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      for (const ev of run.events) {
        // Navigation is a one-time action. Reconnecting must not reopen a preview or leave the page.
        if (ev.type !== "ui-action" && ev.type !== "viewer-navigate") safeEnqueue(ev);
      }

      if (run.summary.status !== "running") {
        safeClose();
        return;
      }

      attachedListener = (ev) => {
        if (ev === null) {
          safeClose();
        } else {
          safeEnqueue(ev);
        }
      };
      run.listeners.add(attachedListener);
    },
    cancel() {
      // Client disconnected/reloaded/switched sessions: detach ONLY, do NOT abort server run!
      if (attachedListener) {
        run.listeners.delete(attachedListener);
        attachedListener = null;
      }
    },
  });

  const headers = new Headers({
    "Content-Type": "application/x-ndjson; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    "X-Pagewise-Run-Id": run.summary.runId,
    "X-Pagewise-Message-Id": run.summary.assistantId,
    ...(extraHeaders ?? {}),
  });

  return new Response(stream, { status: 200, headers });
}

export function getActiveChatRunsForSession(
  sessionId: string
): ActiveChatRunSummary[] {
  const state = getState();
  const runIds = state.runsBySessionId.get(sessionId);
  if (!runIds || runIds.size === 0) return [];
  const active: ActiveChatRunSummary[] = [];
  for (const id of runIds) {
    const run = state.runsById.get(id);
    if (run && run.summary.status === "running") {
      active.push({ ...run.summary });
    }
  }
  return active.sort((a, b) => a.startedAt - b.startedAt);
}

export function getRunningChatSessionIds(): string[] {
  const state = getState();
  const out = new Set<string>();
  for (const [sessionId, runIds] of state.runsBySessionId.entries()) {
    for (const id of runIds) {
      const run = state.runsById.get(id);
      if (run && run.summary.status === "running") {
        out.add(sessionId);
        break;
      }
    }
  }
  for (const [sessionId, lock] of state.turnLocks.entries()) {
    if (lock.pending > 0) out.add(sessionId);
  }
  return Array.from(out);
}

export function stopSessionChatRuns(sessionId: string): {
  stoppedCount: number;
} {
  const state = getState();
  const runIds = state.runsBySessionId.get(sessionId);
  const lock = state.turnLocks.get(sessionId);

  let stoppedCount = 0;
  if (runIds) {
    for (const id of Array.from(runIds)) {
      const run = state.runsById.get(id);
      if (run && run.summary.status === "running") {
        run.summary.status = "aborted";
        run.abortController.abort();
        stoppedCount += 1;
      }
    }
  }
  if (lock) {
    if (lock.pending > 0 && stoppedCount === 0) stoppedCount += 1;
    lock.abortController.abort();
    maybeDeleteTurnLock(lock);
  }
  return { stoppedCount };
}

export async function waitForChatSessionRunsToSettle(
  sessionId: string,
  timeoutMs = 8_000
): Promise<boolean> {
  const state = getState();
  const runIds = state.runsBySessionId.get(sessionId);
  const runs = runIds
    ? Array.from(runIds)
        .map((id) => state.runsById.get(id))
        .filter((run): run is InternalActiveRun => Boolean(run))
    : [];
  const lock = state.turnLocks.get(sessionId);
  if (runs.length === 0 && !lock) return true;
  const settled = await Promise.race([
    Promise.all([
      ...runs.map((run) => run.done),
      lock
        ? new Promise<void>((resolve) => {
            if (lock.pending <= 0 && lock.runIds.size === 0) resolve();
            else lock.idleWaiters.add(resolve);
          })
        : Promise.resolve(),
    ]).then(() => true),
    new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => resolve(false), timeoutMs);
      if (typeof timer.unref === "function") timer.unref();
    }),
  ]);
  return settled;
}

export function resetChatRunManagerForTests(): void {
  const state = getState();
  for (const run of state.runsById.values()) {
    if (run.cleanupTimer) clearTimeout(run.cleanupTimer);
    if (run.summary.status === "running") {
      run.abortController.abort();
    }
    run.listeners.clear();
    run.resolveDone();
  }
  state.runsById.clear();
  state.runsBySessionId.clear();
  for (const lock of state.turnLocks.values()) {
    clearTimeout(lock.expiryTimer);
    for (const resolve of lock.idleWaiters) resolve();
    lock.idleWaiters.clear();
  }
  state.turnLocks.clear();
}
