import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createElement, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { parseHTML } from "linkedom";
import { useChatQueueAndSteer } from "@/features/chat";

describe("chat composer queue", () => {
  let root: Root;
  let chat: ReturnType<typeof useChatQueueAndSteer>;
  const sent = vi.fn();

  function Composer({ sessionId, streaming, blocked }: {
    sessionId: string; streaming: boolean; blocked: boolean;
  }) {
    chat = useChatQueueAndSteer({
      sessionId, streaming, blocked,
      onSendQueued(text, claim) {
        if (claim()) sent(sessionId, text);
      },
    });
    return null;
  }

  function show(sessionId: string, streaming: boolean, blocked = false) {
    act(() => root.render(createElement(StrictMode, null,
      createElement(Composer, { sessionId, streaming, blocked }))));
  }

  beforeEach(() => {
    const { window } = parseHTML("<html><body><main></main></body></html>");
    vi.stubGlobal("window", window);
    vi.stubGlobal("document", window.document);
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.useFakeTimers();
    root = createRoot(window.document.querySelector("main")!);
    sent.mockClear();
    show("a", true);
  });

  afterEach(() => {
    act(() => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("reserves synchronously and leaves the sixth draft untouched", async () => {
    const clear = vi.fn();
    await act(async () => {
      const attempts = Array.from({ length: 6 }, (_, n) =>
        chat.submitWhileStreaming(String(n), "queue", clear));
      expect((await Promise.all(attempts)).map(r => r.mode))
        .toEqual(["queued", "queued", "queued", "queued", "queued", "full"]);
    });
    expect(clear).toHaveBeenCalledTimes(5);
    expect(chat.full).toBe(true);
    expect(chat.queue).toHaveLength(5);
  });

  it("cancels a scheduled send on a session change, including A to B to A", () => {
    act(() => { chat.enqueue("private"); });
    show("a", false);
    show("b", false);
    show("a", false);
    act(() => { vi.advanceTimersByTime(200); });
    expect(sent).not.toHaveBeenCalled();
  });

  it("discards stale steering results even if fetch ignores abort", async () => {
    const pending = Promise.withResolvers<Response>();
    vi.stubGlobal("fetch", () => pending.promise);
    let result!: ReturnType<typeof chat.submitWhileStreaming>;
    act(() => { result = chat.submitWhileStreaming("private"); });
    show("b", false);
    await act(async () => {
      pending.resolve(Response.json({ accepted: false }));
      await result;
    });
    act(() => { vi.advanceTimersByTime(200); });
    expect(chat.queue).toHaveLength(0);
    expect(sent).not.toHaveBeenCalled();
  });

  it("sends a late fallback once, after uploads finish, using the edited text", async () => {
    const pending = Promise.withResolvers<Response>();
    vi.stubGlobal("fetch", () => pending.promise);
    let result!: ReturnType<typeof chat.submitWhileStreaming>;
    act(() => { result = chat.submitWhileStreaming("first"); });
    show("a", false, true);
    await act(async () => {
      pending.resolve(Response.json({ accepted: false }));
      await result;
    });
    act(() => { vi.advanceTimersByTime(100); });
    expect(sent).not.toHaveBeenCalled();
    show("a", false);
    act(() => chat.editQueued(chat.queue[0].id, "edited"));
    act(() => { vi.advanceTimersByTime(100); });
    expect(sent).toHaveBeenCalledExactlyOnceWith("a", "edited");
    expect(chat.queue).toHaveLength(0);
  });
});
