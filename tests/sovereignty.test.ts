import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { sovereigntyExporterRegistry } from "@/core";
import { getDb, getSqlite, getUploadsDir, resetDbForTests, schema } from "@/db";
import { resolveAiTaskRuntime } from "@/features/settings/server";
import {
  assertSafeBundleDirectory,
  buildVerifiedProvenanceJson,
  parseProvenanceJson,
  isInsideDirectory,
  resolveSafeBundleRelPath,
  sanitizeBundleSegment,
  cascadePurgeEntity,
  enforcePrivacyBoundaryForAiTask,
  exportOpenKnowledgeBundle,
  getSovereigntyOverview,
  importOpenKnowledgeBundle,
  inferConceptProvenanceOrigin,
  inferNoteProvenanceOrigin,
  isLocalLoopbackProvider,
  updateEntityPrivacyOrProvenance,
  verifyOpenKnowledgeBundle,
} from "@/features/sovereignty/server";

import {
  buildVerifiedProvenanceJson as verifyOnClient,
  parseProvenanceJson as parseOnClient,
  inferConceptProvenanceOrigin as clientConceptOrigin,
  inferNoteProvenanceOrigin as clientNoteOrigin,
} from "@/features/sovereignty";

let prevDataDir: string | undefined;
let tempDataDir = "";
let tempBundleRoot = "";

beforeEach(() => {
  prevDataDir = process.env.PAGEWISE_DATA_DIR;
  tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-sov-data-"));
  tempBundleRoot = fs.mkdtempSync(path.join(os.tmpdir(), "pw-sov-bundle-"));
  process.env.PAGEWISE_DATA_DIR = tempDataDir;
  resetDbForTests();
});

afterEach(() => {
  resetDbForTests();
  if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
  else process.env.PAGEWISE_DATA_DIR = prevDataDir;
  fs.rmSync(tempDataDir, { recursive: true, force: true });
  fs.rmSync(tempBundleRoot, { recursive: true, force: true });
});

function seedSampleWorkspace() {
  const db = getDb();
  const sqlite = getSqlite();
  const now = Date.now();

  const rawFileName = "doc_sov_1.md";
  fs.writeFileSync(
    path.join(getUploadsDir(), rawFileName),
    "# Epistemic Sovereignty\nKnowledge must outlive software.\n",
    "utf8"
  );

  db.insert(schema.courses)
    .values({
      id: "course_sov_1",
      title: "Long-Term Systems",
      privacyMode: "standard",
      createdAt: now,
      updatedAt: now,
    })
    .run();

  db.insert(schema.documents)
    .values({
      id: "doc_sov_1",
      title: "Epistemic Sovereignty",
      author: "Test Author",
      fileType: "md",
      fileName: "sovereignty.md",
      filePath: rawFileName,
      fileSize: 64,
      totalUnits: 1,
      privacyMode: "standard",
      createdAt: now,
      lastOpenedAt: now,
    })
    .run();

  db.insert(schema.courseDocuments)
    .values({
      id: "cd_sov_1",
      courseId: "course_sov_1",
      documentId: "doc_sov_1",
      addedAt: now,
    })
    .run();

  sqlite
    .prepare(
      `INSERT INTO document_chunks (document_id, chunk_index, unit_index, unit_label, heading, content)
       VALUES (?, 0, 1, 'Unit 1', 'Intro', ?)`
    )
    .run("doc_sov_1", "Knowledge must outlive software with open formats.");

  db.insert(schema.noteFolders)
    .values({
      id: "folder_sov_1",
      name: "Foundations",
      createdAt: now,
      updatedAt: now,
    })
    .run();

  db.insert(schema.notes)
    .values([
      {
        id: "note_human_1",
        documentId: "doc_sov_1",
        folderId: "folder_sov_1",
        title: "Personal Reflection",
        content: "My independent synthesis on 20-year data formats.",
        tagsJson: JSON.stringify(["sovereignty", "pkm"]),
        sourceType: "manual",
        privacyMode: "standard",
        provenanceOrigin: "human",
        createdAt: now,
        updatedAt: now,
      },
      {
        id: "note_ai_1",
        documentId: "doc_sov_1",
        title: "AI Draft Summary",
        content: "Generated summary awaiting verification.",
        sourceType: "ai_chat",
        privacyMode: "standard",
        provenanceOrigin: "ai_inferred",
        createdAt: now,
        updatedAt: now,
      },
    ])
    .run();

  db.insert(schema.noteCanvases)
    .values({
      id: "canvas_sov_1",
      title: "Architecture Map",
      folderId: "folder_sov_1",
      dataJson: JSON.stringify({ nodes: [{ id: "n1", type: "text", text: "P5" }], edges: [] }),
      createdAt: now,
      updatedAt: now,
    })
    .run();

  db.insert(schema.concepts)
    .values({
      id: "concept_sov_1",
      documentId: "doc_sov_1",
      courseId: "course_sov_1",
      slug: "open-knowledge-bundle",
      title: "Open Knowledge Bundle",
      shortDefinition: "Self-describing open export readable after 20 years.",
      extractionSource: "lazy_ai",
      provenanceOrigin: "ai_inferred",
      createdAt: now,
      updatedAt: now,
    })
    .run();

  db.insert(schema.flashcards)
    .values({
      id: "card_sov_1",
      documentId: "doc_sov_1",
      front: "Why pwkb-v1?",
      back: "So user knowledge outlives PageWise.",
      conceptId: "concept_sov_1",
      dueAt: now,
      createdAt: now,
    })
    .run();

  db.insert(schema.learningEvidenceEvents)
    .values({
      id: "ev_sov_1",
      conceptId: "concept_sov_1",
      documentId: "doc_sov_1",
      courseId: "course_sov_1",
      eventType: "flashcard_review",
      assisted: 0,
      confidenceLevel: 3,
      outcomeScore: 0.9,
      createdAt: now,
    })
    .run();

  db.insert(schema.aiRequestLogs)
    .values({
      id: "log_sov_1",
      task: "chat",
      status: "ok",
      scope: "document",
      scopeId: "doc_sov_1",
      createdAt: now,
    })
    .run();
}

describe("Pillar 5 — Knowledge Sovereignty", () => {
  it("round-trips verification metadata on both sides without leaking unknown fields", () => {
    const legacy = JSON.stringify({ origin: "ai_inferred", model: "mock", extra: "ignored" });
    const expected = { origin: "ai_verified_by_human", model: "mock", verifiedAt: 42, verifiedNote: "reviewed" };
    expect(parseOnClient(buildVerifiedProvenanceJson(legacy, " reviewed ", 42))).toEqual(expected);
    expect(parseProvenanceJson(verifyOnClient(legacy, " reviewed ", 42))).toEqual(expected);
    expect(clientConceptOrigin("ai_inferred", "highlight")).toBe("human");
    expect(clientNoteOrigin("human", "ai_chat")).toBe("ai_inferred");
  });

  it("rejects traversal, reserved names and sibling directories with the same prefix", () => {
    expect(isInsideDirectory(tempBundleRoot + "-copy", tempBundleRoot)).toBe(false);
    expect(sanitizeBundleSegment("CON", "note")).toBe("note_CON");
    expect(resolveSafeBundleRelPath(tempBundleRoot, "notes/a.md")).toBe(path.join(tempBundleRoot, "notes", "a.md"));
    for (const rel of ["../a.md", "notes/../b", "notes/COM1.txt", "notes//a"]) {
      expect(() => resolveSafeBundleRelPath(tempBundleRoot, rel)).toThrow();
    }
  });

  it("infers provenance accurately and upgrades ai_inferred to ai_verified_by_human", () => {
    seedSampleWorkspace();
    expect(inferNoteProvenanceOrigin("human", "ai_chat")).toBe("ai_inferred");
    expect(inferConceptProvenanceOrigin("ai_inferred", "manual")).toBe("human");

    const updated = updateEntityPrivacyOrProvenance({
      entityType: "note",
      entityId: "note_ai_1",
      verifyProvenance: true,
      verifiedNote: "Checked against primary paper",
    });
    expect(updated.provenanceOrigin).toBe("ai_verified_by_human");

    const overview = getSovereigntyOverview();
    expect(overview.provenanceBreakdown.source).toBeGreaterThanOrEqual(1);
    expect(overview.provenanceBreakdown.human).toBeGreaterThanOrEqual(1);
    expect(overview.provenanceBreakdown.ai_verified_by_human).toBe(1);
  });

  it("enforces local_only privacy guard at resolveAiTaskRuntime and permits loopback providers only", () => {
    seedSampleWorkspace();
    const db = getDb();
    const now = Date.now();

    expect(
      isLocalLoopbackProvider({ providerType: "openai", baseUrl: "https://api.openai.com/v1" })
    ).toBe(false);
    expect(
      isLocalLoopbackProvider({
        providerType: "openai-compatible",
        baseUrl: "http://127.0.0.1:11434/v1",
      })
    ).toBe(true);
    expect(
      isLocalLoopbackProvider({
        providerType: "openai-compatible",
        baseUrl: "https://remote-relay.example.com/v1",
      })
    ).toBe(false);

    db.insert(schema.aiProviders)
      .values({
        id: "prov_cloud_1",
        name: "Cloud OpenAI",
        providerType: "openai",
        baseUrl: "https://api.openai.com/v1",
        model: "gpt-4o-mini",
        isDefaultChat: 1,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    updateEntityPrivacyOrProvenance({
      entityType: "document",
      entityId: "doc_sov_1",
      privacyMode: "local_only",
    });

    // Cloud provider MUST be blocked on local_only document
    expect(() =>
      resolveAiTaskRuntime("readerChat", { documentId: "doc_sov_1", locale: "en" })
    ).toThrow(/PRIVACY_LOCAL_ONLY_BLOCKED|Local-Only Privacy Guard/);

    // Adding a local loopback Ollama provider allows local_only execution
    db.insert(schema.aiProviders)
      .values({
        id: "prov_ollama_1",
        name: "Local Ollama",
        providerType: "openai-compatible",
        baseUrl: "http://127.0.0.1:11434/v1",
        model: "qwen2.5:7b",
        isDefaultChat: 0,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    const runtime = resolveAiTaskRuntime("readerChat", {
      documentId: "doc_sov_1",
      explicitProviderId: "prov_ollama_1",
      locale: "en",
    });
    expect(runtime.config?.id).toBe("prov_ollama_1");

    // Fallback chains must strip out cloud providers automatically
    const enforced = enforcePrivacyBoundaryForAiTask({
      documentId: "doc_sov_1",
      locale: "en",
      config: runtime.config,
      fallbackProviders: [
        {
          ...runtime.config!,
          id: "prov_cloud_1",
          providerType: "openai",
          baseUrl: "https://api.openai.com/v1",
        },
      ],
      repairConfig: {
        ...runtime.config!,
        id: "prov_cloud_1",
        providerType: "openai",
        baseUrl: "https://api.openai.com/v1",
      },
    });
    expect(enforced.isLocalOnly).toBe(true);
    expect(enforced.fallbackProviders).toHaveLength(0);
    expect(enforced.repairConfig).toBeNull();
  });

  it("rejects unsafe bundle directories including PAGEWISE_DATA_DIR and relative paths", () => {
    expect(() => assertSafeBundleDirectory("relative/path")).toThrow();
    expect(() => assertSafeBundleDirectory(tempDataDir)).toThrow();
    expect(() => assertSafeBundleDirectory(path.join(tempDataDir, "nested"))).toThrow();
  });

  it("exports, verifies SHA-256, detects tampering, and non-destructively imports pwkb-v1 bundles", () => {
    seedSampleWorkspace();
    const disposePlugin = sovereigntyExporterRegistry.register({
      id: "test-claims",
      description: "Test extension exporter for Phase 2 compatibility",
      exportFiles: () => [{ relPath: "claims.json", content: JSON.stringify([{ id: "c1" }]) }],
    });

    const bundleDir = path.join(tempBundleRoot, "export-1");
    try {
      const exported = exportOpenKnowledgeBundle({ targetDir: bundleDir, includeRawFiles: true });
      expect(exported.manifest.formatVersion).toBe("pwkb-v1");
      expect(fs.existsSync(path.join(bundleDir, "SCHEMA.md"))).toBe(true);
      expect(fs.existsSync(path.join(bundleDir, "extensions", "test-claims", "claims.json"))).toBe(
        true
      );
      expect(exported.manifest.itemCounts.documents).toBe(1);
      expect(exported.manifest.itemCounts.notes).toBe(2);
      expect(exported.manifest.itemCounts.concepts).toBe(1);
      expect(exported.manifest.itemCounts.extensionFiles).toBe(1);

      const okVerify = verifyOpenKnowledgeBundle(bundleDir);
      expect(okVerify.valid).toBe(true);
      expect(okVerify.corruptedFiles).toHaveLength(0);

      // Import into a brand-new empty isolated DB
      const freshDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-sov-fresh-"));
      try {
        process.env.PAGEWISE_DATA_DIR = freshDataDir;
        resetDbForTests();

        const preview = importOpenKnowledgeBundle({ targetDir: bundleDir, dryRun: true });
        expect(preview.wouldImport.documents).toBe(1);
        expect(preview.wouldImport.notes).toBe(2);
        expect(preview.wouldImport.concepts).toBe(1);
        expect(preview.wouldImport.flashcards).toBe(1);
        expect(preview.wouldImport.learningEvents).toBe(1);

        const applied = importOpenKnowledgeBundle({ targetDir: bundleDir, dryRun: false });
        expect(applied.wouldImport.documents).toBe(1);
        const importedDocs = getDb().select().from(schema.documents).all();
        expect(importedDocs).toHaveLength(1);
        expect(importedDocs[0].title).toBe("Epistemic Sovereignty");

        // Re-importing is idempotent (0 duplicates)
        const secondPass = importOpenKnowledgeBundle({ targetDir: bundleDir, dryRun: true });
        expect(secondPass.wouldImport.documents).toBe(0);
        expect(secondPass.skippedExisting.documents).toBe(1);
      } finally {
        resetDbForTests();
        process.env.PAGEWISE_DATA_DIR = tempDataDir;
        fs.rmSync(freshDataDir, { recursive: true, force: true });
      }

      // Tampering a single byte MUST fail SHA-256 verification
      const notesIdx = path.join(bundleDir, "notes", "index.json");
      fs.appendFileSync(notesIdx, "\n ");
      const tampered = verifyOpenKnowledgeBundle(bundleDir);
      expect(tampered.valid).toBe(false);
      expect(tampered.corruptedFiles).toContain("notes/index.json");
    } finally {
      disposePlugin();
    }
  });

  it("cascade-purges documents across SQLite, FTS5, AI logs, and disk files with anonymous audit hash", () => {
    seedSampleWorkspace();
    const rawFileAbs = path.join(getUploadsDir(), "doc_sov_1.md");
    expect(fs.existsSync(rawFileAbs)).toBe(true);

    const res = cascadePurgeEntity({
      entityType: "document",
      entityId: "doc_sov_1",
      confirmEntityId: "doc_sov_1",
      vacuum: true,
    });

    expect(res.removedFilesCount).toBe(1);
    expect(res.purgedAiLogsCount).toBe(1);
    expect(res.vacuumed).toBe(true);
    expect(fs.existsSync(rawFileAbs)).toBe(false);

    const db = getDb();
    expect(
      db.select().from(schema.documents).where(eq(schema.documents.id, "doc_sov_1")).all()
    ).toHaveLength(0);
    expect(
      db
        .select()
        .from(schema.aiRequestLogs)
        .where(eq(schema.aiRequestLogs.scopeId, "doc_sov_1"))
        .all()
    ).toHaveLength(0);

    const ftsHits = getSqlite()
      .prepare(`SELECT rowid FROM document_chunks_fts WHERE document_chunks_fts MATCH 'outlive'`)
      .all();
    expect(ftsHits).toHaveLength(0);

    const auditRows = db.select().from(schema.dataPurgeLogs).all();
    expect(auditRows).toHaveLength(1);
    expect(auditRows[0].entityIdHash).toBe(res.entityIdHash);
    expect(auditRows[0].entityIdHash).not.toContain("doc_sov_1");
  });
});
