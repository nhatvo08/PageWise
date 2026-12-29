import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resetDbForTests } from "../../src/db";
import { createNote, getNoteById, updateNote } from "../../src/features/notes/server";
import {
  exportOpenKnowledgeBundle,
  verifyOpenKnowledgeBundle,
} from "../../src/features/sovereignty/server";
import {
  createKnowledgeClaim,
  createKnowledgeEdge,
  ensureMemoryExporterRegistered,
  listBeliefEvolutionTimeline,
  listNoteRevisions,
  restoreNoteRevision,
  reviseKnowledgeClaim,
  upsertAcquisitionContext,
} from "../../src/features/memory/server";
import { clampScore, type EvalGate, type EvalMetric, type EvalSuite } from "../core";

export const memorySuite: EvalSuite = {
  id: "memory",
  name: "Personal Intellectual Memory (Claims, Revisions, Contexts & pwkb-v1 Plugin)",
  pillar: "integrity",
  minTier: "quick",
  description:
    "Verifies immutable belief evolution & self-correction tracking, reversible note revisions, unified epistemic edges, acquisition contexts, and pwkb-v1 plugin export.",

  async run() {
    const start = performance.now();
    const prevDataDir = process.env.PAGEWISE_DATA_DIR;
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-eval-mem-"));
    const bundleDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-eval-mem-pwkb-"));
    process.env.PAGEWISE_DATA_DIR = tempDir;
    resetDbForTests();

    const gates: EvalGate[] = [];
    const metrics: EvalMetric[] = [];

    try {
      // 1. Claims & append-only belief correction
      const c1 = createKnowledgeClaim({
        statement: "Initial hypothesis A",
        stance: "tentative",
        confidence: 0.6,
        domainTag: "eval",
        sourceExcerpt: "",
        provenanceOrigin: "human",
        privacyMode: "standard",
      });
      const rev = reviseKnowledgeClaim(c1.id, {
        statement: "Corrected thesis A'",
        stance: "believe",
        confidence: 0.85,
        changeType: "correction",
        changeReason: "Counter-example disproved initial assumption",
        triggerEvidenceRef: "eval-ref",
      });
      const timeline = listBeliefEvolutionTimeline({ claimId: c1.id });
      const claimRevOk =
        rev.claim.revisionCount === 1 &&
        timeline.length === 1 &&
        timeline[0].changeType === "correction";
      gates.push({
        id: "memory.claim_belief_evolution",
        label: "Personal claims preserve append-only belief correction timeline",
        passed: claimRevOk,
        severity: "hard",
      });

      // 2. Reversible note revision capture & restore
      const note = createNote({
        documentId: null,
        folderId: null,
        dailyDate: null,
        title: "Eval Note",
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
      updateNote(note.id, { content: "Edited body" });
      const revs = listNoteRevisions(note.id);
      const restored =
        revs.length > 0 ? restoreNoteRevision(note.id, revs[0].id) : null;
      const noteRevOk =
        restored !== null && getNoteById(note.id).content === "Original body";
      gates.push({
        id: "memory.note_revision_restore",
        label: "Note edits capture automatic revisions and restore reversibly",
        passed: noteRevOk,
        severity: "hard",
      });

      // 3. Acquisition context + epistemic edge + pwkb-v1 plugin export
      const ctx = upsertAcquisitionContext({
        entityType: "note",
        entityId: note.id,
        projectOrGoal: "Eval Goal",
        guidingQuestion: "Does memory persist cleanly?",
        readingIntent: "verify_claim",
        mentalStateNote: "",
      });
      const edge = createKnowledgeEdge({
        sourceType: "note",
        sourceId: note.id,
        targetType: "claim",
        targetId: c1.id,
        relationType: "supports",
        rationale: "Grounded note",
        provenanceOrigin: "human",
      });

      ensureMemoryExporterRegistered();
      const outPath = path.join(bundleDir, "pwkb");
      const exported = exportOpenKnowledgeBundle({ targetDir: outPath });
      const verified = verifyOpenKnowledgeBundle(outPath);
      const pluginOk =
        Boolean(ctx.id && edge.id) &&
        verified.valid &&
        exported.manifest.itemCounts.extensionFiles >= 5 &&
        fs.existsSync(
          path.join(
            outPath,
            "extensions",
            "personal-intellectual-memory",
            "belief-evolution.jsonl"
          )
        );
      gates.push({
        id: "memory.pwkb_plugin_export",
        label: "Memory domain exports via sovereigntyExporterRegistry & verifies SHA-256",
        passed: pluginOk,
        severity: "hard",
      });

      const passedCount = gates.filter((g) => g.passed).length;
      const passRate = gates.length > 0 ? passedCount / gates.length : 0;
      metrics.push({
        id: "memory.gate_pass_rate",
        label: "Personal Memory Gate Pass Rate",
        value: Number(passRate.toFixed(3)),
        unit: "ratio",
        direction: "higher",
        warnDelta: 0.01,
        failDelta: 0.01,
      });

      return {
        suiteId: this.id,
        name: this.name,
        pillar: this.pillar,
        minTier: this.minTier,
        status: passedCount === gates.length ? "pass" : "fail",
        score: clampScore(passRate * 100),
        durationMs: Math.round(performance.now() - start),
        gates,
        metrics,
      };
    } finally {
      resetDbForTests();
      if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
      else process.env.PAGEWISE_DATA_DIR = prevDataDir;
      fs.rmSync(tempDir, { recursive: true, force: true });
      fs.rmSync(bundleDir, { recursive: true, force: true });
    }
  },
};
