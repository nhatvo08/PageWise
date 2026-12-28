/**
 * Live bidirectional bridge for browser-side Sandbox execution (Pyodide WASM / JS Worker)
 * during an active AI chat stream.
 *
 * When the AI calls a browser-backed sandbox tool:
 * 1. The server registers a waiter via `awaitClientSandboxExecution(...)` and emits
 *    the `code-exec` SSE event (`clientToolPending: true`) immediately.
 * 2. The browser executes the code in its stateful worker and POSTs stdout/stderr/images/files
 *    to `/api/chat/runs/[runId]/client-tool`.
 * 3. That route calls `resolveClientSandboxExecution(...)`, unblocking the server tool so the
 *    LLM receives real execution output and can debug/iterate within the SAME turn!
 */

export interface ClientSandboxResultPayload {
  toolCallId: string;
  stdout: string;
  stderr: string;
  outcome: "ok" | "error";
  images: Array<{ name: string; dataUrl: string }>;
  outputFiles: Array<{ fileName: string; base64: string; relativePath?: string }>;
  durationMs?: number;
}

interface PendingWaiter {
  resolve: (result: ClientSandboxResultPayload) => void;
  timer: ReturnType<typeof setTimeout>;
}

const globalForBridge = globalThis as unknown as {
  __pwSandboxWaiters?: Map<string, PendingWaiter>;
};

function getWaiters(): Map<string, PendingWaiter> {
  if (!globalForBridge.__pwSandboxWaiters) {
    globalForBridge.__pwSandboxWaiters = new Map();
  }
  return globalForBridge.__pwSandboxWaiters;
}

function makeKey(runId: string, toolCallId: string): string {
  return `${runId}::${toolCallId}`;
}

export function hasClientSandboxWaiter(runId: string, toolCallId: string): boolean {
  return getWaiters().has(makeKey(runId, toolCallId));
}

export function resolveClientSandboxExecution(
  runId: string,
  result: ClientSandboxResultPayload
): boolean {
  const waiters = getWaiters();
  const key = makeKey(runId, result.toolCallId);
  const pending = waiters.get(key);
  if (!pending) return false;
  clearTimeout(pending.timer);
  waiters.delete(key);
  pending.resolve(result);
  return true;
}

export function cancelClientSandboxWaiter(runId: string, toolCallId: string): void {
  const waiters = getWaiters();
  const key = makeKey(runId, toolCallId);
  const pending = waiters.get(key);
  if (!pending) return;
  clearTimeout(pending.timer);
  waiters.delete(key);
}

export function awaitClientSandboxExecution(args: {
  runId: string;
  toolCallId: string;
  timeoutMs?: number;
  abortSignal?: AbortSignal;
}): Promise<ClientSandboxResultPayload | null> {
  const waiters = getWaiters();
  const key = makeKey(args.runId, args.toolCallId);
  const timeoutMs = Math.max(5_000, Math.min(120_000, args.timeoutMs ?? 90_000));

  return new Promise<ClientSandboxResultPayload | null>((resolve) => {
    const cleanup = () => {
      waiters.delete(key);
      args.abortSignal?.removeEventListener("abort", onAbort);
    };

    const onAbort = () => {
      const existing = waiters.get(key);
      if (existing) clearTimeout(existing.timer);
      cleanup();
      resolve(null);
    };

    if (args.abortSignal?.aborted) {
      resolve(null);
      return;
    }
    args.abortSignal?.addEventListener("abort", onAbort, { once: true });

    const timer = setTimeout(() => {
      cleanup();
      resolve(null);
    }, timeoutMs);

    waiters.set(key, {
      timer,
      resolve: (payload) => {
        cleanup();
        resolve(payload);
      },
    });
  });
}
