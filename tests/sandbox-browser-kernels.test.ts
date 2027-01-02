import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  resetJsKernel, resetPythonKernel, runBrowserJsWorker, runStatefulPythonKernel,
} from "@/features/sandbox";

class PendingWorker extends EventTarget {
  static instances: PendingWorker[] = [];
  terminate = vi.fn();
  postMessage = vi.fn();

  constructor() {
    super();
    PendingWorker.instances.push(this);
  }
}

describe("Browser Sandbox execution lifecycle", () => {
  beforeEach(() => {
    PendingWorker.instances = [];
    vi.stubGlobal("window", {});
    vi.stubGlobal("Worker", PendingWorker);
    vi.useFakeTimers();
  });

  afterEach(() => {
    resetJsKernel();
    resetPythonKernel({ hard: true });
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each([
    { name: "JS", run: runBrowserJsWorker, stop: resetJsKernel },
    { name: "Python", run: runStatefulPythonKernel, stop: () => resetPythonKernel({ hard: true }) },
  ])("settles $name on stop and isolates state and timeouts across chats", async ({ run, stop }) => {
    const first = run({ sessionId: "chat-one", code: "1", timeoutMs: 3000, bootstrapTimeoutMs: 3000 });
    const second = run({ sessionId: "chat-two", code: "2" });
    expect(PendingWorker.instances).toHaveLength(2);
    expect(PendingWorker.instances[0].terminate).toHaveBeenCalledOnce();
    expect((await first).outcome).toBe("error");
    vi.advanceTimersByTime(3100);
    expect(PendingWorker.instances[1].terminate).not.toHaveBeenCalled();
    stop();
    expect((await second).outcome).toBe("error");
    expect(PendingWorker.instances[1].terminate).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
});
