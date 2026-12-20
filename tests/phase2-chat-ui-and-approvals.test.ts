import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  buildVersionedArtifacts,
  chatRequestSchema,
  computeLineDiff,
  sanitizeChatRuntimeOptions,
  type CanvasArtifact,
} from "@/features/chat";
import {
  approveNoteAction,
  type ChatMessagePart,
} from "@/features/chat/server";
import {
  createNote,
  createNoteSchema,
  getNoteById,
} from "@/features/notes/server";
import { DEFAULT_APP_SETTINGS } from "@/features/settings";

describe("Phase 2: Claude/DeepSeek UI, Artifacts Versioning, Diffs & Inline Edit Approvals", () => {
  let tmpDir: string;
  const prevDir = process.env.PAGEWISE_DATA_DIR;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-phase2-ui-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (prevDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
    else process.env.PAGEWISE_DATA_DIR = prevDir;
  });

  it("computes accurate LCS line diffs for visual update previews", () => {
    const diff = computeLineDiff(
      "line 1\nold line\nline 3",
      "line 1\nnew line\nline 3\nadded line"
    );
    expect(diff).toEqual([
      { kind: "context", text: "line 1" },
      { kind: "removed", text: "old line" },
      { kind: "added", text: "new line" },
      { kind: "context", text: "line 3" },
      { kind: "added", text: "added line" },
    ]);
  });

  it("versions repeated artifacts with matching language and title (v1/v2)", () => {
    const raw: CanvasArtifact[] = [
      {
        id: "m1:a0",
        language: "html",
        codeLang: "html",
        title: "Interactive Chart",
        code: "<div>v1</div>",
      },
      {
        id: "m1:a1",
        language: "mermaid",
        codeLang: "mermaid",
        title: "Architecture",
        code: "graph TD; A-->B;",
      },
      {
        id: "m2:a0",
        language: "html",
        codeLang: "html",
        title: "interactive chart",
        code: "<div>v2</div>",
      },
    ];
    const versioned = buildVersionedArtifacts(raw);
    expect(versioned[0]).toMatchObject({ version: 1, totalVersions: 2 });
    expect(versioned[1]).toMatchObject({ version: 1, totalVersions: 1 });
    expect(versioned[2]).toMatchObject({ version: 2, totalVersions: 2 });
  });

  it("applies inline user edits before approving create_note and update_note proposals", () => {
    const db = getDb();
    const now = Date.now();
    db.insert(schema.chatSessions)
      .values({
        id: "sess-p2",
        documentId: null,
        title: "Phase 2 Edits",
        mode: "general",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const createCard: ChatMessagePart = {
      type: "action-card",
      id: "card-create-1",
      status: "pending",
      data: {
        kind: "create_note",
        title: "Original AI Title",
        contentMarkdown: "Original AI content",
        unitIndex: null,
      },
    };
    db.insert(schema.chatMessages)
      .values({
        id: "msg-create-1",
        sessionId: "sess-p2",
        role: "assistant",
        content: "Here is a note draft.",
        partsJson: JSON.stringify([createCard]),
        createdAt: now,
      })
      .run();

    const createdTarget = approveNoteAction({
      messageId: "msg-create-1",
      cardId: "card-create-1",
      locale: "en",
      edits: {
        title: "User Refined Title",
        contentMarkdown: "User refined markdown body",
      },
    });
    expect(createdTarget.type).toBe("note");
    const savedNote = getNoteById(createdTarget.id);
    expect(savedNote.title).toBe("User Refined Title");
    expect(savedNote.content).toBe("User refined markdown body");

    // Now test update_note with inline replaceAfter edit
    const existing = createNote(
      createNoteSchema.parse({
        title: "Base Note",
        content: "Alpha beta gamma",
        category: "key_idea",
        sourceType: "manual",
      })
    );
    const updateCard: ChatMessagePart = {
      type: "action-card",
      id: "card-update-1",
      status: "pending",
      data: {
        kind: "update_note",
        noteId: existing.id,
        title: existing.title,
        expectedUpdatedAt: existing.updatedAt,
        replace: { before: "beta", after: "AI beta" },
        changes: {},
      },
    };
    db.insert(schema.chatMessages)
      .values({
        id: "msg-update-1",
        sessionId: "sess-p2",
        role: "assistant",
        content: "Update draft",
        partsJson: JSON.stringify([updateCard]),
        createdAt: now + 1,
      })
      .run();

    approveNoteAction({
      messageId: "msg-update-1",
      cardId: "card-update-1",
      locale: "en",
      edits: {
        replaceAfter: "USER BETA",
      },
    });
    const updatedNote = getNoteById(existing.id);
    expect(updatedNote.content).toBe("Alpha USER BETA gamma");
  });

  it("sanitizes runtime options preserving autoApproveSafeWrites, pinnedContexts, and regenerateMessageId", () => {
    const sanitized = sanitizeChatRuntimeOptions({
      autoApproveSafeWrites: true,
      pinnedContexts: [
        { id: "unit:2", kind: "unit", label: "Page 2", unitIndex: 2 },
      ],
    });
    expect(sanitized.autoApproveSafeWrites).toBe(true);
    expect(sanitized.pinnedContexts).toHaveLength(1);
    expect(sanitized.pinnedContexts?.[0]?.id).toBe("unit:2");

    const parsedReq = chatRequestSchema.parse({
      documentId: "doc-1",
      sessionId: "sess-1",
      message: "Retry this",
      regenerate: true,
      regenerateMessageId: "msg-older-assistant",
    });
    expect(parsedReq.regenerateMessageId).toBe("msg-older-assistant");
    expect(DEFAULT_APP_SETTINGS.chatAutoApproveSafeWrites).toBe(false);
  });
});
