import { afterEach, describe, expect, it } from "vitest";
import {
  chatRuntimeOptionsSchema,
  sanitizeChatRuntimeOptions,
} from "@/features/chat";
import { buildGenerationCallParams } from "@/lib/ai/provider-options";
import {
  createRunStreamResponse,
  getActiveRunsForSession,
  getRunningSessionIds,
  registerStandaloneRun,
  resetRunManagerForTests,
  stopStandaloneSessionRuns,
} from "@/features/standalone-chat/server";

function createControllableNdjsonStream() {
  const encoder = new TextEncoder();
  let ctrl!: ReadableStreamDefaultController<Uint8Array>;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      ctrl = controller;
    },
  });
  return {
    response: new Response(stream, {
      status: 200,
      headers: { "Content-Type": "application/x-ndjson; charset=utf-8" },
    }),
    push(event: Record<string, unknown>) {
      ctrl.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
    },
    close() {
      ctrl.close();
    },
  };
}

async function readNdjsonEvents(res: Response): Promise<Array<Record<string, unknown>>> {
  const text = await res.text();
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => JSON.parse(l) as Record<string, unknown>);
}

describe("Standalone chat custom parameters sanitization & validation", () => {
  it("accepts maxTokens=128 (aligned with AI_PARAM_LIMITS.MIN_MAX_TOKENS)", () => {
    const parsed = chatRuntimeOptionsSchema.parse({
      temperature: 0.7,
      maxTokens: 128,
      thinkingBudget: 0,
    });
    expect(parsed.maxTokens).toBe(128);
    expect(parsed.thinkingBudget).toBe(0);
  });

  it("clamps and sanitizes out-of-range or NaN custom runtime options", () => {
    const sanitized = sanitizeChatRuntimeOptions({
      temperature: 3.5,
      maxTokens: 12.7,
      thinkingBudget: -50,
    });
    expect(sanitized.temperature).toBe(2);
    expect(sanitized.maxTokens).toBe(128);
    expect(sanitized.thinkingBudget).toBe(0);
    expect(() => chatRuntimeOptionsSchema.parse(sanitized)).not.toThrow();

    const withNaN = sanitizeChatRuntimeOptions({
      temperature: Number.NaN,
      maxTokens: Number.POSITIVE_INFINITY,
      thinkingBudget: Number.NaN,
    });
    expect(withNaN.temperature).toBeNull();
    expect(withNaN.maxTokens).toBeNull();
    expect(withNaN.thinkingBudget).toBeNull();
  });

  it("clamps custom temperature to [0, 1] for Anthropic providers", () => {
    const params = buildGenerationCallParams(
      {
        name: "Claude",
        providerType: "anthropic",
        model: "claude-3-7-sonnet",
        temperature: 0.5,
        maxTokens: 4096,
      },
      { temperature: 1.8 }
    );
    expect(params.temperature).toBe(1);
  });
});

describe("Standalone chat background run manager", () => {
  afterEach(() => {
    resetRunManagerForTests();
  });

  it("delivers navigation live but never replays it on reconnect", async () => {
    const source = createControllableNdjsonStream();
    registerStandaloneRun({
      summary: { runId: "nav", sessionId: "s", assistantId: "a" },
      abortController: new AbortController(), sourceResponse: source.response,
    });
    expect(() => createRunStreamResponse("nav", undefined, "another")).toThrow();
    const live = readNdjsonEvents(createRunStreamResponse("nav"));
    source.push({ type: "ui-action", action: { kind: "navigate_route", route: "/notes" } });
    source.push({ type: "viewer-navigate", unitIndex: 2 });
    source.push({ type: "text-delta", text: "answer" });
    source.push({ type: "done", messageId: "a", meta: {} });
    source.close();
    expect(await live).toHaveLength(4);
    const replay = await readNdjsonEvents(createRunStreamResponse("nav"));
    expect(replay.map(event => event.type)).toEqual(["text-delta", "done"]);
  });

  it("never returns raw server exceptions from a failed stream", async () => {
    registerStandaloneRun({
      summary: { runId: "broken", sessionId: "s", assistantId: "a" },
      abortController: new AbortController(),
      sourceResponse: new Response(new ReadableStream({
        start(controller) { controller.error(new Error("sensitive diagnostic")); },
      })),
    });
    const events = await readNdjsonEvents(createRunStreamResponse("broken"));
    expect(events[0]?.type).toBe("error");
    expect(JSON.stringify(events)).not.toContain("sensitive diagnostic");
  });

  it("keeps running on server when a subscriber disconnects and replays buffered + live events on reconnect", async () => {
    const source = createControllableNdjsonStream();
    const runAbort = new AbortController();

    registerStandaloneRun({
      summary: {
        runId: "run_test_1",
        sessionId: "sess_1",
        assistantId: "msg_a1",
        userMessageId: "msg_u1",
        providerId: "prov_1",
        providerName: "OpenAI",
        model: "gpt-4o",
      },
      abortController: runAbort,
      sourceResponse: source.response,
    });

    expect(getRunningSessionIds()).toEqual(["sess_1"]);
    expect(getActiveRunsForSession("sess_1")).toHaveLength(1);

    // Subscriber 1 connects, reads first chunk, then disconnects (simulating reload/switch)
    const sub1 = createRunStreamResponse("run_test_1");
    const reader1 = sub1.body!.getReader();
    source.push({ type: "text-delta", text: "Hello " });

    const firstRead = await reader1.read();
    expect(firstRead.done).toBe(false);
    await reader1.cancel();

    // Server run must NOT be aborted by subscriber disconnect
    expect(runAbort.signal.aborted).toBe(false);
    expect(getRunningSessionIds()).toEqual(["sess_1"]);

    // More chunks arrive while nobody is listening
    source.push({ type: "text-delta", text: "world" });

    // Subscriber 2 reconnects, receives buffered events + subsequent live events
    const sub2 = createRunStreamResponse("run_test_1");
    const eventsPromise = readNdjsonEvents(sub2);

    source.push({ type: "text-delta", text: "!" });
    source.push({ type: "done", messageId: "msg_a1", meta: {} });
    source.close();

    const events = await eventsPromise;
    const combinedText = events
      .filter((e) => e.type === "text-delta")
      .map((e) => String(e.text))
      .join("");
    expect(combinedText).toBe("Hello world!");
    expect(getRunningSessionIds()).toEqual([]);
  });

  it("supports concurrent Compare Mode runs on the same session and stops all of them explicitly", async () => {
    const srcA = createControllableNdjsonStream();
    const srcB = createControllableNdjsonStream();
    const abortA = new AbortController();
    const abortB = new AbortController();

    registerStandaloneRun({
      summary: {
        runId: "run_cmp_a",
        sessionId: "sess_cmp",
        assistantId: "msg_cmp_a",
        compareGroupId: "cmp_1",
        compareSlot: "A",
        providerId: "prov_a",
        providerName: "Provider A",
        model: "model-a",
      },
      abortController: abortA,
      sourceResponse: srcA.response,
    });

    registerStandaloneRun({
      summary: {
        runId: "run_cmp_b",
        sessionId: "sess_cmp",
        assistantId: "msg_cmp_b",
        compareGroupId: "cmp_1",
        compareSlot: "B",
        providerId: "prov_b",
        providerName: "Provider B",
        model: "model-b",
      },
      abortController: abortB,
      sourceResponse: srcB.response,
    });

    expect(getRunningSessionIds()).toEqual(["sess_cmp"]);
    expect(getActiveRunsForSession("sess_cmp")).toHaveLength(2);

    const { stoppedCount } = stopStandaloneSessionRuns("sess_cmp");
    expect(stoppedCount).toBe(2);
    expect(abortA.signal.aborted).toBe(true);
    expect(abortB.signal.aborted).toBe(true);
    expect(getRunningSessionIds()).toEqual([]);

    srcA.close();
    srcB.close();
  });
});
