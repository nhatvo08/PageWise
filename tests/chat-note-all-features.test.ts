import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  approveNoteAction,
  buildNoteTools,
  type ChatMessagePart,
} from "@/features/chat/server";
import { buildWorkspaceAgentTools } from "@/features/standalone-chat/server";
import {
  createNote,
  createNoteSchema,
  createNoteFolder,
  getNoteById,
  getNoteCanvasById,
  getOrCreateDailyNote,
  listNoteCanvases,
  listNoteFolders,
  updateNote,
} from "@/features/notes/server";

let dir: string;
const previousDir = process.env.PAGEWISE_DATA_DIR;
let messageSeq = 0;

function saveTurn(parts: ChatMessagePart[], documentId: string | null = null) {
  const db = getDb();
  const messageId = `assistant-${++messageSeq}`;
  const sessionId = `session-${messageSeq}`;
  db.insert(schema.chatSessions)
    .values({
      id: sessionId,
      documentId,
      title: "Math",
      kind: documentId ? "document" : "standalone",
      createdAt: 1,
      updatedAt: 1,
    })
    .run();
  db.insert(schema.chatMessages)
    .values({
      id: messageId,
      role: "assistant",
      sessionId,
      content: "",
      partsJson: JSON.stringify(parts),
      createdAt: 2,
    })
    .run();
  return messageId;
}

async function runTool(name: string, input: unknown) {
  const tools = buildNoteTools({ locale: "vi", read: true, write: true });
  const execute = tools[name].execute as (
    input: unknown,
    options: unknown
  ) => Promise<{
    ok?: boolean;
    error?: string;
    __pwActionCard?: Extract<ChatMessagePart, { type: "action-card" }>["data"];
  }>;
  return execute(input, { toolCallId: "call", messages: [] });
}

async function propose(name: string, input: unknown) {
  const result = await runTool(name, input);
  expect(result.ok).toBe(true);
  const data = result.__pwActionCard!;
  const messageId = saveTurn([
    { type: "action-card", id: "draft", data, status: "pending" },
  ]);
  return { messageId, data };
}

function approve(messageId: string) {
  return approveNoteAction({ messageId, cardId: "draft", locale: "vi" });
}

describe("AI note tools — tolerant inputs and full vault feature set", () => {
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-note-full-"));
    process.env.PAGEWISE_DATA_DIR = dir;
    resetDbForTests();
    messageSeq = 0;
  });
  afterEach(() => {
    resetDbForTests();
    fs.rmSync(dir, { recursive: true, force: true });
    if (previousDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
    else process.env.PAGEWISE_DATA_DIR = previousDir;
  });

  it("normalizes human-readable property keys instead of failing the note", async () => {
    const content = "x".repeat(50_000);
    const result = await runTool("propose_create_note", {
      title: "&amp; Đặc tả &amp; chất lượng",
      contentMarkdown: content,
      properties: [
        { key: "Tên dự án", value: "VioSense-AI" },
        { key: "Chuẩn tham chiếu", value: "ISO/IEC 25010:2023" },
        { key: "constructor", value: "safe" },
      ],
      tags: ["Cuộc thi AI", "SRS", "#srs"],
      aliases: ["Spec"],
      category: "not-a-real-category",
    });
    expect(result.ok).toBe(true);
    const data = result.__pwActionCard as Extract<
      Extract<ChatMessagePart, { type: "action-card" }>["data"],
      { kind: "create_note" }
    >;
    expect(data.title).toBe("& Đặc tả & chất lượng");
    expect(data.contentMarkdown).toHaveLength(50_000);
    expect(data.category).toBe("key_idea");
    expect(data.properties).toEqual({
      Ten_du_an: "VioSense-AI",
      Chuan_tham_chieu: "ISO/IEC 25010:2023",
      field_constructor: "safe",
    });
    expect(data.tags).toEqual(["Cuộc thi AI", "SRS"]);

    const messageId = saveTurn([
      { type: "action-card", id: "draft", data, status: "pending" },
    ]);
    const target = approve(messageId);
    expect(getNoteById(target.id)).toMatchObject({
      title: "& Đặc tả & chất lượng",
      properties: data.properties,
      tags: ["Cuộc thi AI", "SRS"],
      sourceType: "ai_chat",
    });
  });

  it("parses JSON-encoded tags and aliases returned by models", async () => {
    const result = await runTool("propose_create_note", {
      title: "JSON tags",
      contentMarkdown: "# JSON tags\n\nBody",
      tags: '["hệ điều hành","bộ nhớ ảo","paging"]',
      aliases: '["Paging","Phân trang"]',
    });
    expect(result.ok).toBe(true);
    const data = result.__pwActionCard as Extract<
      Extract<ChatMessagePart, { type: "action-card" }>["data"],
      { kind: "create_note" }
    >;
    expect(data.tags).toEqual(["hệ điều hành", "bộ nhớ ảo", "paging"]);
    expect(data.aliases).toEqual(["Paging", "Phân trang"]);
  });

  it("returns a corrective tool result instead of throwing for oversized content", async () => {
    const result = await runTool("propose_create_note", {
      title: "Too big",
      contentMarkdown: "a".repeat(200_001),
    });
    expect(result.ok).toBe(false);
    expect(result.error).toContain("200");
    expect(result.__pwActionCard).toBeUndefined();
  });

  it("proposes update/delete note and applies them only after approval", async () => {
    const note = createNote(
      createNoteSchema.parse({ title: "Course", content: "Intro", tags: ["keep"] })
    );
    const stale = await runTool("propose_update_note", {
      noteId: note.id,
      updatedAt: note.updatedAt - 1,
      append: "Never",
    });
    expect(stale.ok).toBe(false);

    const update = await propose("propose_update_note", {
      noteId: note.id,
      updatedAt: note.updatedAt,
      append: "Body",
      properties: [{ key: "Mức độ", value: "Cơ bản" }],
    });
    expect(getNoteById(note.id).content).toBe("Intro");
    approve(update.messageId);
    expect(getNoteById(note.id)).toMatchObject({
      content: "Intro\n\nBody",
      properties: { Muc_do: "Cơ bản" },
      tags: ["keep"],
    });

    const latest = getNoteById(note.id);
    const deletion = await propose("propose_delete_note", {
      noteId: note.id,
      updatedAt: latest.updatedAt,
    });
    expect(getNoteById(note.id)).toBeTruthy();
    expect(approve(deletion.messageId)).toMatchObject({
      type: "note",
      deleted: true,
    });
    expect(() => getNoteById(note.id)).toThrow();
  });

  it("manages folders through approval cards", async () => {
    const root = createNoteFolder({
      name: "Root",
      parentId: null,
      icon: "",
      sortOrder: 0,
    });
    const folder = await propose("propose_create_folder", {
      name: "Math",
      parentId: root.id,
    });
    approve(folder.messageId);
    const math = listNoteFolders().find((f) => f.name === "Math")!;
    expect(math.parentId).toBe(root.id);

    const rename = await propose("propose_update_folder", {
      folderId: math.id,
      name: "Mathematics",
      parentId: null,
    });
    approve(rename.messageId);
    expect(listNoteFolders().find((f) => f.id === math.id)).toMatchObject({
      name: "Mathematics",
      parentId: null,
    });

    const deletion = await propose("propose_delete_folder", {
      folderId: math.id,
    });
    approve(deletion.messageId);
    expect(listNoteFolders().some((f) => f.id === math.id)).toBe(false);
  });

  it("reads, updates and deletes canvases through approval cards", async () => {
    const created = await propose("propose_create_canvas", {
      title: "Map",
      cards: ["A", "B"],
      connections: [{ from: 1, to: 2 }],
    });
    const canvasTarget = approve(created.messageId);
    expect(listNoteCanvases()).toHaveLength(1);
    const canvas = getNoteCanvasById(canvasTarget.id);

    const read = await runTool("read_note_canvas", { canvasId: canvas.id });
    expect(read.ok).toBe(true);
    expect((read as { updatedAt: number }).updatedAt).toBe(canvas.updatedAt);

    const update = await propose("propose_update_canvas", {
      canvasId: canvas.id,
      expectedUpdatedAt: canvas.updatedAt,
      title: "Map v2",
      cards: ["A", "B", "C"],
      connections: [
        { from: 1, to: 2 },
        { from: 2, to: 3 },
      ],
    });
    approve(update.messageId);
    const updated = getNoteCanvasById(canvas.id);
    expect(updated).toMatchObject({ title: "Map v2" });
    expect(updated.data.nodes).toHaveLength(3);
    expect(updated.data.edges).toHaveLength(2);

    const deletion = await propose("propose_delete_canvas", {
      canvasId: canvas.id,
      updatedAt: updated.updatedAt,
    });
    approve(deletion.messageId);
    expect(listNoteCanvases()).toHaveLength(0);
  });

  it("reads daily journals without creating them", async () => {
    const missing = await runTool("read_daily_note", {});
    expect(missing).toMatchObject({ ok: true, exists: false });

    const { note } = getOrCreateDailyNote({ date: "2026-02-28", locale: "vi" });
    const found = await runTool("read_daily_note", { date: "2026-02-28" });
    expect(found).toMatchObject({
      ok: true,
      exists: true,
      note: { id: note.id },
    });
  });

  it("keeps vault write tools behind note and write permissions", async () => {
    const noNotes = buildWorkspaceAgentTools({
      locale: "vi",
      permissions: { notes: false },
    });
    expect(noNotes.propose_create_note).toBeDefined();
    expect(noNotes.propose_update_note).toBeUndefined();
    expect(noNotes.propose_delete_note).toBeUndefined();
    expect(noNotes.propose_delete_folder).toBeUndefined();
    expect(noNotes.inspect_note_vault).toBeUndefined();

    const noWrites = buildWorkspaceAgentTools({
      locale: "vi",
      permissions: { proposeWrites: false },
    });
    expect(
      Object.keys(noWrites).filter((key) => key.startsWith("propose_"))
    ).toEqual([]);
    expect(noWrites.propose_delete_canvas).toBeUndefined();
  });

  it("rejects stale note edits without marking the card saved", async () => {
    const note = createNote(
      createNoteSchema.parse({ title: "Course", content: "Intro" })
    );
    const result = await runTool("propose_update_note", {
      noteId: note.id,
      updatedAt: note.updatedAt,
      append: "Quiz",
    });
    const data = result.__pwActionCard!;
    const messageId = saveTurn([
      { type: "action-card", id: "draft", data, status: "pending" },
    ]);
    updateNote(note.id, { content: "Manual change" });
    expect(() => approve(messageId)).toThrow(/đã thay đổi/);
    expect(getNoteById(note.id).content).toBe("Manual change");
  });
});
