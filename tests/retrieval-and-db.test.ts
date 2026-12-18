import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { searchChunksFts, hybridRetrieve } from "@/lib/ai/retrieval";
import { serializeNoteRow } from "@/lib/learning/note-templates";

describe("SQLite ingestion & FTS5 hybrid retrieval", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-db-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("ingests a Vietnamese + English markdown book and finds chunks via FTS5 BM25", async () => {
    const content = `# Sổ tay Trí tuệ Nhân tạo

## Chương 1: Học sâu
Mạng nơ-ron tích chập (CNN) rất hiệu quả cho xử lý ảnh và nhận diện vật thể.

## Chương 2: Lặp lại ngắt quãng
Thuật toán FSRS giúp tối ưu lịch ôn tập flashcard dựa trên độ ổn định trí nhớ và độ khó của thẻ.`;

    const ingested = await ingestDocument({
      buffer: Buffer.from(content, "utf8"),
      fileName: "ai_handbook.md",
      folder: "AI",
      tags: ["ml", "study"],
    });

    expect(ingested.chunkCount).toBeGreaterThanOrEqual(2);

    const viResults = searchChunksFts(ingested.id, "thuật toán FSRS trí nhớ", 5);
    expect(viResults.length).toBeGreaterThan(0);
    expect(viResults[0].content).toContain("FSRS");

    const hybridResults = await hybridRetrieve(ingested.id, "CNN nhận diện vật thể", 5);
    expect(hybridResults.length).toBeGreaterThan(0);
    expect(hybridResults[0].content).toContain("CNN");
  });

  it("supports standalone lesson notes CRUD and preserves notes in vault when document is deleted", async () => {
    const ingested = await ingestDocument({
      buffer: Buffer.from("# Bài học mẫu\n\nNội dung bài học thử nghiệm.", "utf8"),
      fileName: "lesson.md",
      folder: "Study",
      tags: ["test"],
    });

    const db = getDb();
    const now = Date.now();
    db.insert(schema.notes)
      .values({
        id: "note_test_1",
        documentId: ingested.id,
        title: "Ý chính chương 1",
        content: "Diễn giải lại bằng lời của tôi [[unit:1|Mục 1]]",
        category: "key_idea",
        tagsJson: JSON.stringify(["feynman", "ch1"]),
        unitIndex: 1,
        unitLabel: "Mục 1",
        isPinned: 1,
        sourceType: "manual",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const fetched = db
      .select()
      .from(schema.notes)
      .where(eq(schema.notes.id, "note_test_1"))
      .get();
    expect(fetched).toBeTruthy();
    const serialized = serializeNoteRow(fetched!);
    expect(serialized.isPinned).toBe(true);
    expect(serialized.tags).toEqual(["feynman", "ch1"]);
    expect(serialized.unitIndex).toBe(1);

    db.delete(schema.documents).where(eq(schema.documents.id, ingested.id)).run();

    const afterDocDelete = db
      .select()
      .from(schema.notes)
      .where(eq(schema.notes.id, "note_test_1"))
      .get();
    expect(afterDocDelete).toBeTruthy();
    expect(afterDocDelete?.documentId).toBeNull();
  });
});
