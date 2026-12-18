import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { getDb, resetDbForTests, schema } from "@/db";
import {
  buildVaultGraph,
  createNote,
  createNoteFolder,
  createNoteSchema,
  exportVaultToZip,
  getNoteBacklinksAndOutgoing,
  getNoteById,
  importVaultFromZip,
  listNotesAndHighlights,
  syncVaultWithLocalFolder,
  updateNote,
} from "@/features/notes/server";

describe("Phase 1 vault safety: sync, import/export, links", () => {
  let tmpDir: string;
  let syncDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-phase1-"));
    syncDir = path.join(tmpDir, "obsidian-vault");
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("keeps note identity stable when a copied file keeps the original pw_id", () => {
    const original = createNote(
      createNoteSchema.parse({
        title: "Original Note",
        content: "Original body.",
      })
    );
    syncVaultWithLocalFolder(syncDir);

    const originalFile = path.join(syncDir, "Original Note.md");
    const copyDir = path.join(syncDir, "Archive");
    fs.mkdirSync(copyDir, { recursive: true });
    const copyFile = path.join(copyDir, "Original Note.md");
    fs.writeFileSync(
      copyFile,
      fs.readFileSync(originalFile, "utf8").replace("Original body.", "Copied body."),
      "utf8"
    );

    const first = syncVaultWithLocalFolder(syncDir);
    expect(first.pulledCreated).toBe(1);
    const notesAfterFirst = listNotesAndHighlights({}).notes;
    expect(notesAfterFirst).toHaveLength(2);
    const copyNote = notesAfterFirst.find((n) => n.id !== original.id);
    expect(copyNote?.content).toBe("Copied body.");
    expect(getNoteById(original.id).content).toBe("Original body.");

    // Second sync (the copy now sorts before the original path) must not swap IDs.
    const second = syncVaultWithLocalFolder(syncDir);
    expect(second.deletedInDb).toBe(0);
    expect(getNoteById(original.id).content).toBe("Original body.");
    const notesAfterSecond = listNotesAndHighlights({}).notes;
    expect(notesAfterSecond).toHaveLength(2);
    const copyAfterSecond = notesAfterSecond.find((n) => n.id !== original.id);
    expect(copyAfterSecond?.id).toBe(copyNote?.id);
    expect(copyAfterSecond?.content).toBe("Copied body.");
  });

  it("does not delete or push notes when the disk scan hits the file cap", () => {
    const a = createNote(createNoteSchema.parse({ title: "Alpha", content: "A" }));
    const b = createNote(createNoteSchema.parse({ title: "Beta", content: "B" }));
    const c = createNote(createNoteSchema.parse({ title: "Gamma", content: "C" }));
    syncVaultWithLocalFolder(syncDir);

    const d = createNote(createNoteSchema.parse({ title: "Delta", content: "D" }));
    const truncated = syncVaultWithLocalFolder(syncDir, { maxFiles: 2 });
    expect(truncated.truncated).toBe(true);
    expect(truncated.deletedInDb).toBe(0);
    expect(truncated.pushedCreated).toBe(0);
    // No note may be deleted just because the scan stopped early.
    expect(listNotesAndHighlights({}).notes).toHaveLength(4);
    expect(getNoteById(a.id).content).toBe("A");
    expect(getNoteById(b.id).content).toBe("B");
    expect(getNoteById(c.id).content).toBe("C");
    expect(getNoteById(d.id).content).toBe("D");
    expect(fs.existsSync(path.join(syncDir, "Delta.md"))).toBe(false);

    const full = syncVaultWithLocalFolder(syncDir);
    expect(full.truncated).toBe(false);
    expect(full.pushedCreated).toBe(1);
    expect(full.deletedInDb).toBe(0);
    expect(fs.existsSync(path.join(syncDir, "Delta.md"))).toBe(true);
    expect(listNotesAndHighlights({}).notes).toHaveLength(4);
  });

  it("treats a file whose pw_id old path disappeared as a move, not a copy", () => {
    const a = createNote(
      createNoteSchema.parse({ title: "Moved A", content: "Body A." })
    );
    const b = createNote(
      createNoteSchema.parse({ title: "Moved B", content: "Body B." })
    );
    syncVaultWithLocalFolder(syncDir);
    fs.unlinkSync(path.join(syncDir, "Moved A.md"));
    fs.renameSync(
      path.join(syncDir, "Moved B.md"),
      path.join(syncDir, "Moved A.md")
    );

    const result = syncVaultWithLocalFolder(syncDir);
    expect(result.deletedInDb).toBe(1);
    const notes = listNotesAndHighlights({}).notes;
    expect(notes).toHaveLength(1);
    expect(notes[0].id).toBe(b.id);
    expect(notes[0].content).toBe("Body B.");
    expect(getNoteById(b.id).content).toBe("Body B.");
    expect(listNotesAndHighlights({}).notes.some((n) => n.id === a.id)).toBe(
      false
    );
  });

  it("preserves the disk edit and DB edit across follow-up syncs after a conflict", () => {
    const note = createNote(
      createNoteSchema.parse({
        title: "Conflict Note",
        content: "Initial body.",
      })
    );
    syncVaultWithLocalFolder(syncDir);
    const file = path.join(syncDir, "Conflict Note.md");

    fs.writeFileSync(
      file,
      fs.readFileSync(file, "utf8").replace("Initial body.", "Disk edit."),
      "utf8"
    );
    updateNote(note.id, { content: "DB edit." });

    const firstConflict = syncVaultWithLocalFolder(syncDir);
    expect(firstConflict.conflicts).toHaveLength(1);
    expect(fs.readFileSync(file, "utf8")).toContain("Disk edit.");
    const firstConflictPath = path.join(
      syncDir,
      firstConflict.conflicts[0].conflictFile
    );
    expect(fs.readFileSync(firstConflictPath, "utf8")).toContain("DB edit.");
    const manifestAfterConflict = JSON.parse(
      fs.readFileSync(path.join(syncDir, ".pagewise-sync.json"), "utf8")
    );
    expect(manifestAfterConflict.version).toBe(3);
    expect(manifestAfterConflict.entries[note.id].conflict).toBe(true);

    // Edit the DB again while the conflict is still unresolved: the disk version
    // must be saved into a conflict copy before DB content is pushed.
    updateNote(note.id, { content: "DB second edit." });
    const resolved = syncVaultWithLocalFolder(syncDir);
    expect(resolved.conflicts.length).toBeGreaterThanOrEqual(1);
    expect(fs.readFileSync(file, "utf8")).toContain("DB second edit.");
    const backup = resolved.conflicts.find((c) =>
      fs.readFileSync(path.join(syncDir, c.conflictFile), "utf8").includes("Disk edit.")
    );
    expect(backup).toBeDefined();
    expect(fs.existsSync(path.join(syncDir, backup!.conflictFile))).toBe(true);

    const manifestAfterResolve = JSON.parse(
      fs.readFileSync(path.join(syncDir, ".pagewise-sync.json"), "utf8")
    );
    expect(manifestAfterResolve.entries[note.id].conflict).toBeFalsy();

    // Conflict copies (including ones with a numeric suffix) must never be
    // imported as new notes on a later sync.
    const later = syncVaultWithLocalFolder(syncDir);
    expect(later.conflicts).toHaveLength(0);
    expect(later.pushedUpdated).toBe(0);
    expect(listNotesAndHighlights({}).notes).toHaveLength(1);
    expect(fs.readFileSync(file, "utf8")).toContain("DB second edit.");
  });

  it("round-trips duplicate-titled notes through ZIP export/import without dropping one", async () => {
    const first = createNote(
      createNoteSchema.parse({ title: "Duplicate Title", content: "First body." })
    );
    const second = createNote(
      createNoteSchema.parse({ title: "Duplicate Title", content: "Second body." })
    );
    const zip = await exportVaultToZip();

    const otherDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-phase1-import-"));
    try {
      process.env.PAGEWISE_DATA_DIR = otherDir;
      resetDbForTests();
      const summary = await importVaultFromZip(zip);
      expect(summary.notesImported).toBe(2);
      expect(summary.notesSkipped).toBe(0);
      const imported = listNotesAndHighlights({}).notes;
      expect(imported).toHaveLength(2);
      expect(imported.map((n) => n.id).sort()).toEqual([first.id, second.id].sort());
      expect(imported.map((n) => n.content).sort()).toEqual(
        ["First body.", "Second body."].sort()
      );
    } finally {
      resetDbForTests();
      fs.rmSync(otherDir, { recursive: true, force: true });
      process.env.PAGEWISE_DATA_DIR = tmpDir;
      resetDbForTests();
    }
  });

  it("never re-imports conflict copies that have a numeric suffix", () => {
    const note = createNote(
      createNoteSchema.parse({
        title: "Suffix Conflict",
        content: "Base body.",
      })
    );
    syncVaultWithLocalFolder(syncDir);
    const file = path.join(syncDir, "Suffix Conflict.md");

    const fixedNow = 1797330000000;
    const nowSpy = vi.spyOn(Date, "now").mockReturnValue(fixedNow);
    try {
      fs.writeFileSync(
        file,
        fs.readFileSync(file, "utf8").replace("Base body.", "Disk edit 1."),
        "utf8"
      );
      updateNote(note.id, { content: "DB edit 1." });
      const first = syncVaultWithLocalFolder(syncDir);
      expect(first.conflicts).toHaveLength(1);

      updateNote(note.id, { content: "DB edit 2." });
      const second = syncVaultWithLocalFolder(syncDir);
      expect(second.conflicts).toHaveLength(1);
      expect(second.conflicts[0].conflictFile).toMatch(/ 2\)\.md$/);
      expect(second.conflicts[0].conflictFile).not.toBe(
        first.conflicts[0].conflictFile
      );

      const later = syncVaultWithLocalFolder(syncDir);
      expect(later.conflicts).toHaveLength(0);
      expect(listNotesAndHighlights({}).notes).toHaveLength(1);
    } finally {
      nowSpy.mockRestore();
    }
  });

  it("pushes PageWise renames/folder moves to disk and preserves them on later disk edits", () => {
    const physics = createNoteFolder({
      name: "Physics",
      parentId: null,
      icon: "",
      sortOrder: 0,
    });
    const math = createNoteFolder({
      name: "Math",
      parentId: null,
      icon: "",
      sortOrder: 1,
    });
    const note = createNote(
      createNoteSchema.parse({
        title: "Mechanics",
        content: "Body of mechanics.",
        folderId: physics.id,
      })
    );
    syncVaultWithLocalFolder(syncDir);
    const oldFile = path.join(syncDir, "Physics", "Mechanics.md");
    expect(fs.existsSync(oldFile)).toBe(true);

    updateNote(note.id, { title: "Dynamics", folderId: math.id });
    const moved = syncVaultWithLocalFolder(syncDir);
    expect(moved.pushedUpdated).toBe(1);
    expect(fs.existsSync(oldFile)).toBe(false);
    const newFile = path.join(syncDir, "Math", "Dynamics.md");
    expect(fs.existsSync(newFile)).toBe(true);
    expect(fs.readFileSync(newFile, "utf8")).toContain("Body of mechanics.");

    // Editing the file on disk must not revert the PageWise title/folder.
    fs.appendFileSync(newFile, "\nDisk addition.", "utf8");
    const pulled = syncVaultWithLocalFolder(syncDir);
    expect(pulled.pulledUpdated).toBe(1);
    const current = getNoteById(note.id);
    expect(current.title).toBe("Dynamics");
    expect(current.folderId).toBe(math.id);
    expect(current.content).toContain("Disk addition.");
  });

  it("rebuilds missing note links on upgrade and initializes the graph", () => {
    const target = createNote(
      createNoteSchema.parse({ title: "Target Note", content: "Target body." })
    );
    const source = createNote(
      createNoteSchema.parse({
        title: "Source Note",
        content: "See [[Target Note]] for context.",
      })
    );

    // Simulate an upgraded database where old link rows are missing and the
    // legacy v1 initialization flag was already set.
    const db = getDb();
    db.delete(schema.noteLinks).run();
    db.delete(schema.appSettings).run();
    db.insert(schema.appSettings)
      .values({
        key: "vault_note_links_initialized_v1",
        value: "1",
        updatedAt: Date.now(),
      })
      .run();
    resetDbForTests();

    const graph = buildVaultGraph();
    expect(graph.edges.length).toBeGreaterThan(0);
    const backlinks = getNoteBacklinksAndOutgoing(target.id);
    expect(
      backlinks.linkedMentions.some((m) => m.sourceNoteId === source.id)
    ).toBe(true);
  });
});
