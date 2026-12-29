import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import { createNote, getNoteById, updateNote } from "@/features/notes/server";
import {
  exportOpenKnowledgeBundle,
  verifyOpenKnowledgeBundle,
} from "@/features/sovereignty/server";
import {
  createKnowledgeClaim,
  createKnowledgeEdge,
  createManualNoteSnapshot,
  ensureMemoryExporterRegistered,
  getMemoryOverview,
  listBeliefEvolutionTimeline,
  listNoteRevisions,
  restoreNoteRevision,
  reviseKnowledgeClaim,
  upsertAcquisitionContext,
} from "@/features/memory/server";

let prevDataDir: string | undefined;
let tempDataDir = "";
let tempBundleDir = "";

beforeEach(() => {
  prevDataDir = process.env.PAGEWISE_DATA_DIR;
  tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-mem-data-"));
  tempBundleDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-mem-bundle-"));
  process.env.PAGEWISE_DATA_DIR = tempDataDir;
  resetDbForTests();
});

afterEach(() => {
  resetDbForTests();
  if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
  else process.env.PAGEWISE_DATA_DIR = prevDataDir;
  fs.rmSync(tempDataDir, { recursive: true, force: true });
  fs.rmSync(tempBundleDir, { recursive: true, force: true });
});

function seedDocAndConcept() {
  const db = getDb();
  const now = Date.now();
  db.insert(schema.documents)
    .values({
      id: "doc_mem_1",
      title: "Designing Data-Intensive Applications",
      fileType: "md",
      fileName: "ddia.md",
      filePath: "ddia.md",
      fileSize: 120,
      totalUnits: 1,
      createdAt: now,
      lastOpenedAt: now,
    })
    .run();
  db.insert(schema.concepts)
    .values({
      id: "concept_mem_1",
      documentId: "doc_mem_1",
      slug: "linearizability",
      title: "Linearizability",
      shortDefinition: "Strongest single-object consistency guarantee.",
      createdAt: now,
      updatedAt: now,
    })
    .run();
}

describe("Pillar 1 — Personal Intellectual Memory", () => {
  it("records personal claims and appends immutable belief evolution & self-corrections", () => {
    seedDocAndConcept();

    const claim = createKnowledgeClaim({
      statement: "Eventual consistency is always faster and safer than linearizability.",
      stance: "believe",
      confidence: 0.85,
      domainTag: "distributed-systems",
      originDocumentId: "doc_mem_1",
      conceptId: "concept_mem_1",
      sourceExcerpt: "Chapter 9 discussion on linearizability latency.",
      provenanceOrigin: "human",
      privacyMode: "standard",
    });
    expect(claim.revisionCount).toBe(0);

    const corrected = reviseKnowledgeClaim(claim.id, {
      statement:
        "Linearizability is required for leader election and uniqueness constraints despite higher latency.",
      stance: "believe",
      confidence: 0.9,
      changeType: "correction",
      changeReason:
        "Realized split-brain locks break under eventual consistency without consensus.",
      triggerEvidenceRef: "DDIA Ch. 9",
    });

    expect(corrected.claim.revisionCount).toBe(1);
    expect(corrected.revision.changeType).toBe("correction");
    expect(corrected.revision.previousStatement).toContain("always faster");
    expect(corrected.revision.newStatement).toContain("leader election");

    const timeline = listBeliefEvolutionTimeline({ claimId: claim.id });
    expect(timeline).toHaveLength(1);
    expect(timeline[0].changeReason).toContain("split-brain");
  });

  it("captures note revision snapshots on edits and restores reversibly", () => {
    const note = createNote({
      documentId: null,
      folderId: null,
      dailyDate: null,
      title: "Architecture Draft",
      content: "Version 1: monolith only.",
      category: "key_idea",
      tags: ["arch"],
      aliases: [],
      properties: {},
      unitIndex: null,
      unitLabel: "",
      isPinned: false,
      sourceType: "manual",
    });

    // Edit note -> automatic revision of Version 1 captured
    updateNote(note.id, {
      content: "Version 2: modular feature-first with plugin sockets.",
    });

    const revsAfterEdit = listNoteRevisions(note.id);
    expect(revsAfterEdit.length).toBeGreaterThanOrEqual(1);
    expect(revsAfterEdit[0].content).toBe("Version 1: monolith only.");

    // Manual checkpoint of Version 2
    const snap = createManualNoteSnapshot(note.id, "Before experiment");
    expect(snap.content).toContain("Version 2");

    // Restore back to Version 1 -> Version 2 is safely snapshotted before restoring
    const restored = restoreNoteRevision(note.id, revsAfterEdit[0].id);
    expect(restored.content).toBe("Version 1: monolith only.");
    expect(getNoteById(note.id).content).toBe("Version 1: monolith only.");

    const revsAfterRestore = listNoteRevisions(note.id);
    expect(revsAfterRestore.some((r) => r.triggerType === "restore")).toBe(true);
  });

  it("tracks acquisition contexts, unified epistemic edges, and exports via pwkb-v1 plugin", () => {
    seedDocAndConcept();
    ensureMemoryExporterRegistered();

    const ctx = upsertAcquisitionContext({
      entityType: "document",
      entityId: "doc_mem_1",
      projectOrGoal: "Design local-first sync engine",
      guidingQuestion: "How do we guarantee zero data loss on offline edits?",
      readingIntent: "solve_problem",
      mentalStateNote: "Skeptical of CRDT complexity",
    });
    expect(ctx.projectOrGoal).toBe("Design local-first sync engine");

    // Upsert updates existing context rather than duplicating
    const updatedCtx = upsertAcquisitionContext({
      entityType: "document",
      entityId: "doc_mem_1",
      projectOrGoal: "Design local-first sync engine v2",
      guidingQuestion: "How do we guarantee zero data loss on offline edits?",
      readingIntent: "deep_synthesis",
      mentalStateNote: "",
    });
    expect(updatedCtx.id).toBe(ctx.id);

    const claimA = createKnowledgeClaim({
      statement: "SQLite + Open Bundle beats pure CRDT for single-user 20-year PKM.",
      stance: "believe",
      confidence: 0.8,
      domainTag: "pkm",
      originDocumentId: "doc_mem_1",
      acquisitionContextId: ctx.id,
      sourceExcerpt: "",
      provenanceOrigin: "human",
      privacyMode: "standard",
    });
    const claimB = createKnowledgeClaim({
      statement: "Multi-device real-time editing eventually needs conflict-free merging.",
      stance: "tentative",
      confidence: 0.7,
      domainTag: "pkm",
      sourceExcerpt: "",
      provenanceOrigin: "human",
      privacyMode: "standard",
    });

    const edge = createKnowledgeEdge({
      sourceType: "claim",
      sourceId: claimB.id,
      targetType: "claim",
      targetId: claimA.id,
      relationType: "contradicts",
      rationale: "Tension between single-user simplicity and multi-device sync.",
      provenanceOrigin: "human",
    });
    expect(edge.relationType).toBe("contradicts");

    const overview = getMemoryOverview();
    expect(overview.stats.totalClaims).toBe(2);
    expect(overview.stats.contradictionsCount).toBe(1);
    expect(overview.stats.totalContexts).toBe(1);

    // Export pwkb-v1 bundle and verify Personal Intellectual Memory extension files!
    const outDir = path.join(tempBundleDir, "pwkb-with-memory");
    const exported = exportOpenKnowledgeBundle({ targetDir: outDir });
    expect(exported.manifest.itemCounts.extensionFiles).toBeGreaterThanOrEqual(5);

    const memDir = path.join(outDir, "extensions", "personal-intellectual-memory");
    expect(fs.existsSync(path.join(memDir, "claims.json"))).toBe(true);
    expect(fs.existsSync(path.join(memDir, "belief-evolution.jsonl"))).toBe(true);
    expect(fs.existsSync(path.join(memDir, "acquisition-contexts.json"))).toBe(true);
    expect(fs.existsSync(path.join(memDir, "knowledge-edges.json"))).toBe(true);
    expect(fs.existsSync(path.join(memDir, "note-revisions.jsonl"))).toBe(true);

    const verify = verifyOpenKnowledgeBundle(outDir);
    expect(verify.valid).toBe(true);
  });
});
