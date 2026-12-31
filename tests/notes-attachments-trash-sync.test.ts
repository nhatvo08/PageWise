import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetDbForTests, getNoteAttachmentsDir } from "@/db";
import {
  browseLocalDirectories,
  cleanupOrphanAttachmentsToTrash,
  createCustomNoteTemplate,
  createLocalSyncSubfolder,
  createNote,
  createNoteCanvas,
  createNoteFolder,
  deleteCustomNoteTemplate,
  deleteNote,
  deleteNoteFolder,
  emptyTrash,
  getFolderDeleteImpact,
  getNoteAttachmentById,
  listCustomNoteTemplates,
  listNoteAttachments,
  listNoteCanvases,
  listNoteFolders,
  listNotesAndHighlights,
  listTrashItems,
  listVaultSyncConflicts,
  promoteAttachmentToLibrary,
  resolveNoteAttachmentFile,
  resolveVaultSyncConflict,
  restoreTrashItem,
  runVaultBulkAction,
  softDeleteNoteAttachment,
  syncVaultWithLocalFolder,
  updateNote,
  uploadNoteAttachment,
} from "@/features/notes/server";
import { transformObsidianMarkdown } from "@/components/shared/obsidian-markdown";

describe("Notes Attachments, Smart Soft-Delete/Trash, Local Sync & Templates", () => {
  let tmpDataDir: string;
  let tmpSyncRoot: string;
  let syncDir: string;

  beforeEach(() => {
    tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-notes-v2-data-"));
    tmpSyncRoot = fs.mkdtempSync(path.join(os.tmpdir(), "pw-notes-v2-sync-"));
    syncDir = path.join(tmpSyncRoot, "local-sync-vault");
    process.env.PAGEWISE_DATA_DIR = tmpDataDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    delete process.env.PAGEWISE_DATA_DIR;
    try {
      fs.rmSync(tmpDataDir, { recursive: true, force: true });
      fs.rmSync(tmpSyncRoot, { recursive: true, force: true });
    } catch {
      // ignore Windows transient file locks
    }
  });

  it("uploads rich note attachments, parses CSV/Code previews, detects orphans, and promotes to Library", async () => {
    const note = createNote({
      documentId: null,
      folderId: null,
      dailyDate: null,
      title: "Data Analysis Note",
      content: "Initial content",
      category: "general",
      tags: [],
      aliases: [],
      properties: {},
      unitIndex: null,
      unitLabel: "",
      isPinned: false,
      sourceType: "manual",
    });

    const csvBuf = Buffer.from("Metric,Q1,Q2\nRevenue,120,185\nUsers,450,710\n", "utf8");
    const csvAtt = await uploadNoteAttachment({
      buffer: csvBuf,
      fileName: "metrics-2026.csv",
      mimeType: "text/csv",
      noteId: note.id,
    });

    expect(csvAtt.fileKind).toBe("spreadsheet");
    expect(csvAtt.metadata.previewTables?.length).toBe(1);
    expect(csvAtt.metadata.previewTables?.[0].headers).toEqual(["Metric", "Q1", "Q2"]);
    expect(csvAtt.metadata.previewTables?.[0].rows.length).toBe(2);
    expect(csvAtt.markdown).toBe(`![[attachment:${csvAtt.id}|metrics-2026.csv]]`);

    // Reference CSV in note, upload an unreferenced code file
    updateNote(note.id, { content: `See table:\n\n${csvAtt.markdown}` });

    const codeAtt = await uploadNoteAttachment({
      buffer: Buffer.from("export function add(a: number, b: number) { return a + b; }\n", "utf8"),
      fileName: "math.ts",
      noteId: note.id,
    });
    expect(codeAtt.fileKind).toBe("code");
    expect(codeAtt.metadata.language).toBe("typescript");
    expect(codeAtt.metadata.lineCount).toBe(2);

    // Check orphan status
    const listed = listNoteAttachments({ includeOrphanStatus: true });
    expect(listed.stats.totalCount).toBe(2);
    expect(listed.stats.orphanCount).toBe(1);
    expect(listed.attachments.find((a) => a.id === csvAtt.id)?.isOrphan).toBe(false);
    expect(listed.attachments.find((a) => a.id === codeAtt.id)?.isOrphan).toBe(true);

    // Verify file resolution on disk
    const resolved = resolveNoteAttachmentFile(csvAtt.id);
    expect(resolved?.fileName).toBe("metrics-2026.csv");

    // Promote to Library (1-click hybrid bridge)
    const promoted = await promoteAttachmentToLibrary(csvAtt.id);
    expect(promoted.alreadyLinked).toBe(false);
    expect(promoted.documentId).toBeTruthy();
    expect(getNoteAttachmentById(csvAtt.id).linkedDocumentId).toBe(promoted.documentId);

    // Second call is idempotent
    const promotedAgain = await promoteAttachmentToLibrary(csvAtt.id);
    expect(promotedAgain.alreadyLinked).toBe(true);
    expect(promotedAgain.documentId).toBe(promoted.documentId);

    // Cleanup orphans moves unreferenced codeAtt to Trash
    const cleaned = cleanupOrphanAttachmentsToTrash();
    expect(cleaned.movedCount).toBe(1);
    expect(listTrashItems({ kind: "attachment" }).items.some((i) => i.id === codeAtt.id)).toBe(true);

    // Markdown transform handles ![[attachment:...]] outside fenced code
    const transformed = transformObsidianMarkdown(
      `Check ${csvAtt.markdown}\n\`\`\`\n${csvAtt.markdown}\n\`\`\``,
      { enableObsidian: true }
    );
    expect(transformed).toContain(`#pw-attachment-${encodeURIComponent(csvAtt.id)}::`);
  });

  it("supports smart soft-delete, folder cascade impact/restore, bulk actions, and permanent emptyTrash cleanup", async () => {
    const parent = createNoteFolder({ name: "Projects", parentId: null, icon: "", sortOrder: 0 });
    const child = createNoteFolder({ name: "Research", parentId: parent.id, icon: "", sortOrder: 0 });

    const noteA = createNote({
      documentId: null,
      dailyDate: null,
      title: "Alpha",
      content: "Links to [[Beta]]",
      folderId: child.id,
      category: "general",
      tags: [],
      aliases: [],
      properties: {},
      unitIndex: null,
      unitLabel: "",
      isPinned: false,
      sourceType: "manual",
    });
    const noteB = createNote({
      documentId: null,
      dailyDate: null,
      title: "Beta",
      content: "Target note",
      folderId: parent.id,
      category: "general",
      tags: [],
      aliases: [],
      properties: {},
      unitIndex: null,
      unitLabel: "",
      isPinned: false,
      sourceType: "manual",
    });
    const canvas = createNoteCanvas({ title: "Arch Map", folderId: child.id, data: { nodes: [], edges: [] } });

    // Folder impact accurately counts entire subtree
    const impact = getFolderDeleteImpact(parent.id);
    expect(impact.subfolderCount).toBe(1);
    expect(impact.noteCount).toBe(2);
    expect(impact.canvasCount).toBe(1);
    expect(impact.totalItems).toBe(4);

    // Cascade soft-delete moves entire subtree to Trash
    deleteNoteFolder(parent.id, { mode: "cascade" });
    expect(listNoteFolders().length).toBe(0);
    expect(listNotesAndHighlights({}).notes.length).toBe(0);
    expect(listNoteCanvases().length).toBe(0);

    const trashAfterCascade = listTrashItems();
    expect(trashAfterCascade.counts.folder).toBe(2);
    expect(trashAfterCascade.counts.note).toBe(2);
    expect(trashAfterCascade.counts.canvas).toBe(1);

    // Restoring parent folder restores the entire subtree intact
    const restored = restoreTrashItem("folder", parent.id, { restoreSubtree: true });
    expect(restored.restoredCount).toBe(5);
    expect(listNoteFolders().length).toBe(2);
    expect(listNotesAndHighlights({}).notes.length).toBe(2);
    expect(listNoteCanvases().length).toBe(1);
    expect(listNotesAndHighlights({}).notes.find((n) => n.id === noteA.id)?.folderId).toBe(child.id);
    expect(listNotesAndHighlights({}).notes.find((n) => n.id === noteB.id)?.backlinkCount).toBe(1);

    // Bulk soft-delete + emptyTrash removes DB rows and disk attachment file
    const att = await uploadNoteAttachment({
      buffer: Buffer.from("temp file", "utf8"),
      fileName: "temp.txt",
      noteId: noteA.id,
    });
    const attDiskPath = path.join(getNoteAttachmentsDir(), att.storedName);
    expect(fs.existsSync(attDiskPath)).toBe(true);

    softDeleteNoteAttachment(att.id);
    const bulkRes = runVaultBulkAction({ action: "delete", noteIds: [noteA.id], canvasIds: [canvas.id] });
    expect(bulkRes.affectedCount).toBe(2);

    const emptied = emptyTrash();
    expect(emptied.deletedCount).toBe(3);
    expect(fs.existsSync(attDiskPath)).toBe(false);
    expect(listTrashItems().counts.all).toBe(0);
  });

  it("supports upgraded local folder sync (browser, attachments, canvases, modes, trash integration, conflict resolution)", async () => {
    const createdSub = createLocalSyncSubfolder(tmpSyncRoot, "MyObsidianVault");
    syncDir = createdSub.path;

    const browse = browseLocalDirectories(tmpSyncRoot);
    expect(browse.directories.some((d) => d.name === "MyObsidianVault")).toBe(true);

    const note = createNote({
      documentId: null,
      folderId: null,
      dailyDate: null,
      title: "Synced Note",
      content: "Original body",
      category: "general",
      tags: [],
      aliases: [],
      properties: {},
      unitIndex: null,
      unitLabel: "",
      isPinned: false,
      sourceType: "manual",
    });
    createNoteCanvas({ title: "Board1", folderId: null, data: { nodes: [], edges: [] } });
    const att = await uploadNoteAttachment({
      buffer: Buffer.from("hello attachment", "utf8"),
      fileName: "hello.txt",
      noteId: note.id,
    });

    // Push notes + attachments + canvases
    const r1 = syncVaultWithLocalFolder(syncDir, {
      mode: "two_way",
      includeAttachments: true,
      includeCanvases: true,
    });
    expect(r1.pushedCreated).toBe(1);
    expect(r1.attachmentsPushed).toBeGreaterThanOrEqual(1);
    expect(r1.canvasesPushed).toBe(1);
    expect(fs.existsSync(path.join(syncDir, "_assets", att.storedName))).toBe(true);
    expect(fs.existsSync(path.join(syncDir, "Board1.canvas"))).toBe(true);

    // Create a conflict by modifying both sides
    updateNote(note.id, { content: "DB edited line" });
    const mdPath = path.join(syncDir, "Synced Note.md");
    const rawDisk = fs.readFileSync(mdPath, "utf8");
    fs.writeFileSync(mdPath, rawDisk.replace("Original body", "Disk edited line"), "utf8");

    const rConflict = syncVaultWithLocalFolder(syncDir, { mode: "two_way" });
    expect(rConflict.conflicts.length).toBe(1);

    const listedConflicts = listVaultSyncConflicts(syncDir);
    expect(listedConflicts.conflicts.length).toBe(1);

    resolveVaultSyncConflict({
      directory: syncDir,
      conflictFile: listedConflicts.conflicts[0].conflictFile,
      resolution: "keep_both",
    });
    expect(listVaultSyncConflicts(syncDir).conflicts.length).toBe(0);
    expect(listNotesAndHighlights({}).notes.length).toBe(2);

    // Removing a previously synced file on disk moves it safely to PageWise Trash
    const rClean = syncVaultWithLocalFolder(syncDir, { mode: "two_way" });
    expect(rClean.conflicts.length).toBe(0);
    fs.unlinkSync(mdPath);
    const rDiskDeleted = syncVaultWithLocalFolder(syncDir, { mode: "two_way" });
    expect(rDiskDeleted.deletedInDb).toBe(1);
    expect(listTrashItems({ kind: "note" }).items.some((i) => i.id === note.id)).toBe(true);
  });

  it("supports custom note templates CRUD and soft-delete default on deleteNote", () => {
    const tpl = createCustomNoteTemplate({
      name: "Weekly Review",
      description: "Friday review checklist",
      category: "review",
      content: "## Wins\n- \n## Next Week\n- [ ] ",
      tags: ["weekly"],
    });
    expect(listCustomNoteTemplates().some((t) => t.id === tpl.id)).toBe(true);
    deleteCustomNoteTemplate(tpl.id);
    expect(listCustomNoteTemplates().some((t) => t.id === tpl.id)).toBe(false);

    const n = createNote({
      documentId: null,
      folderId: null,
      dailyDate: null,
      title: "Temp Note",
      content: "Body",
      category: "general",
      tags: [],
      aliases: [],
      properties: {},
      unitIndex: null,
      unitLabel: "",
      isPinned: false,
      sourceType: "manual",
    });
    deleteNote(n.id);
    expect(listNotesAndHighlights({}).notes.length).toBe(0);
    expect(listTrashItems({ kind: "note" }).items.length).toBe(1);
  });
});
