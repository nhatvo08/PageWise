import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import JSZip from "jszip";
import { eq } from "drizzle-orm";
import { getDb, getNoteAssetsDir, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import {
  assertSafeSyncDirectory,
  createNote,
  createNoteFolder,
  createNoteSchema,
  deleteNote,
  deleteNoteFolder,
  getNoteById,
  getOrCreateDailyNote,
  importVaultFromZip,
  listNoteFolders,
  listNotesAndHighlights,
  parseObsidianFrontmatter,
  removeInlineTagFromMarkdown,
  syncVaultWithLocalFolder,
  updateNote,
  updateNoteWithDetails,
} from "@/features/notes/server";

const MINIMAL_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64"
);

describe("Phase 1 Notes fixes: Sync, Services, Folders, ZIP Import & Tags", () => {
  let tmpDir: string;
  let syncDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-p1-notes-"));
    syncDir = path.join(tmpDir, "sync-vault");
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("removes inline #tags from prose without touching code blocks, inline code, links, or URLs", () => {
    const src = [
      "Study #ML and #ml/deep today.",
      "Inline `#ml` should stay.",
      "Link [[#ml]] and [ref](https://example.com/#ml) should stay.",
      "```ts",
      "const x = '#ml';",
      "```",
    ].join("\n");

    const res = removeInlineTagFromMarkdown(src, "ml");
    expect(res.changed).toBe(true);
    expect(res.content).toContain("Study and #ml/deep today.");
    expect(res.content).toContain("Inline `#ml` should stay.");
    expect(res.content).toContain("Link [[#ml]] and [ref](https://example.com/#ml) should stay.");
    expect(res.content).toContain("const x = '#ml';");
  });

  it("returns updatedLinkedNotes on rename and resets unitIndex when switching documents", async () => {
    const docA = await ingestDocument({
      buffer: Buffer.from("# Doc A\n\nSection 1 content.", "utf8"),
      fileName: "doc-a.md",
    });
    const docB = await ingestDocument({
      buffer: Buffer.from("# Doc B\n\nSection 1 content.", "utf8"),
      fileName: "doc-b.md",
    });

    const target = createNote(
      createNoteSchema.parse({
        documentId: docA.id,
        unitIndex: 3,
        unitLabel: "Section 3",
        title: "Old Concept",
        content: "Definition of old concept.",
      })
    );
    const referrer = createNote(
      createNoteSchema.parse({
        title: "Overview",
        content: "See [[Old Concept]] and [[Old Concept|alias]].",
      })
    );

    const { note: renamed, updatedLinkedNotes } = updateNoteWithDetails(
      target.id,
      {
        title: "New Concept",
        updateIncomingLinks: true,
      }
    );
    expect(renamed.title).toBe("New Concept");
    expect(updatedLinkedNotes).toHaveLength(1);
    expect(updatedLinkedNotes[0].id).toBe(referrer.id);
    expect(updatedLinkedNotes[0].content).toContain("[[New Concept]]");
    expect(updatedLinkedNotes[0].content).toContain("[[New Concept|alias]]");

    // Switching documentId from docA to docB clears stale unitIndex/unitLabel
    const switched = updateNote(target.id, { documentId: docB.id });
    expect(switched.documentId).toBe(docB.id);
    expect(switched.unitIndex).toBeNull();
    expect(switched.unitLabel).toBe("");
  });

  it("disambiguates colliding sibling folder names on folder delete and avoids Daily folder side effect", async () => {
    const rootSame = createNoteFolder({
      name: "Shared",
      parentId: null,
      icon: "",
      sortOrder: 0,
    });
    const parent = createNoteFolder({
      name: "Parent",
      parentId: null,
      icon: "",
      sortOrder: 1,
    });
    const nestedSame = createNoteFolder({
      name: "Shared",
      parentId: parent.id,
      icon: "",
      sortOrder: 0,
    });

    deleteNoteFolder(parent.id);
    const foldersAfter = listNoteFolders();
    const promoted = foldersAfter.find((f) => f.id === nestedSame.id);
    expect(promoted?.parentId).toBeNull();
    expect(promoted?.name).toBe("Shared (2)");
    expect(foldersAfter.find((f) => f.id === rootSame.id)?.name).toBe("Shared");

    // Daily note moved to root should not recreate an empty Daily folder and keeps documentTitle
    const doc = await ingestDocument({
      buffer: Buffer.from("# Study Doc\n\nContent.", "utf8"),
      fileName: "study.md",
    });
    const createdDaily = getOrCreateDailyNote({
      date: "2026-12-15",
      locale: "en",
    });
    expect(createdDaily.created).toBe(true);
    expect(createdDaily.folder?.name).toBe("Daily");

    // Move daily note to root, attach doc, and delete the Daily folder
    updateNote(createdDaily.note.id, { folderId: null, documentId: doc.id });
    deleteNoteFolder(createdDaily.folder!.id);
    expect(listNoteFolders().some((f) => f.name.toLowerCase() === "daily")).toBe(
      false
    );

    const reopened = getOrCreateDailyNote({
      date: "2026-12-15",
      locale: "en",
    });
    expect(reopened.created).toBe(false);
    expect(reopened.folder).toBeNull();
    expect(reopened.note.documentTitle).toBe(doc.title);
    expect(listNoteFolders().some((f) => f.name.toLowerCase() === "daily")).toBe(
      false
    );
  });

  it("preserves custom YAML, avoids blank-line drift, prevents post-conflict overwrite, and tracks deletions via .pagewise-trash", () => {
    // Rejects relative paths
    expect(() => assertSafeSyncDirectory("relative/vault")).toThrow(/absolute/i);

    fs.mkdirSync(syncDir, { recursive: true });
    const customFile = path.join(syncDir, "Custom Meta.md");
    fs.writeFileSync(
      customFile,
      [
        "---",
        'status: "evergreen"',
        'author: "Alice"',
        "pinned: true",
        "tags:",
        "  - research",
        "---",
        "",
        "Line one of note.",
      ].join("\n"),
      "utf8"
    );

    // Cycle 1: pull from disk
    const r1 = syncVaultWithLocalFolder(syncDir);
    expect(r1.pulledCreated).toBe(1);

    const pulledNote = listNotesAndHighlights({}).notes.find(
      (n) => n.title === "Custom Meta"
    )!;
    expect(pulledNote.content).toBe("Line one of note.");
    expect(pulledNote.properties.status).toBe("evergreen");
    expect(pulledNote.properties.author).toBe("Alice");
    expect(pulledNote.properties.pw_id).toBeUndefined();
    expect(pulledNote.isPinned).toBe(true);

    // Cycle 2 & 3: unchanged, custom YAML intact, no blank-line accumulation
    const r2 = syncVaultWithLocalFolder(syncDir);
    expect(r2.unchanged).toBe(1);
    expect(r2.pushedUpdated).toBe(0);
    expect(fs.readFileSync(customFile, "utf8")).toContain('status: "evergreen"');

    // Update in DB -> pushes full custom YAML back to disk without adding blank lines
    updateNote(pulledNote.id, { content: "Line one updated in DB." });
    const r3 = syncVaultWithLocalFolder(syncDir);
    expect(r3.pushedUpdated).toBe(1);
    const pushedRaw = fs.readFileSync(customFile, "utf8");
    expect(pushedRaw).toContain('status: "evergreen"');
    expect(pushedRaw).toContain("pinned: true");
    expect(parseObsidianFrontmatter(pushedRaw).body).toBe("Line one updated in DB.");
    expect(parseObsidianFrontmatter(pushedRaw).pwId).toBe(pulledNote.id);
    expect(parseObsidianFrontmatter(pushedRaw).properties.pw_id).toBeUndefined();

    // True 3-way conflict -> 4th sync does NOT overwrite disk!
    fs.writeFileSync(
      customFile,
      `---\npw_id: "${pulledNote.id}"\nstatus: "evergreen"\n---\n\nDisk conflict edit.`,
      "utf8"
    );
    const db = getDb();
    db.update(schema.notes)
      .set({ content: "DB conflict edit.", updatedAt: Date.now() + 2000 })
      .where(eq(schema.notes.id, pulledNote.id))
      .run();

    const rConflict = syncVaultWithLocalFolder(syncDir);
    expect(rConflict.conflicts).toHaveLength(1);
    expect(fs.readFileSync(customFile, "utf8")).toContain("Disk conflict edit.");

    // Next sync immediately after conflict must stay unchanged (no silent disk overwrite!)
    const rAfterConflict = syncVaultWithLocalFolder(syncDir);
    expect(rAfterConflict.unchanged).toBe(1);
    expect(rAfterConflict.pushedUpdated).toBe(0);
    expect(fs.readFileSync(customFile, "utf8")).toContain("Disk conflict edit.");

    // Deleting note in DB moves untouched disk file into .pagewise-trash/ instead of resurrecting it
    deleteNote(pulledNote.id);
    const rTrash = syncVaultWithLocalFolder(syncDir);
    expect(rTrash.trashedOnDisk).toBe(1);
    expect(rTrash.trashedFiles).toHaveLength(1);
    expect(fs.existsSync(customFile)).toBe(false);
    expect(
      fs.existsSync(path.join(syncDir, rTrash.trashedFiles[0].trashRelPath))
    ).toBe(true);
    expect(listNotesAndHighlights({}).notes).toHaveLength(0);

    // Deleting a synced file on disk deletes it from DB instead of resurrecting it
    const dbNote = createNote(
      createNoteSchema.parse({
        title: "Delete On Disk",
        content: "Will be deleted externally.",
      })
    );
    const rPush = syncVaultWithLocalFolder(syncDir);
    expect(rPush.pushedCreated).toBe(1);
    const diskPath = path.join(syncDir, "Delete On Disk.md");
    expect(fs.existsSync(diskPath)).toBe(true);

    fs.unlinkSync(diskPath);
    const rDelDb = syncVaultWithLocalFolder(syncDir);
    expect(rDelDb.deletedInDb).toBe(1);
    expect(listNotesAndHighlights({}).notes.some((n) => n.id === dbNote.id)).toBe(
      false
    );
  });

  it("handles duplicate pw_id files on disk safely without overwriting the first note", () => {
    const orig = createNote(
      createNoteSchema.parse({
        title: "Original Note",
        content: "Original body.",
      })
    );
    syncVaultWithLocalFolder(syncDir);

    // Duplicate the synced markdown file on disk with the same pw_id
    const origFile = path.join(syncDir, "Original Note.md");
    const dupFile = path.join(syncDir, "Original Note Copy.md");
    fs.writeFileSync(
      dupFile,
      fs.readFileSync(origFile, "utf8").replace("Original body.", "Copied body."),
      "utf8"
    );

    const res = syncVaultWithLocalFolder(syncDir);
    expect(res.pulledCreated).toBe(1);
    expect(getNoteById(orig.id).content).toBe("Original body.");
    const copyNote = listNotesAndHighlights({}).notes.find(
      (n) => n.title === "Original Note Copy"
    );
    expect(copyNote).toBeDefined();
    expect(copyNote?.id).not.toBe(orig.id);
    expect(copyNote?.content).toBe("Copied body.");
  });

  it("does not orphan image assets on ZIP skip and remaps images with markdown titles", async () => {
    createNote(
      createNoteSchema.parse({
        title: "Existing Note",
        content: "Already in vault.",
      })
    );

    const skipZip = new JSZip();
    skipZip.file("attachments/unused.png", MINIMAL_PNG);
    skipZip.file(
      "Existing Note.md",
      '![chart](attachments/unused.png "Caption")'
    );
    const skipBuf = await skipZip.generateAsync({ type: "nodebuffer" });

    const skipRes = await importVaultFromZip(skipBuf, { conflictMode: "skip" });
    expect(skipRes.notesSkipped).toBe(1);
    const assetsDir = getNoteAssetsDir();
    const assetFilesAfterSkip = fs.existsSync(assetsDir)
      ? fs.readdirSync(assetsDir)
      : [];
    expect(assetFilesAfterSkip).toHaveLength(0);

    // Importing a new note with a titled image remaps path AND keeps caption
    const titledZip = new JSZip();
    titledZip.file("attachments/chart.png", MINIMAL_PNG);
    titledZip.file(
      "Titled Image Note.md",
      'Look at ![chart](attachments/chart.png "My Caption")'
    );
    const titledBuf = await titledZip.generateAsync({ type: "nodebuffer" });

    const importRes = await importVaultFromZip(titledBuf, {
      conflictMode: "skip",
    });
    expect(importRes.notesImported).toBe(1);
    const imported = listNotesAndHighlights({}).notes.find(
      (n) => n.title === "Titled Image Note"
    )!;
    expect(imported.content).toMatch(
      /!\[chart\]\(\/api\/notes\/assets\/img_[^)]+\.png "My Caption"\)/
    );
  });
});
