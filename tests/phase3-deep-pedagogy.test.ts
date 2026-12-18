import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import {
  formatClozeBack,
  formatClozeFront,
  hasClozeSyntax,
  isDuplicateCard,
} from "@/lib/learning/cloze";
import {
  gradeQuizAttempt,
  normalizeQuizQuestion,
} from "@/features/quiz/server";
import { buildChatSystemPrompt } from "@/features/chat/server";
import { buildOccludedMermaid } from "@/features/mindmap";

describe("Phase 3 — Deep Pedagogy Utilities (Cloze, Quiz Normalization, Socratic, Mindmap Occlusion)", () => {
  it("parses Cloze syntax safely with single colons and nested LaTeX braces", () => {
    const colonCloze = "Time complexity is {{c1::O(n): linear scan}} in the worst case.";
    expect(hasClozeSyntax(colonCloze)).toBe(true);
    expect(formatClozeFront(colonCloze)).toBe(
      "Time complexity is **[...]** in the worst case."
    );
    expect(formatClozeBack(colonCloze)).toBe(
      "Time complexity is **O(n): linear scan** in the worst case."
    );

    const latexCloze = "Compute {{c1::$\\frac{a}{b} + x_{i}^{2}$::algebraic term}} carefully.";
    expect(hasClozeSyntax(latexCloze)).toBe(true);
    expect(formatClozeFront(latexCloze)).toBe(
      "Compute **[... (algebraic term)]** carefully."
    );
    expect(formatClozeBack(latexCloze)).toBe(
      "Compute **$\\frac{a}{b} + x_{i}^{2}$** carefully."
    );

    // Ensure C++ :: syntax is not wiped during duplicate check
    expect(
      isDuplicateCard("Compare std::vector and std::deque memory layout", [
        "Compare std::map and std::unordered_map lookup complexity",
      ])
    ).toBe(false);
  });

  it("normalizes MCQ options, resolves letter-prefixed answers, preserves distractor explanations, and downgrades invalid MCQs", () => {
    const normalized = normalizeQuizQuestion(
      {
        type: "mcq",
        question: "Which property holds for AVL trees?",
        options: [
          "Height balance factor is in {-1, 0, 1}",
          "All leaves are at the same depth",
          "All leaves are at the same depth",
          "Only left rotations exist",
        ],
        correctAnswer: "A",
        optionExplanations: {
          "Height balance factor is in {-1, 0, 1}": "Definition of AVL balance invariant.",
          "All leaves are at the same depth": "That describes a perfect binary tree, not AVL.",
        },
        explanation: "AVL trees maintain balance factor within [-1, 1].",
      },
      0,
      2,
      "apply",
      "en",
      false
    );

    expect(normalized.type).toBe("mcq");
    expect(normalized.options).toHaveLength(3);
    expect(normalized.correctAnswer).toBe("Height balance factor is in {-1, 0, 1}");
    expect(normalized.optionExplanations?.["All leaves are at the same depth"]).toContain(
      "perfect binary tree"
    );

    const malformed = normalizeQuizQuestion(
      {
        type: "mcq",
        question: "Broken question missing options",
        options: ["Only one option"],
        correctAnswer: "Only one option",
      },
      1,
      1,
      "understand",
      "en"
    );
    expect(malformed.type).toBe("open");
  });

  it("builds 4-stage stateful Socratic prompt with rolling session memory", () => {
    const prompt = buildChatSystemPrompt({
      locale: "vi",
      docTitle: "Algorithms",
      docAuthor: "CLRS",
      mode: "socratic",
      learnerProfileBlock: "",
      masteryBlock: "",
      rollingSummaryBlock: "\n\nTÓM TẮT MẠCH HỘI THOẠI TRƯỚC ĐÓ TRONG PHIÊN NÀY:\nLearner confused greedy with DP.",
      tocBlock: "",
      contextBlock: "Dynamic programming uses optimal substructure.",
      selectionBlock: "",
      userNotesBlock: "",
    });
    expect(prompt).toContain("4 NHỊP SƯ PHẠM");
    expect(prompt).toContain("Learner confused greedy with DP");
  });

  it("occludes non-root Mindmap nodes for active recall self-testing and reveals selected nodes", () => {
    const diagram = `flowchart LR
  Root["Distributed Systems"] --> A["Consensus"]
  Root --> B["Replication"]
  A --> C["Raft Algorithm"]`;

    const maskedAll = buildOccludedMermaid(diagram, new Set());
    expect(maskedAll.totalMasks).toBe(3);
    expect(maskedAll.occludedCode).toContain('Root["Distributed Systems"]');
    expect(maskedAll.occludedCode).toContain('A["? #1"]');
    expect(maskedAll.occludedCode).toContain('B["? #2"]');
    expect(maskedAll.occludedCode).toContain('C["? #3"]');

    const revealedOne = buildOccludedMermaid(diagram, new Set([2]));
    expect(revealedOne.occludedCode).toContain('B["✓ Replication"]');
    expect(revealedOne.occludedCode).toContain('A["? #1"]');
  });
});

describe("Phase 3 — Quiz Grading Integrity & Distractor Feedback", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-p3-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("never marks ungraded open-ended answers as correct when AI provider is unavailable, and includes distractor diagnosis on wrong MCQ", async () => {
    const doc = await ingestDocument({
      buffer: Buffer.from("# Test\n\n## Ch 1\nCore material.", "utf8"),
      fileName: "quiz-test.md",
    });

    const db = getDb();
    db.insert(schema.quizzes)
      .values({
        id: "quiz_p3_1",
        documentId: doc.id,
        title: "Integrity Check",
        scopeLabel: "Unit 1",
        questionsJson: JSON.stringify([
          {
            id: "q1",
            type: "mcq",
            question: "What causes thrashing?",
            options: ["Excessive paging", "Fast L1 cache"],
            optionExplanations: {
              "Fast L1 cache": "Fast cache reduces stalls; it does not cause thrashing.",
            },
            correctAnswer: "Excessive paging",
            explanation: "Thrashing occurs when paging dominates execution time.",
            unitIndex: 1,
            unitLabel: "Unit 1",
          },
          {
            id: "q2",
            type: "open",
            question: "Explain virtual memory.",
            correctAnswer: "Decouples logical address space from physical RAM.",
            explanation: "Uses page tables.",
            unitIndex: 1,
            unitLabel: "Unit 1",
          },
        ]),
        createdAt: Date.now(),
      })
      .run();

    const graded = await gradeQuizAttempt({
      quizId: "quiz_p3_1",
      answers: {
        q1: "Fast L1 cache",
        q2: "?",
      },
      locale: "en",
    });

    const r1 = graded.results.find((r) => r.questionId === "q1");
    expect(r1?.isCorrect).toBe(false);
    expect(r1?.feedback).toContain("Fast cache reduces stalls");

    const r2 = graded.results.find((r) => r.questionId === "q2");
    expect(r2?.isCorrect).toBe(false);
    expect(r2?.score).toBe(0);
    expect(r2?.gradingStatus).toBe("failed");
  });
});
