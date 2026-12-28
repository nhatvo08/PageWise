import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getDb, getSqlite, resetDbForTests, schema } from "../../src/db";
import { buildBatchCardsFromHighlights } from "../../src/lib/learning/highlight-to-card";
import { createInitialFsrsState } from "../../src/lib/learning/fsrs";
import { compileHighlightsToNote } from "../../src/features/notes/server";
import {
  generateOfflineQuiz,
  gradeQuizAttempt,
  submitSelfGradeAttempt,
} from "../../src/features/quiz/server";
import { generateDeterministicSummary } from "../../src/features/mindmap/server";
import {
  createConceptEdge,
  createManualConcept,
} from "../../src/features/concepts/server";
import {
  buildStudySignalsContext,
  STUDY_SIGNALS_MAX_CHARS,
} from "../../src/lib/ai/study-signals-context";
import { unifiedOfflineSearch } from "../../src/lib/ai/retrieval";
import { clampScore, type EvalGate, type EvalMetric, type EvalSuite } from "../core";

function p95(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
}

export const studyCoreOfflineSuite: EvalSuite = {
  id: "study-core-offline",
  name: "Deterministic 0-AI Study Core & Two-Way Flywheel Gates",
  pillar: "ai_quality",
  minTier: "quick",
  description:
    "Verifies the full 0-AI active learning loop (Capture -> Compile Note -> Offline Quiz -> Rubric Self-Grade -> Deterministic Mindmap -> Concept Graph -> Study Signals -> Unified Offline Search) and latency budgets.",

  async run() {
    const start = performance.now();
    const prevDataDir = process.env.PAGEWISE_DATA_DIR;
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-eval-study-core-"));
    process.env.PAGEWISE_DATA_DIR = tempDir;
    resetDbForTests();

    try {
      const db = getDb();
      const sqlite = getSqlite();
      const now = Date.now();
      const docId = "doc_eval_0ai";

      db.insert(schema.documents)
        .values({
          id: docId,
          title: "Operating Systems Core",
          author: "Eval Fixture",
          fileType: "md",
          fileName: "os.md",
          filePath: "os.md",
          fileSize: 1024,
          totalUnits: 2,
          tocJson: JSON.stringify([
            { title: "1. Processes & Threads", unitIndex: 1, level: 1 },
            { title: "2. Virtual Memory", unitIndex: 2, level: 1 },
          ]),
          renderedJson: "[]",
          createdAt: now,
          lastOpenedAt: now,
        })
        .run();

      const res1 = sqlite
        .prepare(
          `INSERT INTO document_chunks (document_id, chunk_index, unit_index, unit_label, heading, content)
           VALUES (?, 0, 1, 'Unit 1', 'Processes & Threads', ?)`
        )
        .run(
          docId,
          "Virtual Memory maps virtual addresses to physical frames via page tables and TLB."
        );
      sqlite
        .prepare(`INSERT INTO document_chunks_fts (rowid, heading, content) VALUES (?, ?, ?)`)
        .run(
          res1.lastInsertRowid,
          "Processes & Threads",
          "Virtual Memory maps virtual addresses to physical frames via page tables and TLB."
        );

      const hlFixtures = [
        {
          id: "hl_1",
          documentId: docId,
          color: "blue",
          selectedText: "TLB: Translation Lookaside Buffer caches recent virtual-to-physical page translations.",
          note: "Hardware cache",
          unitIndex: 2,
          unitLabel: "Unit 2",
          locatorJson: "{}",
          createdAt: now,
          updatedAt: now,
        },
        {
          id: "hl_2",
          documentId: docId,
          color: "pink",
          selectedText: "Thrashing happens when excessive paging consumes most CPU time.",
          note: "Need clearer working-set example",
          unitIndex: 2,
          unitLabel: "Unit 2",
          locatorJson: "{}",
          createdAt: now + 1,
          updatedAt: now + 1,
        },
        {
          id: "hl_3",
          documentId: docId,
          color: "purple",
          selectedText: "Deadlock requires Mutual Exclusion, Hold and Wait, No Preemption, and Circular Wait.",
          note: "Exam favorite",
          unitIndex: 1,
          unitLabel: "Unit 1",
          locatorJson: "{}",
          createdAt: now + 2,
          updatedAt: now + 2,
        },
      ];
      db.insert(schema.highlights).values(hlFixtures).run();

      // 1. Capture batch cards from highlights
      const { cards } = buildBatchCardsFromHighlights(
        hlFixtures.map((h) => ({
          id: h.id,
          color: h.color as "blue" | "pink" | "purple",
          selectedText: h.selectedText,
          note: h.note,
          unitIndex: h.unitIndex,
          unitLabel: h.unitLabel,
        }))
      );
      const fsrs = createInitialFsrsState(new Date(now));
      for (let i = 0; i < cards.length; i++) {
        db.insert(schema.flashcards)
          .values({
            id: `eval_card_${i}`,
            documentId: docId,
            highlightId: cards[i].highlightId ?? null,
            front: cards[i].front,
            back: cards[i].back,
            cardType: cards[i].cardType,
            unitIndex: cards[i].unitIndex ?? 1,
            unitLabel: cards[i].unitLabel ?? "Unit 1",
            ...fsrs,
            lapses: i === 0 ? 3 : 0,
            isLeech: i === 0 ? 1 : 0,
            createdAt: now + i,
          })
          .run();
      }
      const captureOk = cards.length === 3;

      // 2. Compile highlight note
      const compiled = compileHighlightsToNote({
        documentId: docId,
        groupBy: "semantic_role",
        locale: "en",
        saveNote: true,
      });
      const compileOk = Boolean(compiled.note && compiled.highlightCount === 3);

      // 3. Concept graph
      const c1 = createManualConcept({
        documentId: docId,
        title: "Virtual Memory",
        shortDefinition: "Abstraction decoupling logical address space from physical RAM.",
        unitIndex: 2,
      });
      const c2 = createManualConcept({
        documentId: docId,
        title: "TLB",
        shortDefinition: "Associative hardware cache for page table entries.",
        unitIndex: 2,
      });
      const edge = createConceptEdge({
        sourceConceptId: c1.id,
        targetConceptId: c2.id,
        relationType: "prerequisite",
        weight: 1,
        rationale: "Understand paging before TLB.",
      });
      const conceptOk = Boolean(edge.id);

      // 4. Offline quiz + Rubric self-grade (timed)
      const genTimes: number[] = [];
      let quizOk = false;
      for (let i = 0; i < 5; i++) {
        const t0 = performance.now();
        const quiz = generateOfflineQuiz({
          documentId: docId,
          scope: "book",
          sources: ["flashcards", "highlights", "concepts"],
          count: 5,
          quizType: "mixed",
          locale: "en",
        });
        genTimes.push(performance.now() - t0);
        if (i === 0) {
          const answers: Record<string, string> = {};
          for (const q of quiz.questions) answers[q.id] = q.correctAnswer;
          const attempt = await gradeQuizAttempt({ quizId: quiz.id, answers, locale: "en" });
          const openPending = attempt.results.find((r) => r.gradingStatus === "self_grade_pending");
          if (openPending) {
            const selfGraded = submitSelfGradeAttempt({
              action: "submit_self_grade",
              quizId: quiz.id,
              attemptId: attempt.id,
              grades: { [openPending.questionId]: 1 },
              locale: "en",
            });
            quizOk =
              quiz.sourceType === "deterministic" &&
              selfGraded.results.every((r) => r.gradingStatus === "graded");
          } else {
            quizOk = quiz.sourceType === "deterministic" && attempt.results.length > 0;
          }
        }
      }

      // 5. Deterministic Mindmap (timed)
      let mindmapOk = false;
      for (let i = 0; i < 5; i++) {
        const t0 = performance.now();
        const { summary } = generateDeterministicSummary({
          documentId: docId,
          scope: "book",
          format: "study_guide",
          unitIndex: 1,
          locale: "en",
        });
        genTimes.push(performance.now() - t0);
        if (i === 0) {
          mindmapOk =
            summary.sourceType === "deterministic" &&
            summary.mermaidCode.trim().startsWith("mindmap") &&
            summary.summaryMarkdown.length > 40;
        }
      }

      // 6. Study Signals Bridge
      const signalsBlock = buildStudySignalsContext({
        documentId: docId,
        currentUnit: 2,
        locale: "en",
        ignoreSetting: true,
      });
      const signalsOk =
        signalsBlock.length > 0 &&
        signalsBlock.length <= STUDY_SIGNALS_MAX_CHARS &&
        signalsBlock.includes("Thrashing");

      // 7. Unified Offline Search (timed)
      const searchTimes: number[] = [];
      let searchOk = false;
      for (let i = 0; i < 10; i++) {
        const res = unifiedOfflineSearch({ query: "TLB", limit: 15 });
        searchTimes.push(res.elapsedMs);
        if (i === 0) {
          searchOk = res.hits.length >= 3;
        }
      }

      const searchP95 = Number(p95(searchTimes).toFixed(2));
      const genP95 = Number(p95(genTimes).toFixed(2));
      const allLoopPassed =
        captureOk && compileOk && conceptOk && quizOk && mindmapOk && signalsOk && searchOk;

      const gates: EvalGate[] = [
        {
          id: "study_core.offline_loop",
          label: "Full 0-AI Study Core Loop (Capture -> Quiz -> Mindmap -> Signals -> Search)",
          passed: allLoopPassed,
          severity: "hard",
          details: `capture=${captureOk}, compile=${compileOk}, concept=${conceptOk}, quiz=${quizOk}, mindmap=${mindmapOk}, signals=${signalsOk}, search=${searchOk}`,
        },
        {
          id: "study_core.unified_search_latency",
          label: "Unified Offline Search p95 <= 50ms",
          passed: searchP95 <= 50,
          severity: "hard",
          details: `p95=${searchP95}ms`,
        },
        {
          id: "study_core.deterministic_gen_latency",
          label: "Offline Quiz & Mindmap Generation p95 <= 80ms",
          passed: genP95 <= 80,
          severity: "hard",
          details: `p95=${genP95}ms`,
        },
      ];

      const metrics: EvalMetric[] = [
        {
          id: "study_core.offline_pass_rate",
          label: "0-AI Study Core Loop Pass Rate",
          value: allLoopPassed ? 1 : 0,
          unit: "ratio",
          direction: "higher",
          target: "1.00",
        },
        {
          id: "study_core.unified_search_p95_ms",
          label: "Unified Offline Search p95 Latency",
          value: searchP95,
          unit: "ms",
          direction: "lower",
          target: "<= 50ms",
        },
        {
          id: "study_core.deterministic_gen_p95_ms",
          label: "Deterministic Quiz & Mindmap p95 Latency",
          value: genP95,
          unit: "ms",
          direction: "lower",
          target: "<= 80ms",
        },
      ];

      const passed = gates.every((g) => g.passed);
      return {
        suiteId: "study-core-offline",
        name: "Deterministic 0-AI Study Core & Two-Way Flywheel Gates",
        pillar: "ai_quality",
        minTier: "quick",
        status: passed ? "pass" : "fail",
        durationMs: Math.round(performance.now() - start),
        score: clampScore(passed ? 100 : 0),
        gates,
        metrics,
      };
    } finally {
      resetDbForTests();
      if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
      else process.env.PAGEWISE_DATA_DIR = prevDataDir;
      if (fs.existsSync(tempDir)) {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    }
  },
};
