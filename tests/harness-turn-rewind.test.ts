import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  listSandboxFiles,
  readSandboxFileText,
  writeSandboxFileBuffer,
} from "@/features/sandbox/server";
import {
  captureTurnCheckpoint,
  listTurnCheckpoints,
  rewindSessionToCheckpoint,
} from "@/features/chat/server";

let tmpDir: string;
const prevDataDir = process.env.PAGEWISE_DATA_DIR;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-m1-rewind-"));
  process.env.PAGEWISE_DATA_DIR = tmpDir;
  resetDbForTests();
  getDb();
});

afterEach(() => {
  resetDbForTests();
  if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
  else process.env.PAGEWISE_DATA_DIR = prevDataDir;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("Milestone 1: Unified Turn Checkpoint & Rewind", () => {
  it("atomically rewinds conversation, sandbox files, artifact revisions, and notes", () => {
    const db = getDb();
    const t0 = Date.now() - 5000;
    const sessionId = "ses_rewind_1";

    // Seed session, baseline note, baseline sandbox file, baseline artifact revision, and turn 1
    db.insert(schema.chatSessions)
      .values({
        id: sessionId,
        kind: "standalone",
        title: "Rewind Test",
        createdAt: t0,
        updatedAt: t0,
      })
      .run();

    db.insert(schema.notes)
      .values({
        id: "note_1",
        title: "Original Note",
        content: "Original content v1",
        createdAt: t0,
        updatedAt: t0,
      })
      .run();

    writeSandboxFileBuffer({
      scope: { sessionId, projectId: null },
      relativePath: "app.py",
      buffer: Buffer.from("print('v1')\n", "utf8"),
    });

    db.insert(schema.chatArtifactRevisions)
      .values({
        id: "art_rev_1",
        sessionId,
        artifactKey: "report",
        version: 1,
        source: "ai",
        kind: "markdown",
        codeLang: "markdown",
        title: "Report",
        content: "# Report v1",
        createdAt: t0,
      })
      .run();

    db.insert(schema.chatMessages)
      .values([
        {
          id: "msg_u1",
          sessionId,
          role: "user",
          content: "First question",
          createdAt: t0 + 100,
        },
        {
          id: "msg_a1",
          sessionId,
          role: "assistant",
          content: "First answer",
          createdAt: t0 + 200,
        },
        {
          id: "msg_u2",
          sessionId,
          role: "user",
          content: "Rewrite app.py, report, and note",
          createdAt: t0 + 300,
        },
        {
          id: "msg_a2",
          sessionId,
          role: "assistant",
          content: "Done rewriting everything!",
          createdAt: t0 + 400,
        },
      ])
      .run();

    // Capture pre-mutation Turn Checkpoint for Turn 2
    const cp = captureTurnCheckpoint({
      sessionId,
      userMessageId: "msg_u2",
      assistantMessageId: "msg_a2",
      touchedTarget: "sandbox:app.py",
      noteIds: ["note_1"],
      captureSandbox: true,
    });
    expect(cp.hasSandboxSnapshot).toBe(true);
    expect(listTurnCheckpoints(sessionId).length).toBe(1);

    // Mutate sandbox, artifact, and note during Turn 2
    writeSandboxFileBuffer({
      scope: { sessionId, projectId: null },
      relativePath: "app.py",
      buffer: Buffer.from("print('v2 broken')\n", "utf8"),
    });
    writeSandboxFileBuffer({
      scope: { sessionId, projectId: null },
      relativePath: "extra.py",
      buffer: Buffer.from("x = 1\n", "utf8"),
    });
    db.insert(schema.chatArtifactRevisions)
      .values({
        id: "art_rev_2",
        sessionId,
        artifactKey: "report",
        version: 2,
        source: "ai",
        kind: "markdown",
        codeLang: "markdown",
        title: "Report",
        content: "# Report v2 broken",
        createdAt: Date.now() + 10,
      })
      .run();
    db.update(schema.notes)
      .set({ content: "Mutated content v2", updatedAt: Date.now() + 10 })
      .where(eq(schema.notes.id, "note_1"))
      .run();

    // Rewind Turn 2 across all 4 layers
    const res = rewindSessionToCheckpoint({
      sessionId,
      checkpointId: cp.id,
      restoreScope: {
        conversation: true,
        sandbox: true,
        artifacts: true,
        notes: true,
      },
    });

    expect(res.ok).toBe(true);
    expect(res.restoredPrompt).toBe("Rewrite app.py, report, and note");
    expect(res.removedMessageCount).toBe(2);
    expect(res.restoredSandboxFiles).toBe(1);
    expect(res.revertedArtifactRevisions).toBe(1);
    expect(res.revertedNotes).toBe(1);

    // Verify conversation reverted to Turn 1
    const remainingMsgs = db
      .select()
      .from(schema.chatMessages)
      .where(eq(schema.chatMessages.sessionId, sessionId))
      .all();
    expect(remainingMsgs.map((m) => m.id)).toEqual(["msg_u1", "msg_a1"]);

    // Verify sandbox restored to v1 and extra.py deleted
    const sandboxFiles = listSandboxFiles({ sessionId, projectId: null });
    expect(sandboxFiles.map((f) => f.relativePath)).toEqual(["app.py"]);
    expect(
      readSandboxFileText({ sessionId, projectId: null }, "app.py").content
    ).toBe("print('v1')\n");

    // Verify artifact reverted to v1
    const artRevs = db
      .select()
      .from(schema.chatArtifactRevisions)
      .where(eq(schema.chatArtifactRevisions.sessionId, sessionId))
      .all();
    expect(artRevs.map((r) => r.version)).toEqual([1]);

    // Verify note reverted to Original content v1
    const noteAfter = db
      .select()
      .from(schema.notes)
      .where(eq(schema.notes.id, "note_1"))
      .get();
    expect(noteAfter?.content).toBe("Original content v1");
  });
});
