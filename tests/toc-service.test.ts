import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { eq } from "drizzle-orm";
import { MockLanguageModelV3 } from "ai/test";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { redetectDocumentToc, updateDocumentToc } from "@/features/toc/server";
import { ApiError } from "@/shared/api/route-handler";

describe("TOC feature service (algorithm re-detect, AI outline, manual update)", () => {
  let tmpDir: string;
  let docId: string;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-toc-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();

    const content = `Chương 1: Nền tảng
Nội dung giới thiệu về cấu trúc dữ liệu.

1.1 Cây tìm kiếm
Mô tả cách hoạt động của cây nhị phân cân bằng.

Chương 2: Ứng dụng
Áp dụng vào tìm kiếm toàn văn FTS5.`;

    const ingested = await ingestDocument({
      buffer: Buffer.from(content, "utf8"),
      fileName: "cs_notes.txt",
    });
    docId = ingested.id;
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("re-detects TOC algorithmically while preserving existing totalUnits & syncing chunk headings", async () => {
    const db = getDb();
    // Simulate an old document with outdated/empty TOC
    db.update(schema.documents)
      .set({ tocJson: "[]" })
      .where(eq(schema.documents.id, docId))
      .run();

    const beforeDoc = db
      .select()
      .from(schema.documents)
      .where(eq(schema.documents.id, docId))
      .get()!;

    const result = await redetectDocumentToc({
      documentId: docId,
      mode: "algorithm",
      locale: "vi",
    });

    expect(result.toc.length).toBeGreaterThanOrEqual(3);
    expect(result.toc.map((t) => t.title)).toContain("Chương 1: Nền tảng");
    expect(result.toc.map((t) => t.title)).toContain("1.1 Cây tìm kiếm");

    const afterDoc = db
      .select()
      .from(schema.documents)
      .where(eq(schema.documents.id, docId))
      .get()!;
    expect(afterDoc.totalUnits).toBe(beforeDoc.totalUnits);

    const chunks = db
      .select()
      .from(schema.documentChunks)
      .where(eq(schema.documentChunks.documentId, docId))
      .all();
    expect(chunks.some((c) => c.heading.includes("Chương 1: Nền tảng"))).toBe(true);
  });

  it("updates TOC manually, clamps unitIndex bounds, sets source='manual', and syncs chunks", () => {
    const updated = updateDocumentToc(docId, [
      { id: "m1", title: "Phần Mở Đầu", unitIndex: 1, level: 1 },
      { id: "m2", title: "Mục Đích Cuối", unitIndex: 999, level: 3 },
    ]);

    expect(updated.toc).toHaveLength(2);
    expect(updated.toc[0]).toMatchObject({
      title: "Phần Mở Đầu",
      unitIndex: 1,
      level: 1,
      source: "manual",
    });
    // Clamped to totalUnits and normalized level jump 1 -> 2
    expect(updated.toc[1].unitIndex).toBeLessThanOrEqual(3);
    expect(updated.toc[1].level).toBe(2);
    expect(updated.toc[1].source).toBe("manual");
  });

  it("throws NO_AI_PROVIDER when AI detection is requested without a configured provider", async () => {
    await expect(
      redetectDocumentToc({
        documentId: docId,
        mode: "ai",
        locale: "vi",
      })
    ).rejects.toMatchObject({
      status: 400,
      code: "NO_AI_PROVIDER",
    } satisfies Partial<ApiError>);
  });

  it("runs Layer 2 AI outline detection with structured JSON validation and persists source='ai'", async () => {
    const mockModel = new MockLanguageModelV3({
      doGenerate: async () => ({
        content: [
          {
            type: "text",
            text: JSON.stringify({
              items: [
                { title: "Chương 1: Nền tảng Cấu trúc", unitIndex: 1, level: 1 },
                { title: "1.1 Cây tìm kiếm nhị phân", unitIndex: 2, level: 2 },
                { title: "Chương 2: Ứng dụng FTS5", unitIndex: 3, level: 1 },
              ],
            }),
          },
        ],
        finishReason: { unified: "stop", raw: "stop" },
        usage: {
          inputTokens: { total: 100, noCache: 100, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: 50, text: 50, reasoning: 0 },
        },
        warnings: [],
      }),
    });

    const result = await redetectDocumentToc({
      documentId: docId,
      mode: "ai",
      locale: "vi",
      modelOverride: mockModel,
    });

    expect(result.source).toBe("ai");
    expect(result.toc).toHaveLength(3);
    expect(result.toc[0]).toMatchObject({
      title: "Chương 1: Nền tảng Cấu trúc",
      unitIndex: 1,
      level: 1,
      source: "ai",
    });

    const db = getDb();
    const doc = db
      .select()
      .from(schema.documents)
      .where(eq(schema.documents.id, docId))
      .get()!;
    const storedToc = JSON.parse(doc.tocJson);
    expect(storedToc).toHaveLength(3);
    expect(storedToc[0].source).toBe("ai");
  });
});
