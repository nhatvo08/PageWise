import { releaseSessionTurn, type ChatTurnLock } from "./run-manager";

// Foreground streams have no background run to own the lock. Keep draining
// until the source closes so cancellation can finish saving the partial reply.
export function trackForegroundTurn(response: Response, lock: ChatTurnLock): Response {
  if (!response.body) {
    releaseSessionTurn(lock);
    return response;
  }
  const reader = response.body.getReader();
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          if (!cancelled) controller.enqueue(value);
        }
        if (!cancelled) controller.close();
      } catch (error) {
        if (!cancelled) controller.error(error);
      } finally {
        reader.releaseLock();
        releaseSessionTurn(lock);
      }
    },
    cancel() {
      cancelled = true;
      lock.abortController.abort();
    },
  });
  return new Response(body, {
    headers: response.headers, status: response.status, statusText: response.statusText,
  });
}
