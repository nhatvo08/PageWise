import { afterEach, describe, expect, it, vi } from "vitest";
import { createSessionEdits, consumeChatReply } from "@/features/chat";
import { notifyVaultChange, onVaultChange, replaceNoteSelection } from "@/features/notes";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("AI edits in notes", () => {
  const sourceContent = "📚 Ghi chú\r\nTrùng\r\nTrùng";
  const result = {
    action: "rewrite_selection" as const,
    sourceContent, selectionStart: "📚 Ghi chú\nTrùng\n".length,
    markdown: "Mới",
  };

  it("replaces the selected occurrence even with repeated text and CRLF input", () => {
    expect(replaceNoteSelection(sourceContent, result, "Trùng", "Mới"))
      .toBe("📚 Ghi chú\nTrùng\nMới");
  });

  it("rejects stale or empty suggestions without falling back to the first match", () => {
    expect(replaceNoteSelection(sourceContent + "!", result, "Trùng", "Mới")).toBeNull();
    expect(replaceNoteSelection(sourceContent, result, "Trùng", " ")).toBeNull();
    expect(replaceNoteSelection(sourceContent, result, "Ghi chú", "Mới")).toBeNull();
  });
});

describe("Vault change delivery", () => {
  it("refreshes local listeners once for imports and only remote tabs on autosave", () => {
    const channels = new Set<Channel>();
    class Channel {
      onmessage?: () => void;
      constructor() { channels.add(this); }
      close() { channels.delete(this); }
      postMessage() {
        for (const other of channels) if (other !== this) other.onmessage?.();
      }
    }
    vi.stubGlobal("BroadcastChannel", Channel);
    vi.stubGlobal("window", new EventTarget());
    const remote = new Channel();
    remote.onmessage = vi.fn();
    const a = vi.fn(), b = vi.fn();
    const unsubscribeA = onVaultChange(a);
    const unsubscribeB = onVaultChange(b);
    try {
      notifyVaultChange(true);
      expect(a).not.toHaveBeenCalled();
      expect(b).not.toHaveBeenCalled();
      expect(remote.onmessage).toHaveBeenCalledOnce();
      notifyVaultChange();
      expect(a).toHaveBeenCalledOnce();
      expect(b).toHaveBeenCalledOnce();
      unsubscribeA();
      remote.postMessage();
      expect(a).toHaveBeenCalledOnce();
      expect(b).toHaveBeenCalledTimes(2);
    } finally {
      unsubscribeA();
      unsubscribeB();
    }
    expect(channels.size).toBe(1);
    notifyVaultChange(true);
    expect(remote.onmessage).toHaveBeenCalledTimes(3);
  });
});

describe("Session preference writes", () => {
  it("batches rapid prompt edits with settings and flushes on navigation", async () => {
    vi.useFakeTimers();
    const save = vi.fn(async () => {});
    const edits = createSessionEdits(save, vi.fn());
    for (let i = 0; i < 100; i++) edits.queue("reader", { customSystemPrompt: String(i) });
    edits.queue("reader", { settings: { webSearch: true } });
    expect(save).not.toHaveBeenCalled();
    edits.flushAll();
    await vi.runAllTimersAsync();
    expect(save).toHaveBeenCalledExactlyOnceWith("reader", {
      customSystemPrompt: "99", settings: { webSearch: true },
    });
  });

  it("orders writes by session, including after a failure, without blocking another session", async () => {
    const first = Promise.withResolvers<void>();
    const save = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValue(undefined);
    const failed = vi.fn();
    const edits = createSessionEdits(save, failed);
    edits.queue("a", { customSystemPrompt: "first" });
    edits.flushAll();
    edits.queue("a", { customSystemPrompt: "last" });
    edits.queue("b", { customSystemPrompt: "another" });
    edits.flushAll();
    expect(save.mock.calls.map(([id]) => id)).toEqual(["a", "b"]);
    first.reject(new Error("offline"));
    await edits.flush("a");
    expect(failed).toHaveBeenCalledExactlyOnceWith("a");
    expect(save).toHaveBeenLastCalledWith("a", { customSystemPrompt: "last" });
  });
});

describe("Chat reply scheduling", () => {
  it.each(["text/plain", "application/x-ndjson"])("releases an idle %s stream on stop", async (type) => {
    const cancel = vi.fn();
    const response = new Response(new ReadableStream({ cancel }), { headers: { "Content-Type": type } });
    const controller = new AbortController();
    const update = vi.fn();
    const reply = consumeChatReply(response, {
      initialId: "a", locale: "vi", signal: controller.signal, onUpdate: update,
    });
    controller.abort();
    await expect(reply).rejects.toMatchObject({ name: "AbortError" });
    expect(update).not.toHaveBeenCalled();
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("renders the first long chunk promptly and never drops the final burst", async () => {
    vi.useFakeTimers();
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    let stream!: ReadableStreamDefaultController<Uint8Array>;
    const response = new Response(new ReadableStream({ start(controller) { stream = controller; } }));
    const send = (event: unknown) => stream.enqueue(new TextEncoder().encode(JSON.stringify(event) + "\n"));
    const update = vi.fn();
    const reply = consumeChatReply(response, {
      initialId: "a", locale: "vi", signal: new AbortController().signal, onUpdate: update,
    });
    const first = "A".repeat(9000);
    send({ type: "text-delta", text: first });
    await vi.advanceTimersByTimeAsync(0);
    frames[0](0);
    expect(update.mock.calls[0][0].content).toBe(first);
    for (let i = 0; i < 10; i++) {
      send({ type: "text-delta", text: "ế" });
      await vi.advanceTimersByTimeAsync(5);
    }
    expect(frames).toHaveLength(1);
    send({ type: "done", messageId: "final", meta: {} });
    stream.close();
    expect(await reply).toMatchObject({ messageId: "final", content: first + "ế".repeat(10) });
    await vi.runAllTimersAsync();
    expect(update).toHaveBeenCalledTimes(2);
    expect(frames).toHaveLength(1);
  });
});
