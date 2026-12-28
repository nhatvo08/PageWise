import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/db";
import { forkSessionToStandalone } from "@/features/standalone-chat/server";

let tmpDir = "";

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-fork-handoff-"));
  process.env.PAGEWISE_DATA_DIR = tmpDir;
  resetDbForTests();
});

afterEach(() => {
  resetDbForTests();
  delete process.env.PAGEWISE_DATA_DIR;
  if (tmpDir && fs.existsSync(tmpDir)) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

describe("Cross-Surface Fork & Continue to Standalone Chat", () => {
  it("forks active branch of a document chat session while preserving the original", () => {
    const db = getDb();
    const now = Date.now();

    db.insert(schema.documents)
      .values({
        id: "doc_1",
        title: "Deep Learning Book",
        author: "Goodfellow",
        fileType: "pdf",
        fileName: "dl.pdf",
        filePath: "dl.pdf",
        totalUnits: 10,
        createdAt: now,
        lastOpenedAt: now,
      })
      .run();

    db.insert(schema.chatSessions)
      .values({
        id: "sess_doc_1",
        documentId: "doc_1",
        kind: "document",
        title: "Backprop Questions",
        mode: "socratic",
        rollingSummary: "Discussed chain rule",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    db.insert(schema.chatMessages)
      .values([
        {
          id: "m1",
          sessionId: "sess_doc_1",
          role: "user",
          content: "Explain backprop",
          parentMessageId: null,
          isActiveBranch: 1,
          createdAt: now + 1,
        },
        {
          id: "m2_inactive",
          sessionId: "sess_doc_1",
          role: "assistant",
          content: "Old draft answer",
          parentMessageId: "m1",
          isActiveBranch: 0,
          createdAt: now + 2,
        },
        {
          id: "m2_active",
          sessionId: "sess_doc_1",
          role: "assistant",
          content: "Active clear answer",
          parentMessageId: "m1",
          isActiveBranch: 1,
          createdAt: now + 3,
        },
      ])
      .run();

    const forked = forkSessionToStandalone({
      sourceKind: "document",
      sourceSessionId: "sess_doc_1",
      locale: "en",
    });

    expect(forked.copiedMessages).toBe(2);

    const newSession = db
      .select()
      .from(schema.chatSessions)
      .where(eq(schema.chatSessions.id, forked.sessionId))
      .get();
    expect(newSession?.kind).toBe("standalone");
    expect(newSession?.rollingSummary).toBe("Discussed chain rule");
    const settings = JSON.parse(newSession?.settingsJson || "{}") as {
      workspaceRefs?: Array<{ kind: string; id: string }>;
      forkedFrom?: { kind: string; sessionId: string };
    };
    expect(settings.workspaceRefs?.[0]).toMatchObject({ kind: "document", id: "doc_1" });
    expect(settings.forkedFrom).toMatchObject({ kind: "document", sessionId: "sess_doc_1" });

    const clonedMsgs = db
      .select()
      .from(schema.chatMessages)
      .where(eq(schema.chatMessages.sessionId, forked.sessionId))
      .all();
    expect(clonedMsgs.map((m) => m.content)).toEqual([
      "Explain backprop",
      "Active clear answer",
    ]);

    // Original session remains untouched
    const orig = db
      .select()
      .from(schema.chatSessions)
      .where(eq(schema.chatSessions.id, "sess_doc_1"))
      .get();
    expect(orig?.kind).toBe("document");
  });

  it("forks a course chat session into standalone with @course context attached", () => {
    const db = getDb();
    const now = Date.now();

    db.insert(schema.courses)
      .values({
        id: "course_1",
        title: "CS229 Machine Learning",
        description: "Stanford ML",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    db.insert(schema.courseChatSessions)
      .values({
        id: "csess_1",
        courseId: "course_1",
        title: "SVM Kernels",
        mode: "standard",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    db.insert(schema.courseChatMessages)
      .values([
        {
          id: "cm1",
          sessionId: "csess_1",
          role: "user",
          content: "Compare RBF and polynomial kernels",
          parentMessageId: null,
          isActiveBranch: 1,
          createdAt: now + 1,
        },
        {
          id: "cm2",
          sessionId: "csess_1",
          role: "assistant",
          content: "RBF maps to infinite dimensions...",
          parentMessageId: "cm1",
          isActiveBranch: 1,
          createdAt: now + 2,
        },
      ])
      .run();

    const forked = forkSessionToStandalone({
      sourceKind: "course",
      sourceSessionId: "csess_1",
      locale: "vi",
    });

    expect(forked.copiedMessages).toBe(2);
    const newSession = db
      .select()
      .from(schema.chatSessions)
      .where(eq(schema.chatSessions.id, forked.sessionId))
      .get();
    expect(newSession?.kind).toBe("standalone");
    const settings = JSON.parse(newSession?.settingsJson || "{}") as {
      workspaceRefs?: Array<{ kind: string; id: string }>;
    };
    expect(settings.workspaceRefs?.[0]).toMatchObject({ kind: "course", id: "course_1" });
  });
});
