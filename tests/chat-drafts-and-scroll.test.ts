import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHAT_DRAFTS_STORAGE_KEY,
  clearAllSessionDrafts,
  clearChatDraft,
  clearChatDraftsForSessions,
  formatDraftPreview,
  migrateChatDraft,
  readChatDraft,
  readRestoredChatDraft,
  readTransientDraftImage,
  resetChatDraftStoreForTests,
  saveChatDraft,
  saveTransientDraftImage,
  sessionDraftKey,
  standaloneNewDraftKey,
  useChatDraftMap,
} from "@/features/chat";

function createMockStorage() {
  const map = new Map<string, string>();
  return {
    map,
    storage: {
      getItem: vi.fn((key: string) => map.get(key) ?? null),
      setItem: vi.fn((key: string, val: string) => {
        map.set(key, val);
      }),
      removeItem: vi.fn((key: string) => {
        map.delete(key);
      }),
      clear: vi.fn(() => {
        map.clear();
      }),
      key: vi.fn((idx: number) => [...map.keys()][idx] ?? null),
      get length() {
        return map.size;
      },
    } as Storage,
  };
}

describe("chat draft persistence store", () => {
  let mock: ReturnType<typeof createMockStorage>;

  beforeEach(() => {
    resetChatDraftStoreForTests();
    mock = createMockStorage();
    vi.stubGlobal("window", {
      localStorage: mock.storage,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
  });

  afterEach(() => {
    resetChatDraftStoreForTests();
    vi.unstubAllGlobals();
  });

  it("persists and isolates drafts per session and new-chat scope", () => {
    const k1 = sessionDraftKey("sess-1");
    const k2 = sessionDraftKey("sess-2");
    const kNew = standaloneNewDraftKey(true);
    const kQuick = standaloneNewDraftKey(false);

    saveChatDraft(k1, { text: "Draft for session 1" });
    saveChatDraft(k2, {
      text: "Draft for session 2",
      workspaceRefs: [{ kind: "document", id: "d1", title: "Paper.pdf" }],
      attachments: [
        {
          id: "att-1",
          name: "notes.txt",
          url: "/api/chat/attachments/notes.txt",
          mediaType: "text/plain",
          size: 42,
          kind: "document",
        },
      ],
    });
    saveChatDraft(kNew, { text: "Half-typed new chat" });
    saveChatDraft(kQuick, { text: "Quick drawer note" });

    // Simulate page reload by clearing in-memory cache while preserving localStorage
    resetChatDraftStoreForTests();

    expect(readChatDraft(k1)?.text).toBe("Draft for session 1");
    expect(readChatDraft(k2)).toMatchObject({
      text: "Draft for session 2",
      workspaceRefs: [{ kind: "document", id: "d1", title: "Paper.pdf" }],
      attachments: [expect.objectContaining({ id: "att-1", name: "notes.txt" })],
    });
    expect(readChatDraft(kNew)?.text).toBe("Half-typed new chat");
    expect(readChatDraft(kQuick)?.text).toBe("Quick drawer note");
  });

  it("removes empty or whitespace-only drafts without refs or attachments", () => {
    const key = sessionDraftKey("sess-empty");
    saveChatDraft(key, { text: "Something" });
    expect(readChatDraft(key)?.text).toBe("Something");

    saveChatDraft(key, { text: "   \n\t  " });
    expect(readChatDraft(key)).toBeNull();
    expect(mock.map.has(CHAT_DRAFTS_STORAGE_KEY)).toBe(false);
  });

  it("preserves drafts that have workspace refs or attachments even with blank text", () => {
    const key = sessionDraftKey("sess-ref-only");
    saveChatDraft(key, {
      text: "",
      workspaceRefs: [{ kind: "note", id: "n1", title: "Lecture 1" }],
    });

    const entry = readChatDraft(key);
    expect(entry).not.toBeNull();
    expect(entry?.workspaceRefs).toHaveLength(1);
    expect(formatDraftPreview(entry!)).toBe("@Lecture 1");
  });

  it("migrates a new-chat draft and transient image when a session is created", () => {
    const fromKey = standaloneNewDraftKey(true);
    const toKey = sessionDraftKey("created-99");

    saveChatDraft(fromKey, {
      text: "Analyze this file",
      workspaceRefs: [{ kind: "course", id: "c1", title: "ML 101" }],
    });
    saveTransientDraftImage(fromKey, "data:image/png;base64,abc123");

    migrateChatDraft(fromKey, toKey);

    expect(readChatDraft(fromKey)).toBeNull();
    expect(readTransientDraftImage(fromKey)).toBeNull();
    expect(readRestoredChatDraft(toKey)).toEqual({
      text: "Analyze this file",
      workspaceRefs: [{ kind: "course", id: "c1", title: "ML 101" }],
      attachments: [],
      attachedImage: "data:image/png;base64,abc123",
    });
    // Transient base64 image must never be written to localStorage
    expect(mock.map.get(CHAT_DRAFTS_STORAGE_KEY)).not.toContain("data:image/png");
  });

  it("clears individual, batch, and all session drafts without removing new-chat draft", () => {
    const kNew = standaloneNewDraftKey(true);
    saveChatDraft(kNew, { text: "Keep new chat draft" });
    saveChatDraft(sessionDraftKey("s1"), { text: "One" });
    saveChatDraft(sessionDraftKey("s2"), { text: "Two" });
    saveChatDraft(sessionDraftKey("s3"), { text: "Three" });

    clearChatDraft(sessionDraftKey("s1"));
    expect(readChatDraft(sessionDraftKey("s1"))).toBeNull();
    expect(readChatDraft(sessionDraftKey("s2"))?.text).toBe("Two");

    clearChatDraftsForSessions(["s2"]);
    expect(readChatDraft(sessionDraftKey("s2"))).toBeNull();
    expect(readChatDraft(sessionDraftKey("s3"))?.text).toBe("Three");

    clearAllSessionDrafts();
    expect(readChatDraft(sessionDraftKey("s3"))).toBeNull();
    expect(readChatDraft(kNew)?.text).toBe("Keep new chat draft");
  });

  it("evicts oldest drafts beyond capacity and recovers from corrupted storage", () => {
    let now = 1_000;
    const nowSpy = vi.spyOn(Date, "now").mockImplementation(() => {
      now += 10;
      return now;
    });
    try {
      for (let i = 0; i < 90; i++) {
        saveChatDraft(sessionDraftKey(`s-${i}`), { text: `Draft ${i}` });
      }
      expect(readChatDraft(sessionDraftKey("s-0"))).toBeNull();
      expect(readChatDraft(sessionDraftKey("s-89"))?.text).toBe("Draft 89");
    } finally {
      nowSpy.mockRestore();
    }

    mock.map.set(CHAT_DRAFTS_STORAGE_KEY, "{broken json");
    resetChatDraftStoreForTests();
    expect(readChatDraft(sessionDraftKey("s-89"))).toBeNull();
  });

  it("renders useChatDraftMap safely during SSR without touching localStorage", () => {
    vi.unstubAllGlobals();
    resetChatDraftStoreForTests();
    const getItem = vi.fn(() => null);
    vi.stubGlobal("localStorage", { getItem });

    function Probe() {
      const drafts = useChatDraftMap();
      return createElement("span", null, `count:${Object.keys(drafts).length}`);
    }

    const html = renderToStaticMarkup(createElement(Probe));
    expect(html).toContain("count:0");
    expect(getItem).not.toHaveBeenCalled();
  });
});
