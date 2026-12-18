import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { resolveModelCapabilities } from "@/lib/ai/model-capabilities";
import {
  buildAttachmentModelParts,
  resolveChatAttachmentFile,
  saveChatAttachmentBuffer,
} from "@/features/chat/attachments";
import {
  resolveActiveMessageChain,
  switchActiveBranch,
} from "@/features/chat/branching";

describe("Phase 4: Multimodal Attachments & Conversation Branching", () => {
  let tmpDir: string;
  let docId: string;
  let sessionId: string;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-p4-chat-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();

    const doc = await ingestDocument({
      buffer: Buffer.from("# Doc\n\n## Intro\nHello world.", "utf8"),
      fileName: "doc.md",
    });
    docId = doc.id;
    const db = getDb();
    const now = Date.now();
    sessionId = "chat_p4_branch";
    db.insert(schema.chatSessions)
      .values({
        id: sessionId,
        documentId: docId,
        title: "Branching Test",
        mode: "general",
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

  it("saves valid attachments, blocks path traversal, and converts attachments per model capability", async () => {
    const txtAtt = saveChatAttachmentBuffer({
      buffer: Buffer.from("Metric,Value\nAccuracy,0.95", "utf8"),
      originalName: "results.csv",
      mimeType: "text/csv",
    });
    expect(txtAtt.kind).toBe("document");
    expect(txtAtt.url).toMatch(/^\/api\/ai\/chat\/attachments\/att_/);

    const imgAtt = saveChatAttachmentBuffer({
      buffer: Buffer.from("fake-png-bytes"),
      originalName: "chart.png",
      mimeType: "image/png",
    });
    expect(imgAtt.kind).toBe("image");

    // Path traversal blocked
    expect(resolveChatAttachmentFile("../pagewise.db")).toBeNull();
    expect(resolveChatAttachmentFile("..\\secret.txt")).toBeNull();

    // Unsupported extension rejected
    expect(() =>
      saveChatAttachmentBuffer({
        buffer: Buffer.from("MZ"),
        originalName: "evil.exe",
        mimeType: "application/x-msdownload",
      })
    ).toThrow(/Unsupported attachment type/);

    // Vision-capable model receives image + CSV text
    const geminiCaps = resolveModelCapabilities({
      providerType: "google",
      model: "gemini-2.5-flash",
    });
    const parts = await buildAttachmentModelParts(
      [imgAtt, txtAtt],
      geminiCaps,
      "en"
    );
    expect(parts.some((p) => p.type === "image")).toBe(true);
    expect(
      parts.some((p) => p.type === "text" && p.text.includes("Accuracy,0.95"))
    ).toBe(true);
  });

  it("resolves active conversation branches and switches cleanly between sibling edits", () => {
    const db = getDb();
    const now = Date.now();

    // Branch 0: u1 -> a1
    db.insert(schema.chatMessages)
      .values([
        {
          id: "u1",
          sessionId,
          role: "user",
          content: "Original question",
          citationsJson: "[]",
          parentMessageId: null,
          branchIndex: 0,
          isActiveBranch: 0,
          createdAt: now,
        },
        {
          id: "a1",
          sessionId,
          role: "assistant",
          content: "Original answer",
          citationsJson: "[]",
          parentMessageId: "u1",
          branchIndex: 0,
          isActiveBranch: 1,
          createdAt: now + 10,
        },
        // Branch 1 (edited root): u1_v2 -> a1_v2
        {
          id: "u1_v2",
          sessionId,
          role: "user",
          content: "Edited question",
          citationsJson: "[]",
          parentMessageId: null,
          branchIndex: 1,
          isActiveBranch: 1,
          createdAt: now + 20,
        },
        {
          id: "a1_v2",
          sessionId,
          role: "assistant",
          content: "Edited answer",
          citationsJson: "[]",
          parentMessageId: "u1_v2",
          branchIndex: 0,
          isActiveBranch: 1,
          createdAt: now + 30,
        },
      ])
      .run();

    const allRows = db.select().from(schema.chatMessages).all();
    const activeV2 = resolveActiveMessageChain(allRows);
    expect(activeV2.map((m) => m.id)).toEqual(["u1_v2", "a1_v2"]);
    expect(activeV2[0].siblingIds).toEqual(["u1", "u1_v2"]);

    // Switch back to branch 0 ("u1")
    const activeV1 = switchActiveBranch(sessionId, "u1");
    expect(activeV1.map((m) => m.id)).toEqual(["u1", "a1"]);
    expect(activeV1[0].siblingIds).toEqual(["u1", "u1_v2"]);
  });
});
