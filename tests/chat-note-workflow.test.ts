import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { convertArrayToReadableStream, MockLanguageModelV3 } from "ai/test";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  approveNoteAction, approveNoteActionSchema, buildNoteTools, noteHistoryText,
  runChatStream, type ChatMessagePart,
} from "@/features/chat/server";
import { buildWorkspaceAgentTools, getStandaloneSessionMessages } from "@/features/standalone-chat/server";
import {
  createNote, createNoteSchema, getNoteById, listNotesAndHighlights,
  listNoteCanvases, listNoteFolders, updateNote,
} from "@/features/notes/server";
import { DEFAULT_PROVIDER_OPTIONS } from "@/lib/ai/provider-options";
import { ingestDocument } from "@/lib/adapters";

let dir: string;
const previousDir = process.env.PAGEWISE_DATA_DIR;
const approval = { messageId: "assistant", cardId: "draft", locale: "vi" } as const;

function saveTurn(parts: ChatMessagePart[], documentId: string | null = null) {
  const db = getDb();
  db.insert(schema.chatSessions).values({
    id: "session", documentId, title: "Math", kind: documentId ? "document" : "standalone",
    createdAt: 1, updatedAt: 1,
  }).run();
  db.insert(schema.chatMessages).values({
    id: "assistant", role: "assistant", sessionId: "session", content: "",
    partsJson: JSON.stringify(parts), createdAt: 2,
  }).run();
}

async function runTool(name: string, input: unknown, documentId?: string) {
  const tools = buildNoteTools({ locale: "vi", read: true, write: true, documentId, totalUnits: 1 });
  const execute = tools[name].execute as (input: unknown, options: unknown) => Promise<{
    __pwActionCard: Extract<ChatMessagePart, { type: "action-card" }>["data"];
    ok: boolean;
    content?: string;
    nextOffset?: number;
  }>;
  return execute(input, { toolCallId: "call", messages: [] });
}

async function propose(name: string, input: unknown, documentId?: string) {
  const result = await runTool(name, input, documentId);
  expect(result.ok).toBe(true);
  saveTurn([{ type: "action-card", id: "draft", data: result.__pwActionCard, status: "pending" }], documentId);
}

async function streamedTurn(toolCall: boolean, request = "Tạo cho tôi một ghi chú") {
  const model = new MockLanguageModelV3({
    doStream: async () => ({
      stream: convertArrayToReadableStream([
        { type: "stream-start", warnings: [] },
        ...(toolCall ? [{
          type: "tool-call" as const, toolCallId: "call", toolName: "propose_create_note",
          input: JSON.stringify({ title: "Limits", contentMarkdown: "Body", category: "review" }),
        }] : [
          { type: "text-start" as const, id: "t" },
          { type: "text-delta" as const, id: "t", delta: "# Limits\nBody" },
          { type: "text-end" as const, id: "t" },
        ]),
        { type: "finish", finishReason: { unified: toolCall ? "tool-calls" : "stop", raw: "stop" },
          usage: { inputTokens: { total: 12, noCache: 12, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 8, text: 8, reasoning: 0 } } },
      ]),
    }),
  });
  const response = runChatStream({
    model, providerCfg: {
      id: "p", providerType: "openai-compatible", model: "mock", name: "Mock",
      apiKey: "", baseUrl: "", temperature: 0, maxTokens: 1000, embeddingModel: "",
      options: DEFAULT_PROVIDER_OPTIONS,
    },
    tools: buildWorkspaceAgentTools({ locale: "vi" }),
    system: "", messages: [{ role: "user", content: request }], userRequest: request,
    callParams: {}, maxSteps: 1, maxOutputTokens: 1000, streamFormat: "events",
    assistantId: "assistant", resolvedSessionTitle: "", locale: "vi",
    initialCitations: [], initialWarnings: [], compactHeaderCitations: "[]",
    finalizeCitations: () => [], onCleanupFailedUser: () => {},
    onPersistAssistant: ({ parts }) => saveTurn(parts),
  });
  const events = (await response.text()).trim().split("\n").map((line) => JSON.parse(line));
  expect(events.filter((e) => e.type === "error")).toEqual([]);
  return events.filter((e) => e.type === "action-card").map((e) => e.part);
}

describe("AI note proposals and approval", () => {
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-note-chat-"));
    process.env.PAGEWISE_DATA_DIR = dir;
    resetDbForTests();
  });
  afterEach(() => {
    resetDbForTests();
    fs.rmSync(dir, { recursive: true, force: true });
    if (previousDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
    else process.env.PAGEWISE_DATA_DIR = previousDir;
  });

  it.each([true, false])("streams a reviewable, durable proposal with tool call = %s", async (toolCall) => {
    const cards = await streamedTurn(toolCall);
    expect(cards).toHaveLength(1);
    expect(cards[0].data).toMatchObject({ kind: "create_note", title: "Limits" });
    expect(listNotesAndHighlights({}).notes).toHaveLength(0);
    const input = { ...approval, cardId: cards[0].id };
    const target = approveNoteAction(input);
    expect(approveNoteAction(input)).toEqual(target);
    expect(listNotesAndHighlights({}).notes).toHaveLength(1);
    expect(getNoteById(target.id)).toMatchObject({
      sourceType: "ai_chat", category: toolCall ? "review" : "key_idea",
      content: toolCall ? "Body" : "# Limits\nBody",
    });
    const parts = getStandaloneSessionMessages("session")[0].parts;
    expect(parts).toContainEqual({ ...cards[0], status: "saved", savedTarget: target });
    expect(noteHistoryText("", JSON.stringify(parts))).toContain(target.id);
  });

  it("does not add a proposal to normal chat or expose disabled tools", async () => {
    expect(await streamedTurn(false, "Explain entropy")).toHaveLength(0);
    const noRead = buildWorkspaceAgentTools({ locale: "en", permissions: { notes: false } });
    expect(noRead.read_user_note).toBeUndefined();
    expect(noRead.propose_update_note).toBeUndefined();
    expect(noRead.inspect_note_vault).toBeUndefined();
    const noWrites = buildWorkspaceAgentTools({ locale: "vi", permissions: { proposeWrites: false } });
    expect(Object.keys(noWrites).filter((k) => k.startsWith("propose_"))).toEqual([]);
    expect(approveNoteActionSchema.safeParse({ ...approval, content: "changed" }).success).toBe(false);
  });

  it("keeps the reader scoped and preserves note metadata", async () => {
    const doc = await ingestDocument({ buffer: Buffer.from("# Math"), fileName: "math.md" });
    const outside = createNote(createNoteSchema.parse({ title: "Outside" }));
    expect((await runTool("read_user_note", { noteId: outside.id }, doc.id)).ok).toBe(false);
    await propose("propose_create_note", {
      title: "Review", contentMarkdown: "# Recall", category: "question", unitIndex: 1,
      tags: ["quiz"], aliases: ["Q"], properties: [{ key: "level", value: "A" }], isPinned: true,
    }, doc.id);
    const { id } = approveNoteAction(approval);
    expect(getNoteById(id)).toMatchObject({ category: "question", documentId: doc.id,
      unitIndex: 1, aliases: ["Q"], tags: ["quiz"], properties: { level: "A" }, isPinned: true });
  });

  it("pages through long notes and applies a targeted edit once", async () => {
    const body = "a".repeat(16010) + "END";
    const note = createNote(createNoteSchema.parse({ title: "Course", content: body, tags: ["keep"] }));
    expect((await runTool("read_user_note", { noteId: note.id })).nextOffset).toBe(16000);
    expect((await runTool("read_user_note", { noteId: note.id, offset: 16000 })).content).toBe(body.slice(16000));
    await propose("propose_update_note", { noteId: note.id, updatedAt: note.updatedAt,
      replace: { before: "END", after: "$&" }, isPinned: true });
    expect(getNoteById(note.id).content).toBe(body);
    approveNoteAction(approval);
    approveNoteAction(approval);
    expect(getNoteById(note.id)).toMatchObject({ content: body.slice(0, -3) + "$&", tags: ["keep"], isPinned: true });
  });

  it("rejects stale edits without marking the card saved", async () => {
    const note = createNote(createNoteSchema.parse({ title: "Course", content: "Intro" }));
    await propose("propose_update_note", { noteId: note.id, updatedAt: note.updatedAt, append: "Quiz" });
    updateNote(note.id, { content: "Manual change" });
    expect(() => approveNoteAction(approval)).toThrow(/đã thay đổi/);
    expect(getNoteById(note.id).content).toBe("Manual change");
    expect(getStandaloneSessionMessages("session")[0].parts?.[0]).toMatchObject({ status: "pending" });
  });

  it("appends to the existing daily entry exactly once", async () => {
    const note = createNote(createNoteSchema.parse({ dailyDate: "2026-02-28", content: "A" }));
    await propose("propose_daily_note", { date: note.dailyDate, contentMarkdown: "B" });
    approveNoteAction(approval);
    approveNoteAction(approval);
    expect(getNoteById(note.id).content).toBe("A\n\nB");
  });

  it("creates only approved folders and canvases", async () => {
    const folder = await runTool("propose_create_folder", { name: "Math" });
    const canvas = await runTool("propose_create_canvas", { title: "Map", cards: ["A", "B"],
      connections: [{ from: 1, to: 2 }] });
    saveTurn([folder, canvas].map((r, i) => ({
      type: "action-card", id: String(i), data: r.__pwActionCard,
    })));
    expect(listNoteFolders()).toHaveLength(0);
    approveNoteAction({ ...approval, cardId: "0" });
    expect(listNoteFolders()[0].name).toBe("Math");
    expect(listNoteCanvases()).toHaveLength(0);
    approveNoteAction({ ...approval, cardId: "1" });
    expect(listNoteCanvases()[0].data.edges[0]).toMatchObject({ fromNode: "1", toNode: "2" });
  });

  it("can finish a long read-before-write tool loop with a note card", async () => {
    const body = "a".repeat(100_000);
    const note = createNote(createNoteSchema.parse({ title: "Long spec", content: body }));
    let step = 0;
    const model = new MockLanguageModelV3({
      doStream: async () => {
        step += 1;
        if (step <= 7) {
          return {
            stream: convertArrayToReadableStream([
              { type: "stream-start" as const, warnings: [] },
              {
                type: "tool-call" as const,
                toolCallId: `read_${step}`,
                toolName: "read_user_note",
                input: JSON.stringify({
                  noteId: note.id,
                  offset: (step - 1) * 16_000,
                }),
              },
              {
                type: "finish" as const,
                finishReason: { unified: "tool-calls" as const, raw: "tool_calls" },
                usage: {
                  inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
                  outputTokens: { total: 4, text: 4, reasoning: 0 },
                },
              },
            ]),
          };
        }
        if (step === 8) {
          return {
            stream: convertArrayToReadableStream([
              { type: "stream-start" as const, warnings: [] },
              {
                type: "tool-call" as const,
                toolCallId: "propose",
                toolName: "propose_update_note",
                input: JSON.stringify({
                  noteId: note.id,
                  updatedAt: note.updatedAt,
                  append: "END",
                }),
              },
              {
                type: "finish" as const,
                finishReason: { unified: "tool-calls" as const, raw: "tool_calls" },
                usage: {
                  inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
                  outputTokens: { total: 4, text: 4, reasoning: 0 },
                },
              },
            ]),
          };
        }
        return {
          stream: convertArrayToReadableStream([
            { type: "stream-start" as const, warnings: [] },
            { type: "text-start" as const, id: "t" },
            { type: "text-delta" as const, id: "t", delta: "Done." },
            { type: "text-end" as const, id: "t" },
            {
              type: "finish" as const,
              finishReason: { unified: "stop" as const, raw: "stop" },
              usage: {
                inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
                outputTokens: { total: 4, text: 4, reasoning: 0 },
              },
            },
          ]),
        };
      },
    });
    let persistedParts: ChatMessagePart[] = [];
    const response = runChatStream({
      model,
      providerCfg: {
        id: "p",
        providerType: "openai-compatible",
        model: "mock",
        name: "Mock",
        apiKey: "",
        baseUrl: "",
        temperature: 0,
        maxTokens: 1000,
        embeddingModel: "",
        options: DEFAULT_PROVIDER_OPTIONS,
      },
      tools: buildWorkspaceAgentTools({ locale: "en" }),
      system: "",
      messages: [{ role: "user", content: "Extend the long spec" }],
      userRequest: "Extend the long spec",
      callParams: {},
      maxSteps: 24,
      maxOutputTokens: 1000,
      streamFormat: "events",
      assistantId: "assistant",
      resolvedSessionTitle: "",
      locale: "en",
      initialCitations: [],
      initialWarnings: [],
      compactHeaderCitations: "[]",
      finalizeCitations: () => [],
      onCleanupFailedUser: () => {},
      onPersistAssistant: ({ parts }) => {
        persistedParts = parts;
      },
    });
    const events = (await response.text())
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as Record<string, unknown>);
    expect(step).toBeGreaterThan(6);
    expect(events.some((event) => event.type === "action-card")).toBe(true);
    expect(
      persistedParts.some(
        (part) =>
          part.type === "action-card" && part.data.kind === "update_note"
      )
    ).toBe(true);
  });
});
