import { workspaceScope } from "@/db/data-dir";
import type { ChatStreamEvent } from "@/features/chat";
import { ApiError } from "@/shared/api/route-handler";
import type { StandaloneActiveRunSummary } from "./types";

const FINISHED_RUN_TTL_MS = 30_000;

export interface StandaloneTurnLock {
  sessionId: string;
  kind: "single" | "compare";
  compareGroupId?: string;
  pending: number;
  runIds: Set<string>;
  abortController: AbortController;
  idleWaiters: Set<() => void>;
  onDispose?: () => void;
}

interface InternalActiveRun {
  summary: StandaloneActiveRunSummary;
  abortController: AbortController;
  events: ChatStreamEvent[];
  listeners: Set<(ev: ChatStreamEvent | null) => void>;
  cleanupTimer?: ReturnType<typeof setTimeout>;
  done: Promise<void>;
  resolveDone: () => void;
  turnLock?: StandaloneTurnLock;
}

interface RunManagerState {
  runsById: Map<string, InternalActiveRun>;
  runsBySessionId: Map<string, Set<string>>;
  turnLocks: Map<string, StandaloneTurnLock>;
}

declare global {
  var __pwStandaloneRunManager: Map<string, RunManagerState> | undefined;
}

function getState(): RunManagerState {
  const managers = globalThis.__pwStandaloneRunManager ??= new Map<string, RunManagerState>();
  const key = workspaceScope.getStore()?.owner ?? "local";
  let state = managers.get(key);
  if (!state) {
    state = { runsById: new Map(), runsBySessionId: new Map(), turnLocks: new Map() };
    managers.set(key, state);
  }
  return state;
}

function maybeDeleteTurnLock(lock: StandaloneTurnLock): void {
  const state = getState();
  if (
    lock.pending <= 0 &&
    lock.runIds.size === 0 &&
    state.turnLocks.get(lock.sessionId) === lock
  ) {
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

export function prepareStandaloneCompareTurn(
  sessionId: string
): StandaloneTurnLock {
  const state = getState();
  if (state.turnLocks.has(sessionId)) {
    throw new ApiError(
      409,
      "This conversation is already generating a response. Wait for it to finish or stop it first."
    );
  }
  const lock: StandaloneTurnLock = {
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

export function bindStandaloneCompareTurn(
  lock: StandaloneTurnLock,
  compareGroupId: string
): void {
  lock.compareGroupId = compareGroupId;
  // If the client never starts either stream slot, do not block the session
  // forever. Once a slot starts, pending/runIds keep the lock alive.
  const timer = setTimeout(() => {
    const state = getState();
    if (
      state.turnLocks.get(lock.sessionId) === lock &&
      lock.pending <= 0 &&
      lock.runIds.size === 0
    ) {
      state.turnLocks.delete(lock.sessionId);
      for (const resolve of lock.idleWaiters) resolve();
      lock.idleWaiters.clear();
      try {
        lock.onDispose?.();
      } catch {
        // ignore
      }
    }
  }, 45_000);
  if (typeof timer.unref === "function") timer.unref();
}

export function cancelStandaloneSessionTurn(lock: StandaloneTurnLock): void {
  const state = getState();
  if (
    lock.pending <= 0 &&
    lock.runIds.size === 0 &&
    state.turnLocks.get(lock.sessionId) === lock
  ) {
    state.turnLocks.delete(lock.sessionId);
    for (const resolve of lock.idleWaiters) resolve();
    lock.idleWaiters.clear();
    try {
      lock.onDispose?.();
    } catch {
      // ignore
    }
  }
}

export function reserveStandaloneSessionTurn(
  sessionId: string,
  compareGroupId?: string
): StandaloneTurnLock {
  const state = getState();
  const existing = state.turnLocks.get(sessionId);
  if (existing) {
    if (compareGroupId && existing.compareGroupId === compareGroupId) {
      existing.pending += 1;
      return existing;
    }
    throw new ApiError(
      409,
      "This conversation is already generating a response. Wait for it to finish or stop it first."
    );
  }
  const lock: StandaloneTurnLock = {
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

export function releaseStandaloneSessionTurn(
  lock: StandaloneTurnLock
): void {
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
  run.events.push(ev);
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
  const reader = sourceResponse.body?.getReader();
  if (!reader) {
    finalizeRun(run, run.abortController.signal.aborted ? "aborted" : "done");
    return;
  }

  const decoder = new TextDecoder();
  let buffer = "";
  let sawError = false;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let newlineIdx = buffer.indexOf("\n");
      while (newlineIdx !== -1) {
        const line = buffer.slice(0, newlineIdx).trim();
        buffer = buffer.slice(newlineIdx + 1);
        if (line) {
          try {
            const ev = JSON.parse(line) as ChatStreamEvent;
            if (ev.type === "error") sawError = true;
            emitToRun(run, ev);
          } catch {
            // ignore malformed line
          }
        }
        newlineIdx = buffer.indexOf("\n");
      }
    }

    const tail = buffer.trim();
    if (tail) {
      try {
        const ev = JSON.parse(tail) as ChatStreamEvent;
        if (ev.type === "error") sawError = true;
        emitToRun(run, ev);
      } catch {
        // ignore
      }
    }

    const nextStatus = run.abortController.signal.aborted
      ? "aborted"
      : sawError
        ? "error"
        : "done";
    finalizeRun(run, nextStatus);
  } catch (err) {
    if (run.abortController.signal.aborted) {
      finalizeRun(run, "aborted");
      return;
    }
    emitToRun(run, {
      type: "error",
      message: err instanceof Error ? err.message : "Stream interrupted",
    });
    finalizeRun(run, "error");
  }
}

export function registerStandaloneRun(args: {
  summary: Omit<StandaloneActiveRunSummary, "status" | "startedAt">;
  abortController: AbortController;
  sourceResponse: Response;
  turnLock?: StandaloneTurnLock;
}): StandaloneActiveRunSummary {
  const state = getState();
  const fullSummary: StandaloneActiveRunSummary = {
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

export function createRunStreamResponse(
  runId: string,
  extraHeaders?: Record<string, string>
): Response {
  const state = getState();
  const run = state.runsById.get(runId);
  if (!run) {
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

      // Replay buffered events first
      for (const ev of run.events) {
        safeEnqueue(ev);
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

export function getActiveRunsForSession(
  sessionId: string
): StandaloneActiveRunSummary[] {
  const state = getState();
  const runIds = state.runsBySessionId.get(sessionId);
  if (!runIds || runIds.size === 0) return [];
  const active: StandaloneActiveRunSummary[] = [];
  for (const id of runIds) {
    const run = state.runsById.get(id);
    if (run && run.summary.status === "running") {
      active.push({ ...run.summary });
    }
  }
  return active.sort((a, b) => a.startedAt - b.startedAt);
}

export function getRunningSessionIds(): string[] {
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
  // Include turns still preparing (lock reserved, run not registered yet).
  for (const [sessionId, lock] of state.turnLocks.entries()) {
    if (lock.pending > 0) out.add(sessionId);
  }
  return Array.from(out);
}

export function stopStandaloneSessionRuns(sessionId: string): {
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
    // Abort a turn that is still in preparation (no registered run yet).
    if (lock.pending > 0 && stoppedCount === 0) stoppedCount += 1;
    lock.abortController.abort();
  }
  return { stoppedCount };
}

export async function waitForSessionRunsToSettle(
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

export function resetRunManagerForTests(): void {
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
    for (const resolve of lock.idleWaiters) resolve();
    lock.idleWaiters.clear();
  }
  state.turnLocks.clear();
}
