import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import {
  buildScaffoldPromptBlock,
  resolveUnitScaffoldContext,
} from "@/lib/learning/scaffold";
import {
  createManualConcept,
  getConceptDetail,
  getMasteryOverview,
  getUnitScaffoldSnapshot,
  recordMisconception,
} from "@/features/concepts/server";
import { gradeQuizAttempt } from "@/features/quiz/server";
import { noteAiSchema } from "@/features/notes";
import { checkFeynman } from "@/features/notes/checkFeynman";

let tmpDir: string;
let documentId: string;
const prevDataDir = process.env.PAGEWISE_DATA_DIR;

beforeEach(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-phase3-"));
  process.env.PAGEWISE_DATA_DIR = tmpDir;
  resetDbForTests();

  const doc = await ingestDocument({
    buffer: Buffer.from(
      "# Ngăn xếp LIFO\n\nNgăn xếp hoạt động theo nguyên tắc vào sau ra trước (LIFO), dùng cho undo và call stack.\n\n## Hàng đợi FIFO\nHàng đợi hoạt động theo nguyên tắc vào trước ra trước (FIFO)."
    ),
    fileName: "dsa-phase3.md",
  });
  documentId = doc.id;
});

afterEach(() => {
  resetDbForTests();
  if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
  else process.env.PAGEWISE_DATA_DIR = prevDataDir;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("Phase 3: Fading Scaffold L4->L1 State Machine", () => {
  it("elevates scaffolding when active misconceptions or illusion-of-fluency exist", () => {
    // Verified L1 concept with no misconceptions stays at L1
    const clean = resolveUnitScaffoldContext({
      concepts: [
        {
          id: "c1",
          title: "LIFO",
          masteryTier: "verified",
          scaffoldLevel: 1,
          calibrationSamples: 6,
          overconfidenceBias: 0.05,
        },
      ],
      activeMisconceptions: [],
    });
    expect(clean.scaffoldLevel).toBe(1);
    expect(clean.hasActiveMisconception).toBe(false);
    expect(clean.hasIllusionRisk).toBe(false);

    // Same concept with an active misconception elevates to >= L3
    const withMisc = resolveUnitScaffoldContext({
      concepts: [
        {
          id: "c1",
          title: "LIFO",
          masteryTier: "verified",
          scaffoldLevel: 1,
          calibrationSamples: 6,
          overconfidenceBias: 0.05,
        },
      ],
      activeMisconceptions: [
        {
          conceptTitle: "LIFO",
          patternSummary: "Nhầm thứ tự pop với FIFO",
          correctModel: "Pop lấy phần tử mới nhất.",
        },
      ],
    });
    expect(withMisc.scaffoldLevel).toBe(3);
    expect(withMisc.hasActiveMisconception).toBe(true);

    // Illusion of fluency (high overconfidence bias) holds scaffold at >= L2
    const illusion = resolveUnitScaffoldContext({
      concepts: [
        {
          id: "c1",
          title: "LIFO",
          masteryTier: "practicing",
          scaffoldLevel: 1,
          calibrationSamples: 6,
          overconfidenceBias: 0.35,
        },
      ],
      activeMisconceptions: [],
    });
    expect(illusion.scaffoldLevel).toBe(2);
    expect(illusion.hasIllusionRisk).toBe(true);
  });

  it("builds distinct bilingual prompt blocks for L4, L1, and Escape Hatch", () => {
    const l4Block = buildScaffoldPromptBlock({
      locale: "vi",
      scaffoldLevel: 4,
      learningMode: "deep_mastery",
      retrievalFirst: true,
      escapeHatch: false,
      unitConcepts: [
        {
          id: "c1",
          title: "Ngăn xếp LIFO",
          masteryTier: "unseen",
          scaffoldLevel: 4,
          calibrationSamples: 0,
          overconfidenceBias: 0,
        },
      ],
      activeMisconceptions: [],
      confusablePairs: [],
    });
    expect(l4Block).toContain("FADING SCAFFOLD L4");
    expect(l4Block).toContain("ẩn dụ");

    const l1Block = buildScaffoldPromptBlock({
      locale: "en",
      scaffoldLevel: 1,
      learningMode: "deep_mastery",
      retrievalFirst: true,
      escapeHatch: false,
      unitConcepts: [],
      activeMisconceptions: [],
      confusablePairs: [],
    });
    expect(l1Block).toContain("FADING SCAFFOLD L1");
    expect(l1Block).toContain("ZERO hints");

    const escapeBlock = buildScaffoldPromptBlock({
      locale: "vi",
      scaffoldLevel: 1,
      learningMode: "deep_mastery",
      retrievalFirst: true,
      escapeHatch: true,
      unitConcepts: [],
      activeMisconceptions: [],
      confusablePairs: [],
    });
    expect(escapeBlock).toContain("ESCAPE HATCH");
    expect(escapeBlock).toContain("KHÔNG giữ lại đáp án");
  });

  it("resolves live unit scaffold snapshot with active misconceptions from SQLite", () => {
    const c = createManualConcept({
      documentId,
      title: "Ngăn xếp LIFO",
      unitIndex: 1,
    });
    recordMisconception({
      conceptId: c.id,
      documentId,
      patternSummary: "Tưởng ngăn xếp lấy phần tử đầu tiên",
      correctModel: "Lấy phần tử mới nhất (LIFO)",
      sourceType: "quiz",
    });

    const snap = getUnitScaffoldSnapshot(documentId, 1);
    expect(snap.resolution.primaryConceptId).toBe(c.id);
    expect(snap.resolution.hasActiveMisconception).toBe(true);
    expect(snap.activeMisconceptions).toHaveLength(1);
    expect(snap.resolution.scaffoldLevel).toBeGreaterThanOrEqual(3);
  });
});

describe("Phase 3: Auto-Capture Evidence & Misconceptions from Quiz and Feynman", () => {
  it("records quiz evidence & misconception for wrong graded MCQ but NEVER for failed AI grading", async () => {
    const db = getDb();
    const concept = createManualConcept({
      documentId,
      title: "Ngăn xếp LIFO",
      unitIndex: 1,
    });

    db.insert(schema.quizzes)
      .values({
        id: "qz-p3",
        documentId,
        title: "Kiểm tra LIFO",
        scopeLabel: "Mục 1",
        questionsJson: JSON.stringify([
          {
            id: "q1",
            type: "mcq",
            question: "Ngăn xếp hoạt động theo nguyên tắc nào?",
            options: ["LIFO", "FIFO"],
            correctAnswer: "LIFO",
            explanation: "Ngăn xếp lấy phần tử vào sau ra trước.",
            unitIndex: 1,
            unitLabel: "Mục 1",
          },
          {
            id: "q2",
            type: "open",
            question: "Nêu ví dụ về ngăn xếp.",
            correctAnswer: "Undo stack",
            explanation: "Thao tác hoàn tác dùng ngăn xếp.",
            unitIndex: 1,
            unitLabel: "Mục 1",
          },
        ]),
        createdAt: Date.now(),
      })
      .run();

    // q1 answered WRONG (FIFO), q2 has text but NO AI provider configured -> gradingStatus="failed"
    const res = await gradeQuizAttempt({
      quizId: "qz-p3",
      locale: "vi",
      answers: { q1: "FIFO", q2: "Thao tác hoàn tác" },
    });

    expect(res.results.find((r) => r.questionId === "q1")?.isCorrect).toBe(false);
    expect(res.results.find((r) => r.questionId === "q2")?.gradingStatus).toBe("failed");

    const detail = getConceptDetail(concept.id);
    // Only q1 (graded) should be recorded; q2 (failed) MUST NOT pollute evidence or misconceptions!
    expect(detail.recentEvidence).toHaveLength(1);
    expect(detail.recentEvidence[0].eventType).toBe("quiz_item");
    expect(detail.recentEvidence[0].outcomeScore).toBe(0);
    expect(detail.misconceptions).toHaveLength(1);
    expect(detail.misconceptions[0].sourceType).toBe("quiz");
    expect(detail.concept.masteryTier).toBe("fragile");
  });

  it("records Feynman evidence and captures misconception when score < 68", async () => {
    const db = getDb();
    const docRow = db
      .select()
      .from(schema.documents)
      .where(eq(schema.documents.id, documentId))
      .get()!;

    const concept = createManualConcept({
      documentId,
      title: "Ngăn xếp LIFO",
      unitIndex: 1,
    });

    // Weak Feynman explanation (score 45) -> logs evidence + creates misconception
    await checkFeynman({
      doc: docRow,
      parsed: noteAiSchema.parse({
        action: "feynman_check",
        documentId,
        unitIndex: 1,
        title: "Giải thích LIFO",
        content: "Ngăn xếp lấy phần tử đầu tiên ra trước.",
        locale: "vi",
      }),
      db,
      docDisplayTitle: docRow.title,
      profilePrompt: "",
      noteText: "Ngăn xếp lấy phần tử đầu tiên ra trước.",
      ai: {
        structured: async () => ({
          data: {
            score: 45,
            verdict: "Nhầm LIFO với FIFO",
            feedbackMarkdown: "Bạn đang mô tả FIFO thay vì LIFO.",
          } as never,
          rawText: "{}",
          repaired: false,
        }),
        text: async () => "",
        repairMermaid: async () => "",
      },
    });

    const overview = getMasteryOverview({ documentId });
    expect(overview.activeMisconceptionsCount).toBe(1);
    expect(overview.activeMisconceptions[0].sourceType).toBe("feynman");

    const detail = getConceptDetail(concept.id);
    expect(detail.recentEvidence[0].eventType).toBe("feynman");
    expect(detail.recentEvidence[0].outcomeScore).toBe(0.45);
    expect(detail.concept.masteryTier).toBe("fragile");
  });
});
