import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import {
  createManualConcept,
  getMasteryOverview,
  recordMisconception,
} from "@/features/concepts/server";
import { createFlashcard } from "@/features/flashcards/server";
import {
  createOrResumeStudySession,
  interleaveSessionPlan,
  triageStudySessionItems,
  updateStudySession,
  type StudySessionPlanItem,
  type TriageCardCandidate,
} from "@/features/study-session/server";
import {
  GET as launcherRoute,
  POST as startSessionRoute,
} from "@/app/api/study-sessions/route";
import {
  GET as getSessionRoute,
  PATCH as patchSessionRoute,
} from "@/app/api/study-sessions/[id]/route";

let tmpDir: string;
let documentId: string;
const prevDataDir = process.env.PAGEWISE_DATA_DIR;

beforeEach(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-phase5-"));
  process.env.PAGEWISE_DATA_DIR = tmpDir;
  resetDbForTests();

  const doc = await ingestDocument({
    buffer: Buffer.from(
      "# Ngăn xếp LIFO\n\nNgăn xếp hoạt động theo nguyên tắc vào sau ra trước (LIFO).\n\n## Hàng đợi FIFO\nHàng đợi hoạt động theo nguyên tắc vào trước ra trước (FIFO)."
    ),
    fileName: "dsa-phase5.md",
  });
  documentId = doc.id;
});

afterEach(() => {
  resetDbForTests();
  if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
  else process.env.PAGEWISE_DATA_DIR = prevDataDir;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("Phase 5: Anti-Review-Debt Triage & Interleaving", () => {
  it("triages 250 overdue cards into a strict 10-min budget, prioritizing Golden Zone and diverting leeches", () => {
    const cards: TriageCardCandidate[] = [];
    for (let i = 0; i < 250; i += 1) {
      const isLeech = i < 3;
      const isGolden = i >= 3 && i < 23; // 20 cards in R in [0.75, 0.90]
      cards.push({
        id: `c-${i}`,
        documentId,
        documentTitle: "DSA",
        unitIndex: 1,
        unitLabel: "Mục 1",
        conceptId: `cnc-${i % 10}`,
        conceptTitle: `Concept ${i % 10}`,
        front: `Q ${i}`,
        back: `A ${i}`,
        cardType: "qa",
        state: 2,
        reps: 4,
        lapses: isLeech ? 6 : 0,
        scheduledDays: 7,
        isLeech,
        retrievability: isGolden ? 0.82 : 0.35, // deep backlog for rest
        importanceWeight: 1,
        isExamUrgent: false,
      });
    }

    const res = triageStudySessionItems({
      budgetMinutes: 10,
      learningMode: "deep_mastery",
      cards,
      misconceptions: [],
      transferCandidates: [],
      leechThreshold: 5,
    });

    // Strictly fits within 10-minute (600s) budget
    expect(res.estimatedTotalSeconds).toBeLessThanOrEqual(600);
    // Softly defers the vast majority of backlog without overwhelming the learner
    expect(res.deferredCount).toBeGreaterThan(200);
    // Diverted leech cards into diagnostic `leech_repair`
    expect(res.divertedLeechCount).toBe(3);
    expect(res.selected.some((item) => item.kind === "leech_repair")).toBe(true);
    // Golden-zone cards dominate selected flashcards over deep backlog
    const goldenSelected = res.selected.filter((i) => i.reasonTag === "golden_zone").length;
    const backlogSelected = res.selected.filter((i) => i.reasonTag === "backlog_recovery").length;
    expect(goldenSelected).toBeGreaterThan(backlogSelected);
  });

  it("interleaves step kinds and avoids consecutive duplicate concepts", () => {
    const items: StudySessionPlanItem[] = [
      { id: "1", kind: "flashcard", estimatedSeconds: 25, priorityScore: 90, reasonTag: "golden_zone", documentId, documentTitle: "D", unitIndex: 1, unitLabel: "1", conceptId: "A", conceptTitle: "A" },
      { id: "2", kind: "flashcard", estimatedSeconds: 25, priorityScore: 89, reasonTag: "golden_zone", documentId, documentTitle: "D", unitIndex: 1, unitLabel: "1", conceptId: "A", conceptTitle: "A" },
      { id: "3", kind: "flashcard", estimatedSeconds: 25, priorityScore: 88, reasonTag: "golden_zone", documentId, documentTitle: "D", unitIndex: 2, unitLabel: "2", conceptId: "B", conceptTitle: "B" },
      { id: "4", kind: "misconception_repair", estimatedSeconds: 90, priorityScore: 120, reasonTag: "misconception", documentId, documentTitle: "D", unitIndex: 2, unitLabel: "2", conceptId: "B", conceptTitle: "B" },
      { id: "5", kind: "transfer_probe", estimatedSeconds: 75, priorityScore: 100, reasonTag: "transfer_verify", documentId, documentTitle: "D", unitIndex: 3, unitLabel: "3", conceptId: "C", conceptTitle: "C" },
    ];

    const interleaved = interleaveSessionPlan(items);
    expect(interleaved).toHaveLength(5);
    for (let i = 1; i < interleaved.length; i += 1) {
      expect(interleaved[i].conceptId).not.toBe(interleaved[i - 1].conceptId);
    }
  });
});

describe("Phase 5: Full Offline Session Persistence, Resume & Competency Receipt", () => {
  it("runs a complete offline session (flashcard + leech repair + misconception repair + transfer), resumes cleanly, and emits Competency Receipt", async () => {
    const db = getDb();
    const now = Date.now();

    const c1 = createManualConcept({ documentId, title: "Ngăn xếp LIFO", unitIndex: 1 });
    const c2 = createManualConcept({ documentId, title: "Hàng đợi FIFO", unitIndex: 2 });

    // Create 1 active misconception on c1
    recordMisconception({
      conceptId: c1.id,
      documentId,
      patternSummary: "Nhầm LIFO với FIFO",
      correctModel: "Ngăn xếp lấy phần tử vào sau cùng ra trước.",
      sourceType: "quiz",
    });

    // Create 1 normal due card and 1 leech card
    const normalCard = createFlashcard({
      documentId,
      unitIndex: 1,
      unitLabel: "Mục 1",
      front: "Ngăn xếp là gì?",
      back: "LIFO",
      cardType: "qa",
    });
    const leechCard = createFlashcard({
      documentId,
      unitIndex: 2,
      unitLabel: "Mục 2",
      front: "Hàng đợi là gì?",
      back: "FIFO",
      cardType: "qa",
    });
    db.update(schema.flashcards)
      .set({ isLeech: 1, lapses: 6, dueAt: now - 1000 })
      .where(eq(schema.flashcards.id, leechCard.id))
      .run();
    db.update(schema.flashcards)
      .set({ dueAt: now - 1000 })
      .where(eq(schema.flashcards.id, normalCard.id))
      .run();

    // Start via service (0 AI provider configured — 100% offline!)
    const started = createOrResumeStudySession(
      {
        scopeType: "document",
        scopeId: documentId,
        learningMode: "deep_mastery",
        budgetMinutes: 10,
      },
      now
    );
    expect(started.resumed).toBe(false);
    expect(started.session.items.length).toBeGreaterThanOrEqual(3);
    expect(started.session.items.some((i) => i.kind === "misconception_repair")).toBe(true);
    expect(started.session.items.some((i) => i.kind === "leech_repair")).toBe(true);
    expect(started.session.items.some((i) => i.kind === "transfer_probe")).toBe(true);

    // Resuming before completion returns the exact same active session
    const resumed = createOrResumeStudySession(
      {
        scopeType: "document",
        scopeId: documentId,
        learningMode: "deep_mastery",
        budgetMinutes: 10,
        forceNew: false,
      },
      now + 5000
    );
    expect(resumed.resumed).toBe(true);
    expect(resumed.session.id).toBe(started.session.id);

    // Complete every step in the session
    let current = started.session;
    for (const item of started.session.items) {
      current = await updateStudySession(
        current.id,
        item.kind === "flashcard"
          ? {
              action: "complete_step",
              stepId: item.id,
              rating: "good",
              confidenceLevel: 3,
              activeDeltaSeconds: 20,
              locale: "vi",
            }
          : item.kind === "transfer_probe"
            ? {
                action: "complete_step",
                stepId: item.id,
                learnerAnswer: `Áp dụng ${c2.title} vào hàng chờ in ấn theo thứ tự FIFO.`,
                confidenceLevel: 3,
                selfScore: 0.95,
                activeDeltaSeconds: 60,
                locale: "vi",
              }
            : {
                action: "complete_step",
                stepId: item.id,
                learnerAnswer: "Đã phân biệt rõ LIFO và FIFO.",
                confidenceLevel: 3,
                selfScore: 0.95,
                resolved: true,
                activeDeltaSeconds: 45,
                locale: "vi",
              },
        now + 60_000
      );
    }

    expect(current.status).toBe("completed");
    expect(current.receipt).not.toBeNull();
    expect(current.receipt?.completedCount).toBe(started.session.items.length);
    expect(current.receipt?.misconceptionsResolvedCount).toBe(1);
    expect(current.receipt?.leechesRepairedCount).toBe(1);
    expect(current.receipt?.sessionKappa).toBeGreaterThanOrEqual(0.95);

    // Verify misconception was resolved & leech flag cleared in SQLite
    expect(getMasteryOverview({ documentId }).activeMisconceptionsCount).toBe(0);
    const updatedLeech = db
      .select({ isLeech: schema.flashcards.isLeech })
      .from(schema.flashcards)
      .where(eq(schema.flashcards.id, leechCard.id))
      .get();
    expect(updatedLeech?.isLeech).toBe(0);

    // Verify active study time was logged to reading_logs
    const rlog = db
      .select()
      .from(schema.readingLogs)
      .where(eq(schema.readingLogs.documentId, documentId))
      .get();
    expect(rlog?.durationSeconds).toBeGreaterThan(0);
  });

  it("wires GET/POST /api/study-sessions and GET/PATCH /api/study-sessions/[id]", async () => {
    const launchRes = await launcherRoute(
      new Request("http://localhost/api/study-sessions")
    );
    expect(launchRes.status).toBe(200);
    const launchJson = await launchRes.json();
    expect(launchJson.documents.length).toBeGreaterThanOrEqual(1);

    const startRes = await startSessionRoute(
      new Request("http://localhost/api/study-sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scopeType: "document",
          scopeId: documentId,
          budgetMinutes: 10,
          learningMode: "deep_mastery",
        }),
      })
    );
    expect(startRes.status).toBe(201);
    const sid = (await startRes.json()).session.id as string;

    const getRes = await getSessionRoute(
      new Request(`http://localhost/api/study-sessions/${sid}`),
      { params: Promise.resolve({ id: sid }) }
    );
    expect(getRes.status).toBe(200);

    const finishRes = await patchSessionRoute(
      new Request(`http://localhost/api/study-sessions/${sid}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "finish", activeDeltaSeconds: 30 }),
      }),
      { params: Promise.resolve({ id: sid }) }
    );
    expect(finishRes.status).toBe(200);
    expect((await finishRes.json()).session.status).toBe("completed");
  });
});
