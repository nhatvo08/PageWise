import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getSqlite, resetDbForTests } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { extractJsonPayload } from "@/lib/ai/json-repair";
import { sanitizeMermaidDiagram } from "@/lib/ai/mermaid-repair";
import { auditOfficeArtifact } from "../../src/features/artifacts/office-qa";
import { evaluateRagCases } from "../../tests/evals/rag-eval";
import { EVAL_BUDGETS } from "../config";
import {
  clampScore,
  roundNum,
  type EvalGate,
  type EvalMetric,
  type EvalSuite,
} from "../core";
import {
  JSON_REPAIR_GOLDEN_CASES,
  MERMAID_SANITIZE_GOLDEN_CASES,
  OFFICE_QA_GOLDEN_CASES,
} from "../datasets/office-golden";
import { RAG_GOLDEN_LESSONS, RAG_GOLDEN_QUERIES } from "../datasets/rag-golden";

export const aiQualityOfflineSuite: EvalSuite = {
  id: "ai-quality-offline",
  name: "AI, RAG & Artifact Deterministic Eval",
  pillar: "ai_quality",
  minTier: "quick",
  description:
    "Offline bilingual RAG benchmark (Recall@5, MRR, Grounded Anchor, Negative Abstention), structured JSON repair, Mermaid sanitization, and Office QA audit.",

  async run() {
    const start = performance.now();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-eval-ai-"));
    const prevDataDir = process.env.PAGEWISE_DATA_DIR;

    try {
      // 1. Isolated SQLite + bilingual RAG golden benchmark
      resetDbForTests();
      process.env.PAGEWISE_DATA_DIR = tmpDir;
      getSqlite();

      const markdown =
        "# PageWise Bilingual Study Handbook\n\n" +
        RAG_GOLDEN_LESSONS.map((l, idx) => `## Unit ${idx + 1}: ${l.title}\n\n${l.body}`).join(
          "\n\n"
        );

      const doc = await ingestDocument({
        fileName: "rag-golden-handbook.md",
        buffer: Buffer.from(markdown, "utf8"),
      });

      const rows = getSqlite()
        .prepare(
          "SELECT content, unit_index FROM document_chunks WHERE document_id = ?"
        )
        .all(doc.id) as Array<{ content: string; unit_index: number }>;

      const unitByLesson = RAG_GOLDEN_LESSONS.map((lesson) => {
        const match = rows.find((r) => r.content.includes(lesson.body.slice(0, 32)));
        return match ? match.unit_index : -1;
      });

      const positiveQueries = RAG_GOLDEN_QUERIES.filter(
        (q) => q.expectedLessonIndex !== null
      );
      const negativeQueries = RAG_GOLDEN_QUERIES.filter(
        (q) => q.expectedLessonIndex === null
      );

      const posSummary = evaluateRagCases(
        positiveQueries.map((q) => ({
          id: q.id,
          documentId: doc.id,
          query: q.query,
          expectedUnitIndexes: [unitByLesson[q.expectedLessonIndex!]],
          expectedSubstring: q.expectedSubstring,
        }))
      );

      const negSummary = evaluateRagCases(
        negativeQueries.map((q) => ({
          id: q.id,
          documentId: doc.id,
          query: q.query,
          expectedUnitIndexes: [],
        }))
      );

      const negAbstained = negSummary.perCase.filter(
        (c) => c.topUnits.length === 0 && !c.groundedAnchorHit
      ).length;
      const negAbstentionRate =
        negativeQueries.length > 0
          ? roundNum(negAbstained / negativeQueries.length, 4)
          : 1;

      // 2. Structured JSON repair benchmark
      let jsonPassed = 0;
      const jsonFailures: string[] = [];
      for (const tc of JSON_REPAIR_GOLDEN_CASES) {
        const extracted = extractJsonPayload(tc.raw, tc.expectedType);
        let ok = false;
        if (extracted) {
          try {
            ok = tc.validate(JSON.parse(extracted));
          } catch {
            ok = false;
          }
        }
        if (ok) jsonPassed += 1;
        else jsonFailures.push(tc.id);
      }
      const jsonPassRate = roundNum(
        jsonPassed / JSON_REPAIR_GOLDEN_CASES.length,
        4
      );

      // 3. Mermaid sanitization benchmark
      let mermaidPassed = 0;
      const mermaidFailures: string[] = [];
      for (const tc of MERMAID_SANITIZE_GOLDEN_CASES) {
        const out = sanitizeMermaidDiagram(tc.raw, tc.fallbackTitle);
        const ok =
          tc.mustContain.every((s) => out.includes(s)) &&
          tc.mustNotContain.every((s) => !out.includes(s));
        if (ok) mermaidPassed += 1;
        else mermaidFailures.push(tc.id);
      }
      const mermaidPassRate = roundNum(
        mermaidPassed / MERMAID_SANITIZE_GOLDEN_CASES.length,
        4
      );

      // 4. Office QA precision & recall benchmark
      let officePassed = 0;
      const officeFailures: string[] = [];
      for (const tc of OFFICE_QA_GOLDEN_CASES) {
        const report = auditOfficeArtifact(tc.language, tc.content);
        const matchesExpectation =
          report !== undefined &&
          report.ok === tc.expectOk &&
          (!tc.expectedErrorCode ||
            report.issues.some((i) => i.code === tc.expectedErrorCode));
        if (matchesExpectation) officePassed += 1;
        else officeFailures.push(tc.id);
      }
      const officePassRate = roundNum(
        officePassed / OFFICE_QA_GOLDEN_CASES.length,
        4
      );

      const gates: EvalGate[] = [
        {
          id: "ai.rag.recall_at_5",
          label: `RAG Recall@5 >= ${EVAL_BUDGETS.aiQuality.minRagRecallAt5}`,
          passed: posSummary.recallAt5 >= EVAL_BUDGETS.aiQuality.minRagRecallAt5,
          severity: "hard",
          details: `${posSummary.recallAt5} across ${posSummary.totalCases} bilingual queries`,
        },
        {
          id: "ai.rag.mrr",
          label: `RAG MRR >= ${EVAL_BUDGETS.aiQuality.minRagMrr}`,
          passed: posSummary.mrr >= EVAL_BUDGETS.aiQuality.minRagMrr,
          severity: "hard",
          details: `${posSummary.mrr}`,
        },
        {
          id: "ai.rag.grounded_anchor",
          label: `RAG Grounded Citation Anchor >= ${EVAL_BUDGETS.aiQuality.minRagGroundedAnchorRate}`,
          passed:
            posSummary.groundedAnchorHitRate >=
            EVAL_BUDGETS.aiQuality.minRagGroundedAnchorRate,
          severity: "hard",
          details: `${posSummary.groundedAnchorHitRate} (verbatim exists: ${posSummary.anchorExistsRate})`,
        },
        {
          id: "ai.rag.negative_abstention",
          label: "RAG out-of-corpus negative abstention = 1.0",
          passed: negAbstentionRate === 1,
          severity: "hard",
          details: `${negAbstained}/${negativeQueries.length} abstained`,
        },
        {
          id: "ai.json_repair",
          label: "Structured LLM JSON repair pass rate = 1.0",
          passed: jsonPassRate >= EVAL_BUDGETS.aiQuality.minJsonRepairPassRate,
          severity: "hard",
          details:
            jsonFailures.length === 0
              ? `${jsonPassed}/${JSON_REPAIR_GOLDEN_CASES.length} passed`
              : `Failed: ${jsonFailures.join(", ")}`,
        },
        {
          id: "ai.mermaid_sanitize",
          label: "Mermaid diagram sanitizer pass rate = 1.0",
          passed:
            mermaidPassRate >= EVAL_BUDGETS.aiQuality.minMermaidSanitizePassRate,
          severity: "hard",
          details:
            mermaidFailures.length === 0
              ? `${mermaidPassed}/${MERMAID_SANITIZE_GOLDEN_CASES.length} passed`
              : `Failed: ${mermaidFailures.join(", ")}`,
        },
        {
          id: "ai.office_qa",
          label: "Office QA audit (xlsx/pptx/docx) precision & recall = 1.0",
          passed: officePassRate >= EVAL_BUDGETS.aiQuality.minOfficeQaPassRate,
          severity: "hard",
          details:
            officeFailures.length === 0
              ? `${officePassed}/${OFFICE_QA_GOLDEN_CASES.length} passed`
              : `Failed: ${officeFailures.join(", ")}`,
        },
      ];

      const metrics: EvalMetric[] = [
        {
          id: "ai.rag.recall_at_5",
          label: "RAG Recall@5 (Bilingual)",
          value: posSummary.recallAt5,
          unit: "ratio",
          direction: "higher",
          deltaMode: "absolute",
          warnDelta: 0.02,
          failDelta: 0.05,
          target: `>=${EVAL_BUDGETS.aiQuality.minRagRecallAt5}`,
        },
        {
          id: "ai.rag.mrr",
          label: "RAG MRR (Bilingual)",
          value: posSummary.mrr,
          unit: "ratio",
          direction: "higher",
          deltaMode: "absolute",
          warnDelta: 0.02,
          failDelta: 0.05,
          target: `>=${EVAL_BUDGETS.aiQuality.minRagMrr}`,
        },
        {
          id: "ai.rag.grounded_anchor_rate",
          label: "RAG Grounded Citation Anchor Rate",
          value: posSummary.groundedAnchorHitRate,
          unit: "ratio",
          direction: "higher",
          deltaMode: "absolute",
          warnDelta: 0.02,
          failDelta: 0.05,
          target: `>=${EVAL_BUDGETS.aiQuality.minRagGroundedAnchorRate}`,
        },
        {
          id: "ai.rag.negative_abstention_rate",
          label: "RAG Negative Abstention Rate",
          value: negAbstentionRate,
          unit: "ratio",
          direction: "higher",
          failDelta: 0.01,
          target: "1.0",
        },
        {
          id: "ai.json_repair.pass_rate",
          label: "Structured JSON Repair Pass Rate",
          value: jsonPassRate,
          unit: "ratio",
          direction: "higher",
          failDelta: 0.01,
          target: "1.0",
        },
        {
          id: "ai.office_qa.pass_rate",
          label: "Office QA Audit Pass Rate",
          value: officePassRate,
          unit: "ratio",
          direction: "higher",
          failDelta: 0.01,
          target: "1.0",
        },
      ];

      const score = clampScore(
        posSummary.recallAt5 * 15 +
          posSummary.mrr * 15 +
          posSummary.groundedAnchorHitRate * 15 +
          negAbstentionRate * 10 +
          jsonPassRate * 15 +
          mermaidPassRate * 10 +
          officePassRate * 20
      );

      const allHardPassed = gates
        .filter((g) => g.severity === "hard")
        .every((g) => g.passed);

      return {
        suiteId: this.id,
        name: this.name,
        pillar: this.pillar,
        minTier: this.minTier,
        status: allHardPassed ? "pass" : "fail",
        durationMs: Math.round(performance.now() - start),
        score,
        metrics,
        gates,
      };
    } finally {
      resetDbForTests();
      if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
      else process.env.PAGEWISE_DATA_DIR = prevDataDir;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  },
};
