import { afterEach, describe, expect, it, vi } from "vitest";
import { indexConversation } from "@/features/chat";
import { fetchAppSettingsApi } from "@/features/settings";

describe("Conversation history", () => {
  it("keeps the nearest prompt through multiple replies and empty turns", () => {
    const reply = { role: "assistant", content: "Answer" };
    const question = { role: "user", content: "Question" };
    expect(indexConversation([reply, question, reply, reply, { ...question, content: "" }, reply, question]))
      .toEqual({ previousPrompts: ["", "", "Question", "Question", "", "", ""], lastAssistant: 5 });
    expect(indexConversation([])).toEqual({ previousPrompts: [], lastAssistant: -1 });
  });
});

describe("Settings on mount", () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it("shares same-turn requests without caching preferences across updates", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ settings: { theme: "dark" } }))
      .mockResolvedValueOnce(Response.json({ settings: { theme: "light" } }));
    vi.stubGlobal("window", {});
    vi.stubGlobal("fetch", fetch);
    const initial = await Promise.all([fetchAppSettingsApi(), fetchAppSettingsApi()]);
    expect(initial).toEqual([{ theme: "dark" }, { theme: "dark" }]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await fetchAppSettingsApi()).toEqual({ theme: "light" });
  });
});
