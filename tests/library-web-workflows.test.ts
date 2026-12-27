import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, getUploadsDir, resetDbForTests, schema } from "@/db";
import {
  findDocumentBySourceUrl,
  importLibraryUrl,
  runBulkDocumentAction,
} from "@/features/library/server";
import { replaceDocumentContent, saveParsedDocument } from "@/lib/adapters";
import { extractWebFromStructuredClip, normalizeCanonicalUrl } from "@/lib/adapters/web";

describe("Library Web Workflows (Dedupe, Re-sync, Bulk Actions)", () => {
  let tmpDir: string;
  let prevDataDir: string | undefined;

  beforeEach(() => {
    prevDataDir = process.env.PAGEWISE_DATA_DIR;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-lib-web-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
    else process.env.PAGEWISE_DATA_DIR = prevDataDir;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("normalizes canonical URLs by stripping tracking params, www, hash, and trailing slashes", () => {
    const a = normalizeCanonicalUrl(
      "https://www.facebook.com/groups/tech/posts/999/?fbclid=IwAR123&utm_source=share#top"
    );
    const b = normalizeCanonicalUrl("https://facebook.com/groups/tech/posts/999");
    expect(a).toBe(b);
  });

  it("detects duplicate URLs and supports Re-sync while preserving highlights and notes", async () => {
    const url = "https://forum.example.com/t/ai-study-tips/42";
    const initial = await extractWebFromStructuredClip(
      {
        platform: "discourse",
        kind: "forum",
        title: "AI Study Tips",
        items: [{ role: "op", author: "Alice", text: "Initial post body." }],
      },
      url,
      { archiveImages: false }
    );
    const saved = await saveParsedDocument(
      {
        buffer: Buffer.from("<p>Initial</p>"),
        fileName: "ai-study-tips.html",
        fileType: "html",
        sourceUrl: url,
        folder: "Study",
        tags: ["ai"],
      },
      initial
    );

    // Add a highlight and a note linked to this document
    const db = getDb();
    const now = Date.now();
    db.insert(schema.highlights)
      .values({
        id: "hl_keep_1",
        documentId: saved.id,
        unitIndex: 1,
        unitLabel: "Original Post",
        selectedText: "Initial post body.",
        color: "yellow",
        note: "Important!",
        createdAt: now,
        updatedAt: now,
      })
      .run();
    db.insert(schema.notes)
      .values({
        id: "note_keep_1",
        documentId: saved.id,
        title: "My Study Note",
        content: "Keep me after refresh",
        createdAt: now,
        updatedAt: now,
      })
      .run();

    // Check duplicate detection via canonical URL with tracking query
    const dup = findDocumentBySourceUrl(`${url}/?utm_medium=social#reply`);
    expect(dup?.id).toBe(saved.id);

    const checkRes = await importLibraryUrl(
      {
        url: `${url}?fbclid=abc`,
        renderMode: "auto",
        folder: "",
        tags: [],
        duplicateAction: "check",
      },
      "en"
    );
    expect(checkRes.duplicate).toBe(true);
    expect(checkRes.existing?.id).toBe(saved.id);

    // Re-sync with new comments
    const refreshed = await extractWebFromStructuredClip(
      {
        platform: "discourse",
        kind: "forum",
        title: "AI Study Tips (Updated)",
        items: [
          { role: "op", author: "Alice", text: "Initial post body." },
          { role: "comment", author: "Bob", text: "New helpful comment added later!" },
        ],
      },
      url,
      { archiveImages: false }
    );
    const updated = await replaceDocumentContent(
      saved.id,
      {
        buffer: Buffer.from("<p>Updated</p>"),
        fileName: "ai-study-tips.html",
        fileType: "html",
        sourceUrl: url,
        tags: ["updated"],
      },
      refreshed
    );

    expect(updated.updated).toBe(true);
    expect(updated.totalUnits).toBe(2);
    expect(updated.previousUnits).toBe(1);

    // Verify highlights & notes are 100% preserved!
    const hl = db.select().from(schema.highlights).where(eq(schema.highlights.id, "hl_keep_1")).get();
    const note = db.select().from(schema.notes).where(eq(schema.notes.id, "note_keep_1")).get();
    expect(hl?.selectedText).toBe("Initial post body.");
    expect(note?.content).toBe("Keep me after refresh");
  });

  it("executes bulk move_folder, add_tags, remove_tags, and delete with media cleanup", async () => {
    const d1 = await importLibraryUrl(
      {
        url: "https://example.com/p1",
        pastedText: "# Doc 1\n\nContent one",
        renderMode: "static",
        folder: "",
        tags: ["a"],
        duplicateAction: "create",
      },
      "en"
    );
    const d2 = await importLibraryUrl(
      {
        url: "https://example.com/p2",
        pastedText: "# Doc 2\n\nContent two",
        renderMode: "static",
        folder: "",
        tags: ["b"],
        duplicateAction: "create",
      },
      "en"
    );

    // Simulate media directory on d1 to verify cleanup on bulk delete
    const mediaDir = path.join(getUploadsDir(), `${d1.id}_media`);
    fs.mkdirSync(mediaDir, { recursive: true });
    fs.writeFileSync(path.join(mediaDir, "web_01.png"), Buffer.from("fake"));

    runBulkDocumentAction({ ids: [d1.id, d2.id], action: "move_folder", folder: "Reading List" });
    runBulkDocumentAction({ ids: [d1.id, d2.id], action: "add_tags", tags: ["web", "curated"] });
    runBulkDocumentAction({ ids: [d1.id], action: "remove_tags", tags: ["a"] });

    const db = getDb();
    const row1 = db.select().from(schema.documents).where(eq(schema.documents.id, d1.id)).get();
    expect(row1?.folder).toBe("Reading List");
    expect(JSON.parse(row1!.tagsJson)).toEqual(["web", "curated"]);

    const del = runBulkDocumentAction({ ids: [d1.id, d2.id], action: "delete" });
    expect(del.affected).toBe(2);
    expect(fs.existsSync(mediaDir)).toBe(false);
    expect(db.select().from(schema.documents).all()).toHaveLength(0);
  });
});
