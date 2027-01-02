import { afterEach, describe, expect, it, vi } from "vitest";
import { consumeChatEventStream, consumeChatReply, hasTimelineParts } from "@/features/chat";
import { hasVisibleAssistantResult, trackForegroundTurn } from "@/features/chat/server";
import {
  bindStandaloneCompareTurn,
  prepareStandaloneCompareTurn,
  releaseStandaloneSessionTurn,
  reserveStandaloneSessionTurn,
  resetRunManagerForTests,
  standaloneStreamRequestSchema,
  stopStandaloneSessionRuns,
} from "@/features/standalone-chat/server";

function events(...items: unknown[]) {
  const bytes = new TextEncoder().encode(items.map((item) => JSON.stringify(item)).join("\r\n"));
  return new Response(new ReadableStream({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  }), { headers: { "Content-Type": "application/x-ndjson" } });
}

function options() {
  return {
    locale: "vi" as const, initialId: "temp",
    signal: new AbortController().signal, onUpdate: vi.fn(),
  };
}

describe("chat live event processing", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("handles split UTF-8, CRLF, and the last line without a newline in one frame", async () => {
    vi.stubGlobal("requestAnimationFrame", vi.fn(() => 5));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    const opts = options();
    const res = await consumeChatReply(events(
      { type: "meta", messageId: "a", userMessageId: "u", providerName: "Test", model: "model" },
      { type: "warning", message: "w1" },
      { type: "step-start", stepIndex: 2 },
      { type: "tool-result", toolName: "test", summary: "ok", outputPreview: "preview", id: "t", status: "done" },
      { type: "text-delta", text: "Tiếng Việt 📖" },
      { type: "citations", citations: [{ unitIndex: 1, unitLabel: "p1", snippet: "test" }] },
      { type: "usage", meta: { warnings: ["w1", "w2"], totalTokens: 80 } },
      { type: "done", messageId: "a", meta: {} },
    ), opts);
    expect(res.error).toBeUndefined();
    expect(requestAnimationFrame).toHaveBeenCalledOnce();
    expect(cancelAnimationFrame).toHaveBeenCalledWith(5);
    expect(opts.onUpdate).toHaveBeenCalledOnce();
    expect(opts.onUpdate).toHaveBeenCalledWith(expect.objectContaining({
      id: "a", content: "Tiếng Việt 📖",
      citations: [expect.objectContaining({ unitIndex: 1 })],
      parts: [expect.objectContaining({ outputPreview: "preview", stepIndex: 2 }),
        expect.objectContaining({ type: "text", stepIndex: 2 })],
      meta: expect.objectContaining({ warnings: ["w1", "w2"], totalTokens: 80 }),
    }), "u");
  });

  it("keeps non-text replies and replaces plan and subagent updates by identity", async () => {
    const opts = options();
    const file = { type: "generated-file", id: "file" };
    const plan = { type: "task-plan", id: "plan", steps: [] };
    const reply = await consumeChatReply(events(
      { type: "generated-file", part: file }, { type: "generated-file", part: file },
      { type: "task-plan", part: plan }, { type: "task-plan", part: { ...plan, title: "Done" } },
      { type: "approval-required", runId: "r", approval: { id: "approval" } },
      { type: "subagent-progress", event: { subagentId: "s", status: "running" } },
      { type: "subagent-progress", event: { subagentId: "s", status: "done" } },
      { type: "done", messageId: "a", meta: {} },
    ), opts);
    expect(reply.visible).toBe(true);
    const parts = opts.onUpdate.mock.calls[0][0].parts;
    expect(parts).toHaveLength(4);
    expect(parts[1].title).toBe("Done");
    expect(parts[3].status).toBe("done");
    expect(hasTimelineParts([parts[2]])).toBe(true);
    for (const part of parts.slice(0, 3)) {
      expect(hasVisibleAssistantResult("", JSON.stringify([part]))).toBe(true);
    }
  });

  it("distinguishes an interrupted stream, a provider error and an empty reply", async () => {
    const partial = await consumeChatReply(events({ type: "text-delta", text: "Tin" }), options());
    expect(partial).toMatchObject({ visible: true, content: "Tin", error: expect.stringMatching(/gián đoạn/) });
    const empty = await consumeChatReply(events(
      { type: "reasoning-delta", text: "thinking" },
      { type: "done", messageId: "a", meta: {} },
    ), options());
    expect(empty).toMatchObject({ visible: false, error: expect.stringMatching(/không trả về/) });
    const failed = await consumeChatReply(events({ type: "error", message: "quota" }), options());
    expect(failed.error).toBe("quota");
  });

  it("does not publish after detach or hide callback errors", async () => {
    const opts = { ...options(), signal: AbortSignal.abort() };
    await expect(consumeChatReply(events({ type: "text-delta", text: "x" }), opts))
      .rejects.toMatchObject({ name: "AbortError" });
    expect(opts.onUpdate).not.toHaveBeenCalled();
    const response = events({ type: "warning", message: "w" });
    await expect(consumeChatEventStream(response, () => { throw new Error("callback"); }))
      .rejects.toThrow("callback");
    expect(response.body?.locked).toBe(false);
  });
});

describe("comparison lifecycle", () => {
  afterEach(resetRunManagerForTests);

  it("holds a foreground turn until drain, including during cancellation", async () => {
    const lock = reserveStandaloneSessionTurn("s");
    let source!: ReadableStreamDefaultController<Uint8Array>;
    const response = trackForegroundTurn(new Response(new ReadableStream<Uint8Array>({
      start(controller) { source = controller; },
    })), lock);
    expect(() => reserveStandaloneSessionTurn("s")).toThrow();
    await response.body!.cancel();
    expect(lock.abortController.signal.aborted).toBe(true);
    expect(() => reserveStandaloneSessionTurn("s")).toThrow();
    source.close();
    await Promise.resolve();
    expect(() => reserveStandaloneSessionTurn("s")).not.toThrow();
  });

  it("rejects partial, conflicting or empty requests", () => {
    const request = { sessionId: "s", message: "test" };
    expect(standaloneStreamRequestSchema.safeParse({ ...request, compareSlot: "B" }).success).toBe(false);
    expect(standaloneStreamRequestSchema.safeParse({ ...request, regenerate: true, editMessageId: "u" }).success).toBe(false);
    expect(standaloneStreamRequestSchema.safeParse({ ...request, message: "   " }).success).toBe(false);
  });

  it("waits for the second slot after an early failure, rejecting duplicates and stale requests", () => {
    const lock = prepareStandaloneCompareTurn("s");
    const cleanup = vi.fn();
    lock.onDispose = cleanup;
    bindStandaloneCompareTurn(lock, "g");
    releaseStandaloneSessionTurn(reserveStandaloneSessionTurn("s", "g", "A"));
    expect(cleanup).not.toHaveBeenCalled();
    expect(() => reserveStandaloneSessionTurn("s", "g", "A")).toThrow();
    releaseStandaloneSessionTurn(reserveStandaloneSessionTurn("s", "g", "B"));
    expect(cleanup).toHaveBeenCalledOnce();
    expect(() => reserveStandaloneSessionTurn("s", "g", "B")).toThrow();
  });

  it("releases a prepared comparison immediately on stop", () => {
    const lock = prepareStandaloneCompareTurn("s");
    bindStandaloneCompareTurn(lock, "g");
    stopStandaloneSessionRuns("s");
    expect(() => reserveStandaloneSessionTurn("s")).not.toThrow();
  });
});
