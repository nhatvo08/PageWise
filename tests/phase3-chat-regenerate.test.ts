import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import {
  resolveActiveMessageChain,
  streamChatReply,
} from "@/features/chat/server";

const aiState = vi.hoisted(() => ({
  lastStreamOptions: null as Record<string, unknown> | null,
  throwNext: false,
  replyText: "Mock reply",
}));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>();
  return {
    ...actual,
    streamText: vi.fn((options: Record<string, unknown>) => {
      aiState.lastStreamOptions = options;
      if (aiState.throwNext) throw new Error("provider down");
      const onFinish = options.onFinish as
        | ((arg: { text: string }) => void)
        | undefined;
      onFinish?.({ text: aiState.replyText });
      return {
        toTextStreamResponse: () =>
          new Response(aiState.replyText, {
            status: 200,
            headers: { "content-type": "text/plain" },
          }),
      };
    }),
    generateText: vi.fn(async () => ({ text: "summary" })),
  };
});

vi.mock("@/lib/ai/provider-factory", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/ai/provider-factory")>();
  return {
    ...actual,
    getActiveChatProvider: () => ({
      id: "provider_mock",
      name: "Mock Provider",
      providerType: "openai-compatible",
      baseUrl: "https://example.com/v1",
      apiKey: "sk-test",
      model: "gpt-4o",
      embeddingModel: "",
      temperature: 0.3,
      maxTokens: 1000,
      isDefaultChat: 1,
      isDefaultFast: 0,
      isDefaultEmbedding: 0,
    }),
    getActiveFastProvider: () => null,
    createLanguageModelFromConfig: () => ({}) as never,
    supportsVisionModel: () => true,
    getEffectiveMaxTokens: () => 1000,
  };
});

describe("Phase 3 chat correctness: image persistence and safe regenerate", () => {
  let tmpDir: string;
  let docId: string;
  let sessionId: string;

  const imageDataUrl =
    "data:image/png;base64," +
    Buffer.from("fake-png-bytes").toString("base64");

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-p3-chat-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
    aiState.lastStreamOptions = null;
    aiState.throwNext = false;
    aiState.replyText = "Initial answer";

    const doc = await ingestDocument({
      buffer: Buffer.from(
        "# Chat Doc\n\n## Unit 1\nThis section explains the left axis of the chart.",
        "utf8"
      ),
      fileName: "chat.md",
    });
    docId = doc.id;
    const db = getDb();
    const now = Date.now();
    sessionId = "chat_p3_session";
    db.insert(schema.chatSessions)
      .values({
        id: sessionId,
        documentId: docId,
        title: "",
        mode: "standard",
        rollingSummary: "",
        createdAt: now,
        updatedAt: now,
      })
      .run();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const makeRequest = (opts?: {
    regenerate?: boolean;
    imageDataUrl?: string;
  }) => ({
    documentId: docId,
    sessionId,
    message: "What does the left axis show?",
    scope: "unit" as const,
    mode: "standard" as const,
    currentUnit: 1,
    includeNotes: false,
    regenerate: opts?.regenerate ?? false,
    imageDataUrl: opts?.imageDataUrl,
    locale: "en" as const,
  });

  it("persists user images and keeps the old assistant when regenerate fails", async () => {
    const first = await streamChatReply(
      makeRequest({ imageDataUrl })
    );
    expect(first.status).toBe(200);
    await first.text();

    const db = getDb();
    let rows = db.select().from(schema.chatMessages).all();
    const userRow = rows.find((r) => r.role === "user");
    expect(userRow?.imageDataUrl).toBe(imageDataUrl);
    expect(rows.filter((r) => r.role === "assistant")).toHaveLength(1);
    expect(rows.find((r) => r.role === "assistant")?.content).toBe(
      "Initial answer"
    );

    // Regenerate fails: previous assistant must survive intact.
    aiState.throwNext = true;
    await expect(streamChatReply(makeRequest({ regenerate: true }))).rejects.toThrow(
      /provider down/i
    );
    rows = db.select().from(schema.chatMessages).all();
    expect(rows.filter((r) => r.role === "user")).toHaveLength(1);
    const assistantsAfterFailure = rows.filter((r) => r.role === "assistant");
    expect(assistantsAfterFailure).toHaveLength(1);
    expect(assistantsAfterFailure[0].content).toBe("Initial answer");

    // Regenerate succeeds: old answer stays as a navigable sibling variant.
    aiState.throwNext = false;
    aiState.replyText = "Regenerated answer";
    const regen = await streamChatReply(makeRequest({ regenerate: true }));
    expect(regen.status).toBe(200);
    await regen.text();

    rows = db.select().from(schema.chatMessages).all();
    expect(rows.filter((r) => r.role === "user")).toHaveLength(1);
    const assistants = rows.filter((r) => r.role === "assistant");
    expect(assistants).toHaveLength(2);
    expect(
      assistants.filter((a) => a.isActiveBranch === 1).map((a) => a.content)
    ).toEqual(["Regenerated answer"]);
    expect(
      assistants.some(
        (a) => a.content === "Initial answer" && a.isActiveBranch === 0
      )
    ).toBe(true);
    expect(
      resolveActiveMessageChain(rows).find((m) => m.role === "assistant")
        ?.content
    ).toBe("Regenerated answer");

    const captured = aiState.lastStreamOptions as {
      messages: Array<{ role: string; content: unknown }>;
    };
    const lastMessage = captured.messages[captured.messages.length - 1];
    expect(lastMessage.role).toBe("user");
    expect(Array.isArray(lastMessage.content)).toBe(true);
    const parts = lastMessage.content as Array<{ type: string }>;
    expect(parts.some((p) => p.type === "image")).toBe(true);
  });
});
