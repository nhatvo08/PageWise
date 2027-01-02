import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { asc, eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { createCourse, createCourseChatSession, streamCourseChatReply } from "@/features/courses/server";
import { streamChatReply, listRunTracesForSession } from "@/features/chat/server";
import {
  createStandaloneSession,
  resetRunManagerForTests,
  streamStandaloneChatReply,
  waitForSessionRunsToSettle,
} from "@/features/standalone-chat/server";

const aiState = vi.hoisted(() => ({
  throwNext: false,
  replyText: "Mock reply",
  streamedParts: [] as string[],
}));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>();
  return {
    ...actual,
    streamText: vi.fn((options: Record<string, unknown>) => {
      if (aiState.throwNext) throw new Error("provider down");
      const onChunk = options.onChunk as
        | ((arg: { chunk: { type: string; text?: string } }) => void)
        | undefined;
      for (const part of aiState.streamedParts) {
        onChunk?.({ chunk: { type: "text-delta", text: part } });
      }
      const onFinish = options.onFinish as
        | ((arg: {
            text: string;
            finishReason: string;
            totalUsage: { inputTokens: number; outputTokens: number };
          }) => void)
        | undefined;
      // AI SDK v7's onFinish.text contains only the final step. The old
      // implementation persisted that and lost text produced before tools.
      onFinish?.({
        text: aiState.replyText,
        finishReason: "stop",
        totalUsage: { inputTokens: 10, outputTokens: 5 },
      });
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

describe("Chat streaming persistence and response variants", () => {
  let tmpDir: string;
  let docId: string;
  let docSessionId: string;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-chat-stream-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
    resetRunManagerForTests();
    aiState.throwNext = false;
    aiState.replyText = "Initial answer";
    aiState.streamedParts = [];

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
    docSessionId = "chat_doc_stream";
    db.insert(schema.chatSessions)
      .values({
        id: docSessionId,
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
    resetRunManagerForTests();
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("serializes course turns and rejects stale branches without adding messages", async () => {
    const course = createCourse({ title: "Course", color: "#2563eb", description: "", documentIds: [docId] });
    const session = createCourseChatSession(course.id, { title: "New Chat", mode: "standard" });
    const input = { message: "hello", sessionId: session.id, documentIds: [docId] };
    const first = streamCourseChatReply(course.id, input);
    await expect(streamCourseChatReply(course.id, input)).rejects.toMatchObject({ status: 409 });
    await (await first).text();
    await expect(streamCourseChatReply(course.id, { ...input, editMessageId: "missing" }))
      .rejects.toMatchObject({ status: 409 });
    await expect(streamCourseChatReply(course.id, { ...input, sessionId: "deleted" }))
      .rejects.toMatchObject({ status: 404 });
    const rows = getDb().select().from(schema.courseChatMessages)
      .where(eq(schema.courseChatMessages.sessionId, session.id)).all();
    expect(rows.map(row => row.role).sort()).toEqual(["assistant", "user"]);
  });

  it("cleans up a synchronous provider failure and leaves no running trace", async () => {
    const session = createStandaloneSession({ locale: "en" });
    aiState.throwNext = true;
    await expect(streamStandaloneChatReply({
      sessionId: session.id, message: "hello", locale: "en", regenerate: false,
    })).rejects.toThrow("provider down");
    expect(listRunTracesForSession(session.id)[0]?.status).toBe("error");
  });

  it("safely truncates titles at emoji boundaries in the reader and standalone chat", async () => {
    const message = "x".repeat(59) + "📖 more";
    const reader = await streamChatReply({
      documentId: docId, sessionId: docSessionId, message, scope: "unit",
      mode: "standard", currentUnit: 1, includeNotes: false, regenerate: false, locale: "en",
    });
    await reader.text();
    expect(decodeURIComponent(reader.headers.get("X-Pagewise-Session-Title")!)).toBe("x".repeat(59));
    const session = createStandaloneSession({ locale: "en" });
    const res = await streamStandaloneChatReply({ sessionId: session.id, message, locale: "en", regenerate: false });
    await res.text();
    expect(decodeURIComponent(res.headers.get("X-Pagewise-Session-Title")!)).toBe("x".repeat(59));
    const rows = getDb().select().from(schema.chatMessages)
      .where(eq(schema.chatMessages.sessionId, session.id)).all();
    expect(rows.find(row => row.role === "user")?.content).toBe(message);
    expect(rows.find(row => row.role === "assistant")?.content).toBe(aiState.replyText);
  });

  it("persists text from every tool step instead of only the final step", async () => {
    aiState.streamedParts = ["First step. ", "Second step."];
    aiState.replyText = "Second step.";
    const res = await streamChatReply({
      documentId: docId,
      sessionId: docSessionId,
      message: "Explain the chart.",
      scope: "unit",
      mode: "standard",
      currentUnit: 1,
      includeNotes: false,
      regenerate: false,
      locale: "en",
    });
    expect(res.status).toBe(200);
    await res.text();
    const assistant = getDb()
      .select()
      .from(schema.chatMessages)
      .where(eq(schema.chatMessages.sessionId, docSessionId))
      .all()
      .find((row) => row.role === "assistant");
    expect(assistant?.content).toBe("First step. Second step.");
  });

  it.each(["[[unit:1|Chart]]", "[[unit:999|Missing]]", "No citation"])(
    "separates retrieved units from citations for %s", async reply => {
      aiState.streamedParts = [reply];
      aiState.replyText = reply;
      const response = await streamChatReply({
        documentId: docId, sessionId: docSessionId, message: "Explain the chart.",
        scope: "unit", mode: "standard", currentUnit: 1, includeNotes: false,
        regenerate: false, locale: "en",
      });
      await response.text();
      const row = getDb().select().from(schema.chatMessages)
        .where(eq(schema.chatMessages.sessionId, docSessionId)).all().find(m => m.role === "assistant")!;
      const meta = JSON.parse(row.metaJson);
      expect(meta.retrievedChunks).toContainEqual(expect.objectContaining({ unitIndex: 1 }));
      expect(meta.citedChunks).toHaveLength(reply.includes("unit:1|") ? 1 : 0);
      expect(JSON.parse(row.citationsJson)).toEqual(meta.citedChunks);
    }
  );

  it("rolls back an empty first answer, including its auto-title", async () => {
    const session = createStandaloneSession({ locale: "en" });
    aiState.replyText = "";
    const response = await streamStandaloneChatReply({
      sessionId: session.id, message: "An unanswered question", locale: "en", regenerate: false,
    });
    await response.text();
    await waitForSessionRunsToSettle(session.id);
    const db = getDb();
    expect(db.select().from(schema.chatMessages)
      .where(eq(schema.chatMessages.sessionId, session.id)).all()).toHaveLength(0);
    expect(db.select().from(schema.chatSessions)
      .where(eq(schema.chatSessions.id, session.id)).get()?.title).toEqual(session.title);
  });

  it("rejects regeneration without an active question on both chat surfaces", async () => {
    const session = createStandaloneSession({ locale: "en" });
    const request = { locale: "en" as const, regenerate: true, message: "Continue" };
    await expect(streamStandaloneChatReply({ ...request, sessionId: session.id }))
      .rejects.toMatchObject({ status: 409 });
    await expect(streamChatReply({
      ...request, sessionId: docSessionId, documentId: docId, currentUnit: 1,
      mode: "standard", scope: "book", includeNotes: false,
    })).rejects.toMatchObject({ status: 409 });
  });

  it("keeps the old standalone answer on failed regenerate and stores successful retries as variants", async () => {
    const session = createStandaloneSession({ title: "Variants", locale: "en" });
    const baseRequest = {
      sessionId: session.id,
      message: "Why is paging useful?",
      locale: "en" as const,
      regenerate: false,
    };

    const first = await streamStandaloneChatReply(baseRequest);
    await first.text();
    await waitForSessionRunsToSettle(session.id);

    const db = getDb();
    let rows = db
      .select()
      .from(schema.chatMessages)
      .where(eq(schema.chatMessages.sessionId, session.id))
      .orderBy(asc(schema.chatMessages.createdAt))
      .all();
    expect(rows.filter((r) => r.role === "assistant")).toHaveLength(1);
    expect(rows.find((r) => r.role === "assistant")?.content).toBe(
      "Initial answer"
    );

    aiState.throwNext = true;
    await expect(
      streamStandaloneChatReply({ ...baseRequest, regenerate: true })
    ).rejects.toThrow(/provider down/i);

    rows = db
      .select()
      .from(schema.chatMessages)
      .where(eq(schema.chatMessages.sessionId, session.id))
      .all();
    expect(rows.filter((r) => r.role === "assistant")).toHaveLength(1);
    expect(
      rows.find((r) => r.role === "assistant")?.content
    ).toBe("Initial answer");

    aiState.throwNext = false;
    aiState.replyText = "Regenerated answer";
    const regen = await streamStandaloneChatReply({
      ...baseRequest,
      regenerate: true,
    });
    await regen.text();
    await waitForSessionRunsToSettle(session.id);

    rows = db
      .select()
      .from(schema.chatMessages)
      .where(eq(schema.chatMessages.sessionId, session.id))
      .all();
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
  });

  it("removes a failed tool-only assistant before parenting a new user turn", async () => {
    const session = createStandaloneSession({ title: "Recovery", locale: "en" });
    const db = getDb();
    const now = Date.now();
    db.insert(schema.chatMessages)
      .values([
        {
          id: "msg_old_user",
          sessionId: session.id,
          role: "user",
          content: "First prompt",
          citationsJson: "[]",
          partsJson: "[]",
          metaJson: "{}",
          attachmentsJson: "[]",
          parentMessageId: null,
          branchIndex: 0,
          isActiveBranch: 1,
          createdAt: now,
        },
        {
          id: "msg_failed_empty",
          sessionId: session.id,
          role: "assistant",
          content: "",
          citationsJson: "[]",
          partsJson: JSON.stringify([
            {
              type: "tool-invocation",
              id: "tool_read",
              toolName: "read_user_note",
              label: "Read note",
              status: "done",
            },
          ]),
          metaJson: JSON.stringify({ finishReason: "tool-calls" }),
          attachmentsJson: "[]",
          parentMessageId: "msg_old_user",
          branchIndex: 0,
          isActiveBranch: 1,
          createdAt: now + 1,
        },
      ])
      .run();

    aiState.replyText = "Recovered answer";
    const res = await streamStandaloneChatReply({
      sessionId: session.id,
      message: "Try again",
      locale: "en",
      regenerate: false,
    });
    await res.text();
    await waitForSessionRunsToSettle(session.id);

    const rows = db
      .select()
      .from(schema.chatMessages)
      .where(eq(schema.chatMessages.sessionId, session.id))
      .all();
    expect(rows.some((row) => row.id === "msg_failed_empty")).toBe(false);
    const newUser = rows.find((row) => row.content === "Try again");
    expect(newUser?.parentMessageId).toBe("msg_old_user");
    expect(rows.some((row) => row.content === "Recovered answer")).toBe(true);
  });
});
