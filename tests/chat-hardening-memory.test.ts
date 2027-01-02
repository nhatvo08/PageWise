import fs from "fs";
import os from "os";
import path from "path";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  draftNoteFromReply,
  markActionCardSaved,
  recordSavedNote,
  repairLegacyMessageParents,
  resolveActiveMessageChain,
  switchActiveBranch,
} from "@/features/chat/server";
import {
  buildStandaloneSystemPrompt,
  buildWorkspaceAgentTools,
  createStandaloneSession,
  releaseStandaloneSessionTurn,
  reserveStandaloneSessionTurn,
  resetRunManagerForTests,
  stopStandaloneSessionRuns,
} from "@/features/standalone-chat/server";
import { parseChatMemoryItems } from "@/features/settings";
import { POST as prepareComparePost } from "@/app/api/chat/compare/prepare/route";

describe("Chat hardening and shared memory", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-chat-hardening-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
    resetRunManagerForTests();
  });

  afterEach(() => {
    resetRunManagerForTests();
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("parses durable AI memory items and injects them into the standalone prompt", () => {
    const items = parseChatMemoryItems(
      JSON.stringify([
        {
          id: "mem-1",
          content: "  Prefers concise answers with practical examples.  ",
          enabled: true,
          createdAt: 10,
          updatedAt: 20,
        },
        { content: "   ", enabled: true },
        { id: "mem-2", content: "Studies operating systems", enabled: false },
      ])
    );
    expect(items).toHaveLength(2);
    expect(items[0].content).toBe("Prefers concise answers with practical examples.");
    expect(items[1].enabled).toBe(false);

    const prompt = buildStandaloneSystemPrompt({
      locale: "en",
      memoryItems: ["Prefers concise answers with practical examples."],
      workspaceToolsEnabled: false,
    });
    expect(prompt).toContain("LONG-TERM USER MEMORY");
    expect(prompt).toContain("Prefers concise answers with practical examples.");
  });

  it("repairs a legacy flat conversation before branch-aware edits", () => {
    const db = getDb();
    const session = createStandaloneSession({ title: "Legacy", locale: "en" });
    const rows = [
      { id: "legacy_u1", role: "user", content: "First question", createdAt: 1 },
      { id: "legacy_a1", role: "assistant", content: "First answer", createdAt: 2 },
      { id: "legacy_u2", role: "user", content: "Second question", createdAt: 3 },
    ];
    for (const row of rows) {
      db.insert(schema.chatMessages)
        .values({
          id: row.id,
          sessionId: session.id,
          role: row.role,
          content: row.content,
          citationsJson: "[]",
          partsJson: "[]",
          metaJson: "{}",
          attachmentsJson: "[]",
          parentMessageId: null,
          branchIndex: 0,
          isActiveBranch: 1,
          createdAt: row.createdAt,
        })
        .run();
    }

    repairLegacyMessageParents(session.id);
    const repaired = resolveActiveMessageChain(
      db
        .select()
        .from(schema.chatMessages)
        .where(eq(schema.chatMessages.sessionId, session.id))
        .all()
    );
    expect(repaired.map((row) => row.id)).toEqual(rows.map((row) => row.id));
    const stored = db.select().from(schema.chatMessages).all();
    expect(
      stored.find((row) => row.id === "legacy_a1")?.parentMessageId
    ).toBe("legacy_u1");
    expect(
      stored.find((row) => row.id === "legacy_u2")?.parentMessageId
    ).toBe("legacy_a1");
  });

  it("binds standalone flashcard proposals to a real library document", async () => {
    const now = Date.now();
    getDb()
      .insert(schema.documents)
      .values({
        id: "doc_library_1",
        title: "Operating Systems",
        author: "",
        fileType: "md",
        fileName: "os.md",
        filePath: "os.md",
        totalUnits: 1,
        lastOpenedAt: now,
        createdAt: now,
      })
      .run();
    const tools = buildWorkspaceAgentTools({
      locale: "en",
      documentId: "doc_library_1",
    });
    const withDoc = tools.propose_create_flashcards?.execute as (
      input: Record<string, unknown>,
      options: never
    ) => Promise<Record<string, unknown>>;
    const result = await withDoc(
      {
        cards: [
          { front: "What is paging?", back: "Virtual memory page mapping" },
        ],
      },
      {} as never
    );
    expect(result.__pwActionCard).toMatchObject({
      kind: "create_flashcards",
      documentId: "doc_library_1",
    });

    const withoutDoc = buildWorkspaceAgentTools({ locale: "en" });
    const exec = withoutDoc.propose_create_flashcards?.execute as (
      input: Record<string, unknown>,
      options: never
    ) => Promise<Record<string, unknown>>;
    const blocked = await exec(
      {
        cards: [
          { front: "What is paging?", back: "Virtual memory page mapping" },
        ],
      },
      {} as never
    );
    expect(blocked.__pwActionCard).toBeUndefined();
    expect(blocked.ok).toBe(false);
  });

  it("keeps document-chat note tools scoped instead of exposing the whole vault", () => {
    const tools = buildWorkspaceAgentTools({
      locale: "en",
      documentId: "doc_library_1",
    });
    expect(tools.propose_create_note).toBeDefined();
    expect(tools.read_user_note).toBeDefined();
    expect(tools.propose_daily_note).toBeUndefined();
    expect(tools.propose_create_folder).toBeUndefined();
    expect(tools.inspect_note_vault).toBeUndefined();

    // Merely @mentioning a document in a standalone chat must not remove the
    // vault tools; it only supplies a default target for flashcards.
    const attached = buildWorkspaceAgentTools({
      locale: "en",
      preferredFlashcardDocumentId: "doc_library_1",
    });
    expect(attached.propose_daily_note).toBeDefined();
    expect(attached.propose_create_folder).toBeDefined();
    expect(attached.inspect_note_vault).toBeDefined();

    const prompt = buildStandaloneSystemPrompt({
      locale: "en",
      workspaceToolsEnabled: true,
      documentScopedNotes: true,
    });
    expect(prompt).not.toContain("inspect_note_vault");
    expect(prompt).not.toContain("propose_daily_note");
  });

  it("rejects overlapping turns while allowing both Compare Mode slots", () => {
    const lock = reserveStandaloneSessionTurn("session_lock", "cmp_group");
    expect(reserveStandaloneSessionTurn("session_lock", "cmp_group")).toBe(lock);
    expect(() => reserveStandaloneSessionTurn("session_lock")).toThrow();
    releaseStandaloneSessionTurn(lock);
    releaseStandaloneSessionTurn(lock);
    const single = reserveStandaloneSessionTurn("session_lock");
    expect(single.kind).toBe("single");
    releaseStandaloneSessionTurn(single);
  });

  it("persists action-card approval receipts for non-note cards", () => {
    const db = getDb();
    const session = createStandaloneSession({ title: "Cards", locale: "en" });
    db.insert(schema.chatMessages)
      .values({
        id: "msg_card_1",
        sessionId: session.id,
        role: "assistant",
        content: "Here are cards",
        citationsJson: "[]",
        partsJson: JSON.stringify([
          {
            type: "action-card",
            id: "card_1",
            status: "pending",
            data: {
              kind: "create_flashcards",
              documentId: "doc_1",
              cards: [
                { front: "Q", back: "A", unitIndex: 1, cardType: "qa" },
              ],
            },
          },
        ]),
        metaJson: "{}",
        attachmentsJson: "[]",
        createdAt: Date.now(),
      })
      .run();

    expect(
      markActionCardSaved({ messageId: "msg_card_1", cardId: "card_1" })
    ).toEqual({ status: "saved" });
    const row = db
      .select()
      .from(schema.chatMessages)
      .where(eq(schema.chatMessages.id, "msg_card_1"))
      .get();
    expect(JSON.parse(row!.partsJson)[0].status).toBe("saved");
  });

  it.each([true, false])("rolls back a cancelled comparison and respects concurrent rename=%s", async (rename) => {
    const session = createStandaloneSession({ locale: "en" });
    const prepared = await prepareComparePost(new Request("http://localhost/api/chat/compare/prepare", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId: session.id, message: "Compare me", locale: "en" }),
    }));
    expect(prepared.status).toBe(201);
    const data = await prepared.json();
    expect(data.sessionTitle).toBe("Compare me");
    expect(() => switchActiveBranch(session.id, data.userMessageId)).toThrow(/generating/);
    const db = getDb();
    if (rename) {
      db.update(schema.chatSessions).set({ title: "My title" }).where(eq(schema.chatSessions.id, session.id)).run();
    }
    stopStandaloneSessionRuns(session.id);
    expect(db.select().from(schema.chatMessages).where(eq(schema.chatMessages.sessionId, session.id)).all()).toEqual([]);
    expect(db.select().from(schema.chatSessions).where(eq(schema.chatSessions.id, session.id)).get()?.title)
      .toBe(rename ? "My title" : session.title);
  });

  it("holds the session turn while compare-mode preparation inserts its user message", async () => {
    const session = createStandaloneSession({ title: "Compare", locale: "en" });
    // A normal send currently owns this session.
    const active = reserveStandaloneSessionTurn(session.id);
    const blocked = await prepareComparePost(
      new Request("http://localhost/api/chat/compare/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: session.id,
          message: "Compare two answers",
          locale: "en",
        }),
      })
    );
    expect(blocked.status).toBe(409);
    releaseStandaloneSessionTurn(active);

    const prepared = await prepareComparePost(
      new Request("http://localhost/api/chat/compare/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: session.id,
          message: "Compare two answers",
          locale: "en",
        }),
      })
    );
    expect(prepared.status).toBe(201);
    const data = (await prepared.json()) as { compareGroupId: string };
    expect(() => reserveStandaloneSessionTurn(session.id)).toThrow();
    // The two slots may share the prepared comparison.
    const slotA = reserveStandaloneSessionTurn(session.id, data.compareGroupId);
    const slotB = reserveStandaloneSessionTurn(session.id, data.compareGroupId);
    expect(slotB).toBe(slotA);
    releaseStandaloneSessionTurn(slotA);
    releaseStandaloneSessionTurn(slotB);
  });

  it("does not turn questions or negated requests into automatic note cards", () => {
    expect(draftNoteFromReply("How do I create notes in PageWise?", "# Answer")).toBeNull();
    expect(draftNoteFromReply("Làm sao để tạo ghi chú?", "# Trả lời")).toBeNull();
    expect(draftNoteFromReply("Đừng tạo ghi chú", "# Không")).toBeNull();
    expect(draftNoteFromReply("Không cần tạo ghi chú", "# Không")).toBeNull();
    expect(
      draftNoteFromReply("Hãy tạo một ghi chú về phân trang", "# Phân trang")
    ).toMatchObject({
      data: { kind: "create_note", title: "Phân trang" },
    });
  });

  it("remembers which note was created from an assistant reply", () => {
    const db = getDb();
    const session = createStandaloneSession({ title: "Saved note", locale: "en" });
    db.insert(schema.notes)
      .values({
        id: "note_saved_1",
        documentId: null,
        title: "Saved",
        content: "Body",
        createdAt: 1,
        updatedAt: 1,
      })
      .run();
    db.insert(schema.chatMessages)
      .values({
        id: "msg_saved_1",
        sessionId: session.id,
        role: "assistant",
        content: "Answer",
        citationsJson: "[]",
        partsJson: "[]",
        metaJson: "{}",
        attachmentsJson: "[]",
        createdAt: Date.now(),
      })
      .run();
    recordSavedNote({ messageId: "msg_saved_1", noteId: "note_saved_1" });
    const row = db
      .select()
      .from(schema.chatMessages)
      .where(eq(schema.chatMessages.id, "msg_saved_1"))
      .get();
    expect(JSON.parse(row!.metaJson).savedNoteId).toBe("note_saved_1");
  });
});
