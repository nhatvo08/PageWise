import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getDb, getUploadsDir, resetDbForTests, schema } from "../../src/db";
import { resolveAiTaskRuntime } from "../../src/features/settings/server";
import {
  cascadePurgeEntity,
  exportOpenKnowledgeBundle,
  importOpenKnowledgeBundle,
  updateEntityPrivacyOrProvenance,
  verifyOpenKnowledgeBundle,
} from "../../src/features/sovereignty/server";
import { clampScore, type EvalGate, type EvalMetric, type EvalSuite } from "../core";

export const sovereigntySuite: EvalSuite = {
  id: "sovereignty",
  name: "Knowledge Sovereignty (pwkb-v1, Local-Only Guard & Cascade Purge)",
  pillar: "integrity",
  minTier: "quick",
  description:
    "Verifies 20-year open bundle export/verify/tamper-detect/import round-trip, Local-Only Cloud AI egress block, and complete Cascade Purge.",

  async run() {
    const start = performance.now();
    const prevDataDir = process.env.PAGEWISE_DATA_DIR;
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-eval-sov-"));
    const bundleDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-eval-pwkb-"));
    process.env.PAGEWISE_DATA_DIR = tempDir;
    resetDbForTests();

    const gates: EvalGate[] = [];
    const metrics: EvalMetric[] = [];

    try {
      const db = getDb();
      const now = Date.now();
      fs.writeFileSync(
        path.join(getUploadsDir(), "eval_doc.md"),
        "# Sovereignty Eval\nLocal-first knowledge endures.\n",
        "utf8"
      );
      db.insert(schema.documents)
        .values({
          id: "doc_eval_sov",
          title: "Sovereignty Eval",
          fileType: "md",
          fileName: "eval_doc.md",
          filePath: "eval_doc.md",
          fileSize: 50,
          totalUnits: 1,
          privacyMode: "local_only",
          createdAt: now,
          lastOpenedAt: now,
        })
        .run();
      db.insert(schema.notes)
        .values({
          id: "note_eval_sov",
          documentId: "doc_eval_sov",
          title: "Eval Note",
          content: "Verified thought",
          sourceType: "ai_chat",
          provenanceOrigin: "ai_inferred",
          createdAt: now,
          updatedAt: now,
        })
        .run();
      db.insert(schema.aiProviders)
        .values({
          id: "prov_eval_cloud",
          name: "Cloud Provider",
          providerType: "openai",
          baseUrl: "https://api.openai.com/v1",
          model: "gpt-4o-mini",
          isDefaultChat: 1,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      // 1. Local-Only Guard blocks Cloud AI
      let cloudBlocked = false;
      try {
        resolveAiTaskRuntime("readerChat", { documentId: "doc_eval_sov", locale: "en" });
      } catch (err) {
        cloudBlocked = err instanceof Error && /Local-Only/i.test(err.message);
      }
      gates.push({
        id: "sovereignty.local_only_blocks_cloud",
        label: "Local-Only privacy guard blocks Cloud AI",
        passed: cloudBlocked,
        severity: "hard",
        details: cloudBlocked ? "Blocked with 403" : "Cloud provider was not blocked",
      });

      // 2. Provenance verification upgrade
      const upgraded = updateEntityPrivacyOrProvenance({
        entityType: "note",
        entityId: "note_eval_sov",
        verifyProvenance: true,
      });
      const provenanceOk = upgraded.provenanceOrigin === "ai_verified_by_human";
      gates.push({
        id: "sovereignty.provenance_verify",
        label: "Provenance upgrades ai_inferred to ai_verified_by_human",
        passed: provenanceOk,
        severity: "hard",
      });

      // 3. Open Knowledge Bundle round-trip + tamper detection
      const exportPath = path.join(bundleDir, "pwkb");
      const exported = exportOpenKnowledgeBundle({ targetDir: exportPath });
      const verified = verifyOpenKnowledgeBundle(exportPath);

      const freshDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-eval-sov-import-"));
      let importOk = false;
      try {
        process.env.PAGEWISE_DATA_DIR = freshDir;
        resetDbForTests();
        const imp = importOpenKnowledgeBundle({ targetDir: exportPath, dryRun: false });
        importOk = imp.wouldImport.documents === 1 && imp.wouldImport.notes === 1;
      } finally {
        resetDbForTests();
        process.env.PAGEWISE_DATA_DIR = tempDir;
        fs.rmSync(freshDir, { recursive: true, force: true });
      }

      fs.appendFileSync(path.join(exportPath, "SCHEMA.md"), " ");
      const tampered = verifyOpenKnowledgeBundle(exportPath);

      const roundTripOk =
        verified.valid &&
        importOk &&
        !tampered.valid &&
        tampered.corruptedFiles.includes("SCHEMA.md");
      gates.push({
        id: "sovereignty.pwkb_roundtrip_and_tamper",
        label: "pwkb-v1 export, SHA-256 verify, import & tamper detection",
        passed: roundTripOk,
        severity: "hard",
        details: `${exported.fileCount} files exported`,
      });

      // 4. Cascade Purge erases DB row + disk file cleanly
      const purged = cascadePurgeEntity({
        entityType: "document",
        entityId: "doc_eval_sov",
        confirmEntityId: "doc_eval_sov",
        vacuum: false,
      });
      const purgeOk =
        purged.removedFilesCount === 1 &&
        !fs.existsSync(path.join(getUploadsDir(), "eval_doc.md"));
      gates.push({
        id: "sovereignty.cascade_purge",
        label: "Cascade Purge removes DB row and raw upload file",
        passed: purgeOk,
        severity: "hard",
      });

      const passedCount = gates.filter((g) => g.passed).length;
      const passRate = gates.length > 0 ? passedCount / gates.length : 0;
      metrics.push({
        id: "sovereignty.gate_pass_rate",
        label: "Sovereignty Gate Pass Rate",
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
