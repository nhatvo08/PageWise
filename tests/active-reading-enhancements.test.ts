import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  createBookmark,
  deleteBookmark,
  listBookmarksByDocument,
  updateBookmark,
} from "@/features/bookmarks/server";
import {
  findExactMatchesInText,
  mergeOverlappingUnitChunks,
  searchDocumentExact,
} from "@/lib/ai/retrieval";
import {
  createHistoryState,
  pushHistoryJump,
  stepHistoryBack,
  stepHistoryForward,
} from "@/components/viewer/useNavigationHistory";
import { pickBestOffsetWithContext } from "@/components/viewer/dom-highlights";
import { findFuzzyTextOffsets } from "@/components/viewer/highlight-locator";

describe("Active Reading Enhancements — Bookmarks, Exact Search, History & Disambiguation", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-active-reading-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function seedDocument(id = "doc_reader_test") {
    const db = getDb();
    const now = Date.now();
    db.insert(schema.documents)
      .values({
        id,
        title: "Deep Learning Systems",
        author: "PageWise Test",
        fileType: "pdf",
        fileName: "dl.pdf",
        filePath: "dl.pdf",
        fileSize: 1024,
        totalUnits: 12,
        currentUnit: 1,
        readingProgress: 0,
        tocJson: "[]",
        renderedJson: "[]",
        tagsJson: "[]",
        folder: "",
        createdAt: now,
        lastOpenedAt: now,
      })
      .run();
    return id;
  }

  describe("Bookmarks service & SQLite cascade", () => {
    it("creates, updates, lists in unit order, deduplicates per unit, and cascades on doc delete", () => {
      const docId = seedDocument();

      const bm5 = createBookmark({
        documentId: docId,
        unitIndex: 5,
        unitLabel: "Trang 5",
        title: "Trang 5 · Backpropagation",
        note: "Xem lại công thức chuỗi đạo hàm",
      });
      const bm2 = createBookmark({
        documentId: docId,
        unitIndex: 2,
        unitLabel: "Trang 2",
        title: "Trang 2 · Giới thiệu",
        note: "",
      });

      expect(bm5.id).toMatch(/^bm_/);
      expect(bm2.unitIndex).toBe(2);

      // Re-creating on the same unitIndex updates instead of duplicating
      const updatedSameUnit = createBookmark({
        documentId: docId,
        unitIndex: 2,
        unitLabel: "Trang 2",
        title: "Trang 2 · Tổng quan quan trọng",
        note: "Cần đọc kỹ",
      });
      expect(updatedSameUnit.id).toBe(bm2.id);

      const list = listBookmarksByDocument(docId);
      expect(list.map((b) => b.unitIndex)).toEqual([2, 5]);
      expect(list[0].title).toBe("Trang 2 · Tổng quan quan trọng");
      expect(list[0].note).toBe("Cần đọc kỹ");

      // Explicit update
      const patched = updateBookmark(bm5.id, {
        title: "Backprop Notes",
        note: "Updated note",
      });
      expect(patched.title).toBe("Backprop Notes");
      expect(patched.note).toBe("Updated note");

      // Delete one bookmark
      expect(deleteBookmark(bm2.id)).toBe(true);
      expect(listBookmarksByDocument(docId)).toHaveLength(1);

      // Deleting document cascades remaining bookmarks
      const db = getDb();
      db.delete(schema.documents).where(eq(schema.documents.id, docId)).run();
      expect(listBookmarksByDocument(docId)).toHaveLength(0);
    });

    it("throws 404 when creating bookmark for non-existent document", () => {
      expect(() =>
        createBookmark({
          documentId: "doc_missing",
          unitIndex: 1,
          unitLabel: "Trang 1",
          title: "Test",
          note: "",
        })
      ).toThrow(/Document not found/);
    });
  });

  describe("Exact document search", () => {
    it("merges overlapping chunks without double-counting boundary matches", () => {
      const merged = mergeOverlappingUnitChunks([
        "Gradient descent updates parameters iteratively toward the local minimum of the loss function.",
        "toward the local minimum of the loss function. Learning rate controls step size.",
      ]);
      const { count } = findExactMatchesInText(merged, "local minimum");
      expect(count).toBe(1);
    });

    it("finds exact case-insensitive whitespace-normalized matches across units", () => {
      const docId = seedDocument("doc_exact_search");
      const db = getDb();

      db.insert(schema.documentChunks)
        .values([
          {
            documentId: docId,
            chunkIndex: 0,
            unitIndex: 1,
            unitLabel: "Trang 1",
            heading: "Intro",
            content: "Attention   mechanism allows models to focus on relevant tokens.",
          },
          {
            documentId: docId,
            chunkIndex: 1,
            unitIndex: 3,
            unitLabel: "Trang 3",
            heading: "Transformers",
            content:
              "Self-attention mechanism computes query-key dot products. Multi-head attention mechanism runs in parallel.",
          },
          {
            documentId: docId,
            chunkIndex: 2,
            unitIndex: 3,
            unitLabel: "Trang 3",
            heading: "Transformers",
            content:
              "Multi-head attention mechanism runs in parallel. Residual connections stabilize training.",
          },
        ])
        .run();

      const res = searchDocumentExact(docId, "attention mechanism");
      expect(res.mode).toBe("exact");
      expect(res.totalMatches).toBe(3);
      expect(res.hits).toHaveLength(2);
      expect(res.hits[0]).toMatchObject({ unitIndex: 1, matchCount: 1 });
      expect(res.hits[1]).toMatchObject({ unitIndex: 3, matchCount: 2 });
    });
  });

  describe("Navigation jump history stack", () => {
    it("records departure & destination, navigates back/forward, and trims forward branch on new jump", () => {
      let state = createHistoryState();
      state = pushHistoryJump(state, 1, { unitIndex: 8 });
      state = pushHistoryJump(state, 8, { unitIndex: 15, snippet: "theorem" });

      expect(state.entries.map((e) => e.unitIndex)).toEqual([1, 8, 15]);
      expect(state.cursor).toBe(2);

      const back1 = stepHistoryBack(state);
      expect(back1.target?.unitIndex).toBe(8);
      state = back1.next;

      const back2 = stepHistoryBack(state);
      expect(back2.target?.unitIndex).toBe(1);
      state = back2.next;

      // At beginning: further back returns null
      expect(stepHistoryBack(state).target).toBeNull();

      // Step forward to 8
      const fwd1 = stepHistoryForward(state);
      expect(fwd1.target?.unitIndex).toBe(8);
      state = fwd1.next;

      // New jump from 8 -> 20 drops old forward entry (15)
      state = pushHistoryJump(state, 8, { unitIndex: 20 });
      expect(state.entries.map((e) => e.unitIndex)).toEqual([1, 8, 20]);
      expect(stepHistoryForward(state).target).toBeNull();
    });
  });

  describe("Highlight prefix/suffix disambiguation", () => {
    it("selects the exact occurrence matching prefix/suffix context when text repeats", () => {
      const fullText =
        "In chapter 1, attention improves translation. Later in chapter 5, attention replaces recurrence completely.";
      const offsets = findFuzzyTextOffsets(fullText, "attention", 10);
      expect(offsets).toHaveLength(2);

      const chosen = pickBestOffsetWithContext(
        fullText,
        offsets,
        "Later in chapter 5,",
        "replaces recurrence"
      );
      expect(chosen).toEqual(offsets[1]);
    });
  });
});
