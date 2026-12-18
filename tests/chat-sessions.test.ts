import "./helpers/legacy-route-context";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { resetDbForTests } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { GET, POST, PATCH } from "@/app/api/ai/sessions/route";

describe("AI Chat Sessions API (create & rename)", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-chat-sess-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("renames an existing chat session, trims whitespace, and validates errors", async () => {
    const ingested = await ingestDocument({
      buffer: Buffer.from("# Chương 1\n\nNội dung thử nghiệm.", "utf8"),
      fileName: "sample.md",
    });

    const createRes = await POST(
      new Request("http://localhost/api/ai/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: ingested.id,
          title: "Hỏi đáp chính",
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    const sessionId = created.session.id as string;
    expect(created.session.title).toBe("Hỏi đáp chính");

    // Rename with surrounding whitespace
    const renameRes = await PATCH(
      new Request("http://localhost/api/ai/sessions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          title: "  Ôn tập Chương 1 - Khái niệm cốt lõi  ",
        }),
      })
    );
    expect(renameRes.status).toBe(200);
    const renamed = await renameRes.json();
    expect(renamed.session.id).toBe(sessionId);
    expect(renamed.session.title).toBe("Ôn tập Chương 1 - Khái niệm cốt lõi");

    // Verify persistence via GET
    const listRes = await GET(
      new Request(`http://localhost/api/ai/sessions?documentId=${ingested.id}`)
    );
    expect(listRes.status).toBe(200);
    const listData = await listRes.json();
    expect(listData.sessions[0].title).toBe("Ôn tập Chương 1 - Khái niệm cốt lõi");

    // Reject blank title
    const blankRes = await PATCH(
      new Request("http://localhost/api/ai/sessions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          title: "    ",
        }),
      })
    );
    expect(blankRes.status).toBe(400);

    // Return 404 for unknown session
    const missingRes = await PATCH(
      new Request("http://localhost/api/ai/sessions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "chat_nonexistent",
          title: "Tên mới",
        }),
      })
    );
    expect(missingRes.status).toBe(404);
  });
});
