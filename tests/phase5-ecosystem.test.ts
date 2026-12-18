import "./helpers/legacy-route-context";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "node:url";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import {
  buildTranscriptMarkdown,
  extractYouTubeVideoId,
  parseSrtOrVtt,
} from "@/lib/adapters/media";
import { searchChunksFts } from "@/lib/ai/retrieval";
import {
  assertSafeSyncDirectory,
  createNote,
  syncVaultWithLocalFolder,
} from "@/features/notes/server";
import { layoutMindmapTree, parseMermaidToTree } from "@/features/mindmap";
import { POST as clipperPost } from "@/app/api/clipper/route";

describe("Phase 5: Obsidian Two-Way Sync, Interactive Mindmap, Media Transcripts & Web Clipper", () => {
  let tmpDir: string;
  let syncDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-p5-data-"));
    syncDir = path.join(tmpDir, "obsidian-sync-vault");
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    process.env.PAGEWISE_CLIPPER_ORIGINS =
      "chrome-extension://abcdefghijklmnop";
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    delete process.env.PAGEWISE_CLIPPER_ORIGINS;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("syncs Notes Vault two-way with a local Obsidian folder and preserves 3-way conflicts safely", () => {
    // Reject root directory for safety
    const rootPath = path.parse(tmpDir).root;
    expect(() => assertSafeSyncDirectory(rootPath)).toThrow();

    // Create a note in PageWise DB
    const dbNote = createNote({
      documentId: null,
      folderId: null,
      dailyDate: null,
      title: "Spaced Repetition",
      content: "FSRS optimizes review intervals using stability and difficulty.",
      category: "key_idea",
      tags: ["memory"],
      aliases: [],
      properties: {},
      unitIndex: null,
      unitLabel: "",
      isPinned: false,
      sourceType: "manual",
    });

    // Dry run should report 1 push without creating files
    const dry = syncVaultWithLocalFolder(syncDir, { dryRun: true });
    expect(dry.dryRun).toBe(true);
    expect(dry.pushedCreated).toBe(1);
    expect(fs.existsSync(syncDir)).toBe(false);

    // 1. Initial sync pushes DB note to disk
    const first = syncVaultWithLocalFolder(syncDir);
    expect(first.pushedCreated).toBe(1);
    const syncedFile = path.join(syncDir, "Spaced Repetition.md");
    expect(fs.existsSync(syncedFile)).toBe(true);
    expect(fs.readFileSync(syncedFile, "utf8")).toContain(`pw_id: "${dbNote.id}"`);

    // 2. Add a brand-new Markdown file on disk inside a subfolder -> Pulls into DB
    const subFolder = path.join(syncDir, "Lectures");
    fs.mkdirSync(subFolder, { recursive: true });
    fs.writeFileSync(
      path.join(subFolder, "Neural Nets.md"),
      "---\ntags:\n  - deep-learning\n---\n\nBackpropagation computes gradients efficiently.",
      "utf8"
    );

    const second = syncVaultWithLocalFolder(syncDir);
    expect(second.pulledCreated).toBe(1);
    expect(second.unchanged).toBe(1);

    const db = getDb();
    const pulled = db
      .select()
      .from(schema.notes)
      .where(eq(schema.notes.title, "Neural Nets"))
      .get();
    expect(pulled?.content).toContain("Backpropagation");
    expect(pulled?.folderId).toBeTruthy();

    // 3. True 3-way conflict: modify BOTH disk file and DB note simultaneously
    fs.writeFileSync(
      syncedFile,
      `---\npw_id: "${dbNote.id}"\n---\n\nEdited on Obsidian disk side.`,
      "utf8"
    );
    db.update(schema.notes)
      .set({
        content: "Edited simultaneously inside PageWise DB.",
        updatedAt: Date.now() + 5000,
      })
      .where(eq(schema.notes.id, dbNote.id))
      .run();

    const third = syncVaultWithLocalFolder(syncDir);
    expect(third.conflicts).toHaveLength(1);
    const conflictPath = path.join(syncDir, third.conflicts[0].conflictFile);
    expect(fs.existsSync(conflictPath)).toBe(true);
    expect(fs.readFileSync(conflictPath, "utf8")).toContain(
      "Edited simultaneously inside PageWise DB."
    );
    // Original disk file remains untouched so neither side loses data
    expect(fs.readFileSync(syncedFile, "utf8")).toContain(
      "Edited on Obsidian disk side."
    );
  });

  it("parses Mermaid flowchart & mindmap syntax into interactive trees with unit citations and branch collapsing", () => {
    const flowchart = `graph TD
      A["Distributed Systems"] --> B["Consensus (Trang 12)"]
      A --> C["Replication (Page 24)"]
      B --> D["Raft Leader Election"]
      B --> E["Log Safety"]`;

    const tree = parseMermaidToTree(flowchart, "Fallback");
    expect(tree).not.toBeNull();
    expect(tree?.label).toBe("Distributed Systems");
    expect(tree?.children).toHaveLength(2);
    expect(tree?.children[0].unitIndex).toBe(12);
    expect(tree?.children[1].unitIndex).toBe(24);

    const expanded = layoutMindmapTree(tree!, new Set());
    expect(expanded.nodes).toHaveLength(5);
    expect(expanded.edges).toHaveLength(4);

    // Collapsing node B hides its 2 children D and E
    const collapsed = layoutMindmapTree(tree!, new Set([tree!.children[0].id]));
    expect(collapsed.nodes).toHaveLength(3);
    const collapsedB = collapsed.nodes.find((n) => n.id === tree!.children[0].id);
    expect(collapsedB?.collapsed).toBe(true);
    expect(collapsedB?.childCount).toBe(2);

    // Indented Mermaid `mindmap` syntax also parses cleanly
    const indented = `mindmap
  root((Active Learning))
    FSRS
      Stability
    Quiz`;
    const mmTree = parseMermaidToTree(indented);
    expect(mmTree?.label).toBe("Active Learning");
    expect(mmTree?.children).toHaveLength(2);
  });

  it("parses SRT/VTT subtitles and YouTube URLs and ingests timestamped study units", async () => {
    expect(
      extractYouTubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")
    ).toBe("dQw4w9WgXcQ");
    expect(extractYouTubeVideoId("https://youtu.be/dQw4w9WgXcQ?t=42")).toBe(
      "dQw4w9WgXcQ"
    );
    expect(extractYouTubeVideoId("https://example.com/article")).toBeNull();

    const srt = `1
00:00:05,000 --> 00:00:12,000
Welcome to Lecture 1 on <i>Transformer Architecture</i>.

2
00:01:35,000 --> 00:01:44,000
Self-attention computes scaled dot products between queries and keys.`;

    const cues = parseSrtOrVtt(srt);
    expect(cues).toHaveLength(2);
    expect(cues[0].startSeconds).toBe(5);
    expect(cues[0].text).toContain("Transformer Architecture");
    expect(cues[0].text).not.toContain("<i>");

    const md = buildTranscriptMarkdown({
      title: "Transformer Lecture",
      youtubeVideoId: "dQw4w9WgXcQ",
      cues,
      windowSeconds: 60,
    });
    expect(md).toContain("## 00:05 – 00:12");
    expect(md).toContain("## 01:35 – 01:44");

    // Direct .srt ingestion automatically converts to searchable Markdown units
    const ingested = await ingestDocument({
      buffer: Buffer.from(srt, "utf8"),
      fileName: "lecture_transformers.srt",
    });
    expect(ingested.fileType).toBe("md");
    expect(ingested.totalUnits).toBeGreaterThanOrEqual(2);

    const hits = searchChunksFts(ingested.id, "scaled dot products queries", 5);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].content).toContain("Self-attention");
  });

  it("ships a valid MV3 Browser Web Clipper manifest and handles article & note clipping via /api/clipper", async () => {
    const manifestPath = path.join(
      path.dirname(fileURLToPath(import.meta.url)),
      "..",
      "extensions",
      "pagewise-clipper",
      "manifest.json"
    );
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
      manifest_version: number;
      permissions: string[];
    };
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.permissions).toContain("activeTab");

    // 1. Clip a Vault Note with extension CORS origin
    const noteReq = new Request("http://localhost:3000/api/clipper", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "chrome-extension://abcdefghijklmnop",
      },
      body: JSON.stringify({
        mode: "note",
        url: "https://arxiv.org/abs/1706.03762",
        title: "Attention Is All You Need",
        selectedText: "We propose a new simple network architecture, the Transformer.",
        noteComment: "Key paper for Course 1",
        tags: ["transformers"],
      }),
    });
    const noteRes = await clipperPost(noteReq);
    expect(noteRes.status).toBe(201);
    expect(noteRes.headers.get("Access-Control-Allow-Origin")).toBe(
      "chrome-extension://abcdefghijklmnop"
    );
    const noteJson = (await noteRes.json()) as { ok: boolean; id: string };
    expect(noteJson.ok).toBe(true);
    expect(noteJson.id).toBeTruthy();

    // 2. Clip an HTML Article directly into the Library
    const articleReq = new Request("http://localhost:3000/api/clipper", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "article",
        url: "https://example.org/blog/sqlite-wal",
        title: "SQLite WAL Deep Dive",
        html: "<html><head><title>SQLite WAL Deep Dive</title></head><body><article><h1>SQLite WAL Deep Dive</h1><p>Write-ahead logging enables concurrent readers and writers in embedded SQLite databases without locking out queries during writes.</p></article></body></html>",
        folder: "Databases",
        tags: ["sqlite"],
      }),
    });
    const articleRes = await clipperPost(articleReq);
    expect(articleRes.status).toBe(201);
    const articleJson = (await articleRes.json()) as {
      ok: boolean;
      id: string;
      openPath: string;
    };
    expect(articleJson.ok).toBe(true);
    expect(articleJson.openPath).toBe(`/reader/${articleJson.id}`);
  });
});
