import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/db";
import { detectScannedPages } from "@/lib/adapters/pdf";
import { searchChunksFts } from "@/lib/ai/retrieval";
import { persistOcrPageText } from "@/features/vision/server";
import { safeJsonParse } from "@/lib/utils";

describe("PDF scan detection and Vision OCR persistence pipeline", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-ocr-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("detects pages with missing or sparse text layers as scanned pages", () => {
    const pages = [
      "This page has plenty of digital text layer content describing linear algebra matrices and eigenvalues.",
      "   \n  12  ",
      "",
      "Another normal page with full searchable content about convex optimization algorithms.",
    ];
    const scanned = detectScannedPages(pages, 4);
    expect(scanned).toEqual([2, 3]);
  });

  it("persists OCR text into chunks, syncs FTS5 immediately, and transitions ocrStatus to done", () => {
    const db = getDb();
    const now = Date.now();
    const docId = "doc_ocr_test_1";

    db.insert(schema.documents)
      .values({
        id: docId,
        title: "Scanned Lecture Notes",
        author: "",
        fileType: "pdf",
        fileName: "scanned.pdf",
        filePath: "doc_ocr_test_1.pdf",
        fileSize: 1024,
        totalUnits: 3,
        currentUnit: 1,
        readingProgress: 0,
        tocJson: "[]",
        tagsJson: "[]",
        folder: "",
        ocrStatus: "needed",
        scannedPagesJson: JSON.stringify([2, 3]),
        createdAt: now,
        lastOpenedAt: now,
      })
      .run();

    // OCR page 2 first
    const res2 = persistOcrPageText({
      documentId: docId,
      unitIndex: 2,
      unitLabel: "Trang 2",
      extractedText:
        "Định lý Bayes mô tả xác suất có điều kiện của một sự kiện dựa trên tri thức tiên nghiệm.",
    });

    expect(res2.chunksCreated).toBe(1);
    expect(res2.remainingScannedPages).toEqual([3]);
    expect(res2.ocrStatus).toBe("needed");

    // Verify FTS5 index immediately finds the newly OCR'd Vietnamese text
    const hits = searchChunksFts(docId, "Định lý Bayes xác suất", 5);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].unitIndex).toBe(2);
    expect(hits[0].content).toContain("Định lý Bayes");

    // OCR final scanned page 3 -> ocrStatus transitions to "done"
    const res3 = persistOcrPageText({
      documentId: docId,
      unitIndex: 3,
      unitLabel: "Trang 3",
      extractedText:
        "Phương trình Maxwell thống nhất điện trường và từ trường trong vật lý cổ điển.",
    });

    expect(res3.remainingScannedPages).toEqual([]);
    expect(res3.ocrStatus).toBe("done");

    const updatedDoc = db
      .select()
      .from(schema.documents)
      .where(eq(schema.documents.id, docId))
      .get();
    expect(updatedDoc?.ocrStatus).toBe("done");
    expect(safeJsonParse<number[]>(updatedDoc?.scannedPagesJson, [])).toEqual([]);
  });
});
