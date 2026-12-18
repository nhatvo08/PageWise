import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { resetDbForTests } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import {
  buildVaultGraph,
  createNote,
  createNoteCanvas,
  createNoteFolder,
  createNoteSchema,
  deleteNoteFolder,
  exportVaultToZip,
  getNoteBacklinksAndOutgoing,
  getNoteById,
  getOrCreateDailyNote,
  importVaultFromZip,
  listNoteCanvases,
  listNoteFolders,
  listNotesAndHighlights,
  resolveNoteImageAsset,
  saveNoteImageAsset,
  updateNote,
  updateNoteCanvas,
  updateNoteFolder,
} from "@/features/notes/server";

describe("PageWise Obsidian Vault backend services", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-vault-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("supports nested folders with cycle protection and safe deletion promotion", () => {
    const root = createNoteFolder({ name: "Computer Science", parentId: null, icon: "", sortOrder: 0 });
    const child = createNoteFolder({ name: "Algorithms", parentId: root.id, icon: "", sortOrder: 1 });
    const grand = createNoteFolder({ name: "Graphs", parentId: child.id, icon: "", sortOrder: 0 });

    // Moving root into its own descendant must fail
    expect(() => updateNoteFolder(root.id, { parentId: grand.id })).toThrow(/cycle|itself|descendant/i);

    const note = createNote(
      createNoteSchema.parse({
        title: "Dijkstra",
        folderId: child.id,
        content: "Shortest path algorithm #algo/graph",
      })
    );
    expect(note.documentId).toBeNull();
    expect(note.folderId).toBe(child.id);
    expect(note.tags).toContain("algo/graph");

    // Deleting child promotes grand and note to root
    deleteNoteFolder(child.id);
    const folders = listNoteFolders();
    const updatedGrand = folders.find((f) => f.id === grand.id);
    expect(updatedGrand?.parentId).toBe(root.id);
    expect(getNoteById(note.id).folderId).toBe(root.id);
  });

  it("resolves ghost wikilinks automatically, computes backlinks + unlinked mentions, and updates links on rename", () => {
    const moc = createNote(
      createNoteSchema.parse({
        title: "Machine Learning MOC",
        content: "Key topics: [[Gradient Descent]] and [[Future Topic]]. Also mentions Backpropagation.",
      })
    );

    // Before Gradient Descent exists, it is an unresolved ghost link
    const mocLinksBefore = getNoteBacklinksAndOutgoing(moc.id);
    expect(mocLinksBefore.outgoingLinks.length).toBe(2);
    expect(mocLinksBefore.outgoingLinks.every((l) => !l.isResolved)).toBe(true);

    // Creating Gradient Descent resolves the ghost link automatically
    const gd = createNote(
      createNoteSchema.parse({
        title: "Gradient Descent",
        content: "Optimization method linked from [[Machine Learning MOC]].",
      })
    );

    const gdBacklinks = getNoteBacklinksAndOutgoing(gd.id);
    expect(gdBacklinks.linkedMentions.length).toBe(1);
    expect(gdBacklinks.linkedMentions[0].sourceNoteId).toBe(moc.id);

    // Backpropagation note should see Machine Learning MOC as an unlinked mention
    const bp = createNote(
      createNoteSchema.parse({
        title: "Backpropagation",
        content: "Chain rule for neural networks.",
      })
    );
    const bpBacklinks = getNoteBacklinksAndOutgoing(bp.id);
    expect(bpBacklinks.unlinkedMentions.length).toBe(1);
    expect(bpBacklinks.unlinkedMentions[0].sourceNoteId).toBe(moc.id);

    // Renaming Gradient Descent automatically updates incoming links in MOC
    updateNote(gd.id, { title: "Stochastic Gradient Descent", updateIncomingLinks: true });
    const refreshedMoc = getNoteById(moc.id);
    expect(refreshedMoc.content).toContain("[[Stochastic Gradient Descent]]");
    expect(refreshedMoc.content).not.toContain("[[Gradient Descent]]");
  });

  it("supports FTS5 Vietnamese diacritics-insensitive search, daily notes, and global/local graph", async () => {
    const doc = await ingestDocument({
      buffer: Buffer.from("# Giải tích\n\nĐạo hàm và tích phân.", "utf8"),
      fileName: "calculus.md",
      folder: "Math",
      tags: ["math"],
    });

    const n1 = createNote(
      createNoteSchema.parse({
        documentId: doc.id,
        title: "Đạo hàm cơ bản",
        content: "Liên hệ với [[Tích phân xác định]] và [[Khái niệm chưa tạo]] #toán/giải-tích",
      })
    );
    const n2 = createNote(
      createNoteSchema.parse({
        title: "Tích phân xác định",
        content: "Ngược lại với [[Đạo hàm cơ bản]].",
      })
    );

    // Diacritics-insensitive FTS5 search
    const found = listNotesAndHighlights({ q: "dao ham" });
    expect(found.notes.some((n) => n.id === n1.id)).toBe(true);

    // Daily notes idempotent creation
    const d1 = getOrCreateDailyNote({ date: "2026-12-15", locale: "vi" });
    expect(d1.created).toBe(true);
    expect(d1.note.title).toBe("2026-12-15");
    expect(d1.folder?.name).toBe("Daily");
    const d2 = getOrCreateDailyNote({ date: "2026-12-15", locale: "vi" });
    expect(d2.created).toBe(false);
    expect(d2.note.id).toBe(d1.note.id);

    // Global graph includes notes, ghost, document, and tags
    const globalGraph = buildVaultGraph({
      includeDocuments: true,
      includeGhosts: true,
      includeTags: true,
    });
    expect(globalGraph.nodes.some((n) => n.id === `note:${n1.id}`)).toBe(true);
    expect(globalGraph.nodes.some((n) => n.type === "ghost")).toBe(true);
    expect(globalGraph.nodes.some((n) => n.id === `doc:${doc.id}`)).toBe(true);
    expect(globalGraph.nodes.some((n) => n.type === "tag")).toBe(true);

    // Local graph depth=1 centered on n2
    const localGraph = buildVaultGraph({
      centerNoteId: n2.id,
      depth: 1,
      includeTags: false,
      includeDocuments: false,
    });
    expect(localGraph.nodes.map((n) => n.id).sort()).toEqual(
      [`note:${n1.id}`, `note:${n2.id}`].sort()
    );
  });

  it("round-trips folders, notes with frontmatter, wikilinks, and JSON Canvas 1.0 via Obsidian ZIP export/import", async () => {
    const folder = createNoteFolder({ name: "Research", parentId: null, icon: "", sortOrder: 0 });
    const noteA = createNote(
      createNoteSchema.parse({
        folderId: folder.id,
        title: "Zettelkasten",
        aliases: ["Slip Box"],
        tags: ["pkm", "method"],
        properties: { status: "evergreen" },
        content: "Connect ideas via [[Evergreen Notes]].",
      })
    );
    createNote(
      createNoteSchema.parse({
        folderId: folder.id,
        title: "Evergreen Notes",
        content: "Atomic notes inspired by [[Zettelkasten]].",
      })
    );

    const canvas = createNoteCanvas({
      title: "PKM Map",
      folderId: folder.id,
      data: {
        nodes: [
          { id: "n1", type: "file", x: 0, y: 0, width: 260, height: 140, pwNoteId: noteA.id },
          { id: "n2", type: "text", x: 340, y: 0, width: 240, height: 120, text: "Core insight" },
        ],
        edges: [{ id: "e1", fromNode: "n1", toNode: "n2", label: "explains" }],
      },
    });
    updateNoteCanvas(canvas.id, { title: "PKM Concept Map" });

    const zipBuffer = await exportVaultToZip();
    expect(zipBuffer.byteLength).toBeGreaterThan(200);

    // Import into a brand-new isolated SQLite database
    const tmpDir2 = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-vault-import-"));
    try {
      process.env.PAGEWISE_DATA_DIR = tmpDir2;
      resetDbForTests();

      const summary = await importVaultFromZip(zipBuffer, { conflictMode: "skip" });
      expect(summary.foldersCreated).toBe(1);
      expect(summary.notesImported).toBe(2);
      expect(summary.canvasesImported).toBe(1);

      const importedNotes = listNotesAndHighlights({ includeVaultMeta: true });
      expect(importedNotes.notes.length).toBe(2);
      const importedZettel = importedNotes.notes.find((n) => n.title === "Zettelkasten");
      expect(importedZettel?.aliases).toEqual(["Slip Box"]);
      expect(importedZettel?.properties.status).toBe("evergreen");
      expect(importedZettel?.tags).toContain("pkm");
      expect(importedZettel?.backlinkCount).toBe(1);

      const importedCanvases = listNoteCanvases();
      expect(importedCanvases.length).toBe(1);
      expect(importedCanvases[0].title).toBe("PKM Concept Map");
      expect(importedCanvases[0].data.nodes[0].pwNoteId).toBe(importedZettel?.id);
    } finally {
      resetDbForTests();
      fs.rmSync(tmpDir2, { recursive: true, force: true });
    }
  });

  it("validates, stores, serves, and ZIP-round-trips pasted note images safely", async () => {
    // Valid minimal 1x1 PNG buffer
    const pngBytes = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64"
    );

    // Rejects non-image payload
    expect(() => saveNoteImageAsset(Buffer.from("<svg>xss</svg>", "utf8"), "evil.svg")).toThrow(
      /Unsupported image format/i
    );

    const saved = saveNoteImageAsset(pngBytes, "diagram.png");
    expect(saved.fileName).toMatch(/^img_.*\.png$/);
    expect(saved.url).toBe(`/api/notes/assets/${saved.fileName}`);
    expect(saved.markdown).toBe(`![diagram](${saved.url})`);

    // Resolves valid filename and rejects path traversal
    const resolved = resolveNoteImageAsset(saved.fileName);
    expect(resolved?.contentType).toBe("image/png");
    expect(resolveNoteImageAsset("../secret.png")).toBeNull();
    expect(resolveNoteImageAsset("bad/path.png")).toBeNull();

    // Round-trip note with pasted image through Vault ZIP export/import
    createNote(
      createNoteSchema.parse({
        title: "Visual Note",
        content: `Here is a chart:\n\n${saved.markdown}\n`,
      })
    );

    const zipBuf = await exportVaultToZip();

    const tmpDir2 = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-img-import-"));
    try {
      process.env.PAGEWISE_DATA_DIR = tmpDir2;
      resetDbForTests();

      const summary = await importVaultFromZip(zipBuf);
      expect(summary.notesImported).toBe(1);

      const listed = listNotesAndHighlights({});
      expect(listed.notes.length).toBe(1);
      const match = /!\[diagram\]\(\/api\/notes\/assets\/([^)]+)\)/.exec(
        listed.notes[0].content
      );
      expect(match).toBeTruthy();
      expect(resolveNoteImageAsset(match![1])?.contentType).toBe("image/png");
    } finally {
      resetDbForTests();
      fs.rmSync(tmpDir2, { recursive: true, force: true });
    }
  });
});
