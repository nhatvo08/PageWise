import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import {
  computeDelayedRetention,
  computeMonotonicReadingProgress,
  normalizeCompletedUnits,
} from "@/lib/learning/retention";
import { computeDocumentMastery } from "@/lib/learning/mastery";
import { GET as getDocument, PATCH as patchDocument } from "@/app/api/documents/[id]/route";
import { createCourse, getCourseDetail, listCourses, updateCourse } from "@/features/courses/server";
import { getRawGlobalSettingsMap, saveAppSettings } from "@/features/settings/server";
import {
  PRIMARY_NAV_ITEMS,
  QUICK_CREATE_ACTIONS,
  STUDY_PRIMARY_NAV_ITEMS,
} from "@/components/layout/nav-config";
import { STUDIO_TABS } from "@/features/workspace/tab-registry";

const DAY_MS = 86_400_000;

let tmpDir: string;
let documentId: string;
const prevDataDir = process.env.PAGEWISE_DATA_DIR;

beforeEach(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-phase01-"));
  process.env.PAGEWISE_DATA_DIR = tmpDir;
  resetDbForTests();

  const md = [
    "# Structured Study Guide",
    "",
    "## Unit 1: Stacks",
    "LIFO structure.",
    "",
    "## Unit 2: Queues",
    "FIFO structure.",
    "",
    "## Unit 3: Trees",
    "Hierarchical nodes.",
    "",
    "## Unit 4: Graphs",
    "Vertices and edges.",
  ].join("\n");

  const doc = await ingestDocument({
    buffer: Buffer.from(md),
    fileName: "dsa-guide.md",
  });
  documentId = doc.id;
  // Ensure document has 4 units for deterministic testing
  getDb()
    .update(schema.documents)
    .set({ totalUnits: 4, currentUnit: 1, readingProgress: 25 })
    .where(eq(schema.documents.id, documentId))
    .run();
});

afterEach(() => {
  resetDbForTests();
  if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
  else process.env.PAGEWISE_DATA_DIR = prevDataDir;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

async function callPatchDocument(body: Record<string, unknown>) {
  const req = new Request(`http://localhost/api/documents/${documentId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const res = await patchDocument(req, { params: Promise.resolve({ id: documentId }) });
  return { status: res.status, json: await res.json() };
}

async function callGetDocument() {
  const req = new Request(`http://localhost/api/documents/${documentId}`);
  const res = await getDocument(req, { params: Promise.resolve({ id: documentId }) });
  return { status: res.status, json: await res.json() };
}

describe("Phase 0: Honest reading progress & delayed unassisted retention", () => {
  it("never drops reading progress when jumping back to an earlier unit", async () => {
    const jumpTo4 = await callPatchDocument({ currentUnit: 4 });
    expect(jumpTo4.status).toBe(200);
    expect(jumpTo4.json.readingProgress).toBe(100);

    const jumpBackTo1 = await callPatchDocument({ currentUnit: 1 });
    expect(jumpBackTo1.status).toBe(200);
    expect(jumpBackTo1.json.readingProgress).toBe(100);

    const fetched = await callGetDocument();
    expect(fetched.json.document.currentUnit).toBe(1);
    expect(fetched.json.document.readingProgress).toBe(100);
  });

  it("tracks completedUnits separately from currentUnit position", async () => {
    const mark2 = await callPatchDocument({ toggleUnitCompleted: 2 });
    expect(mark2.json.completedUnits).toEqual([2]);
    expect(mark2.json.readingProgress).toBe(25);

    const mark4 = await callPatchDocument({ toggleUnitCompleted: 4 });
    expect(mark4.json.completedUnits).toEqual([2, 4]);
    expect(mark4.json.readingProgress).toBe(50);

    // Navigating to unit 1 does not alter completedUnits or progress
    const jump1 = await callPatchDocument({ currentUnit: 1 });
    expect(jump1.json.completedUnits).toEqual([2, 4]);
    expect(jump1.json.readingProgress).toBe(50);

    // Toggling unit 2 off reduces completedUnits to [4]
    const unmark2 = await callPatchDocument({ toggleUnitCompleted: 2 });
    expect(unmark2.json.completedUnits).toEqual([4]);
    expect(unmark2.json.readingProgress).toBe(25);
  });

  it("normalizes completedUnits and computes monotonic fallback cleanly", () => {
    expect(normalizeCompletedUnits([3, 1, 1, 99, 0, -2, 2], 4)).toEqual([1, 2, 3]);
    expect(
      computeMonotonicReadingProgress({
        currentUnit: 1,
        totalUnits: 4,
        existingProgress: 75,
        completedUnits: [],
      })
    ).toBe(75);
  });

  it("excludes first-time and hinted reviews from delayed unassisted retention", () => {
    const now = Date.UTC(2026, 11, 26, 12, 0, 0);
    const metric = computeDelayedRetention(
      [
        // Card A: first review + unassisted review 7 days later (PASS)
        { flashcardId: "cA", rating: "good", hintUsed: 0, reviewedAt: now - 10 * DAY_MS },
        { flashcardId: "cA", rating: "good", hintUsed: 0, reviewedAt: now - 3 * DAY_MS },
        // Card B: first review + HINTED review 8 days later (MUST BE EXCLUDED)
        { flashcardId: "cB", rating: "good", hintUsed: 0, reviewedAt: now - 12 * DAY_MS },
        { flashcardId: "cB", rating: "good", hintUsed: 1, reviewedAt: now - 4 * DAY_MS },
        // Card C: first review + unassisted FAIL 7 days later (FAIL)
        { flashcardId: "cC", rating: "good", hintUsed: 0, reviewedAt: now - 9 * DAY_MS },
        { flashcardId: "cC", rating: "again", hintUsed: 0, reviewedAt: now - 2 * DAY_MS },
        // Card D: only 1 review ever (MUST BE EXCLUDED)
        { flashcardId: "cD", rating: "easy", hintUsed: 0, reviewedAt: now - 1 * DAY_MS },
        // Card E: reviewed 2 days apart (too short for >=6d delay, EXCLUDED)
        { flashcardId: "cE", rating: "good", hintUsed: 0, reviewedAt: now - 4 * DAY_MS },
        { flashcardId: "cE", rating: "good", hintUsed: 0, reviewedAt: now - 2 * DAY_MS },
      ],
      now,
      6
    );

    expect(metric.eligible).toBe(2);
    expect(metric.passed).toBe(1);
    expect(metric.rate).toBe(50);
  });

  it("exposes delayedRetention7d in computeDocumentMastery", () => {
    const db = getDb();
    const now = Date.now();
    db.insert(schema.flashcards)
      .values({
        id: "fc-1",
        documentId,
        front: "Stack order?",
        back: "LIFO",
        unitIndex: 1,
        unitLabel: "Unit 1",
        dueAt: now,
        createdAt: now - 10 * DAY_MS,
      })
      .run();

    db.insert(schema.flashcardReviews)
      .values([
        {
          id: "rev-1",
          flashcardId: "fc-1",
          documentId,
          rating: "good",
          stateBefore: 0,
          stateAfter: 2,
          stabilityAfter: 7,
          difficultyAfter: 5,
          scheduledDays: 7,
          hintUsed: 0,
          reviewedAt: now - 8 * DAY_MS,
        },
        {
          id: "rev-2",
          flashcardId: "fc-1",
          documentId,
          rating: "good",
          stateBefore: 2,
          stateAfter: 2,
          stabilityAfter: 16,
          difficultyAfter: 4.8,
          scheduledDays: 16,
          hintUsed: 0,
          reviewedAt: now - 1 * DAY_MS,
        },
      ])
      .run();

    const report = computeDocumentMastery(documentId);
    expect(report.delayedRetention7d).toEqual({
      rate: 100,
      passed: 1,
      eligible: 1,
      minDelayDays: 6,
    });
  });
});

describe("Phase 1: Dual Learning Modes & Switchable Workspace Surface", () => {
  it("persists document learningMode overrides cleanly", async () => {
    const initial = await callGetDocument();
    expect(initial.json.document.learningMode).toBeNull();

    const setCram = await callPatchDocument({ learningMode: "exam_cram" });
    expect(setCram.status).toBe(200);
    expect(setCram.json.learningMode).toBe("exam_cram");

    const updated = await callGetDocument();
    expect(updated.json.document.learningMode).toBe("exam_cram");

    const resetInherit = await callPatchDocument({ learningMode: null });
    expect(resetInherit.json.learningMode).toBeNull();
  });

  it("creates, lists, and updates courses with dual learningMode", () => {
    const deep = createCourse({
      title: "Algorithms Deep Study",
      description: "",
      color: "#2563eb",
      documentIds: [],
    });
    expect(deep.learningMode).toBe("deep_mastery");

    const cram = createCourse({
      title: "Midterm OS Cram",
      description: "",
      color: "#d97706",
      examDate: "2027-01-15",
      learningMode: "exam_cram",
      documentIds: [],
    });
    expect(cram.learningMode).toBe("exam_cram");

    const listed = listCourses();
    const byId = new Map(listed.map((c) => [c.id, c]));
    expect(byId.get(deep.id)?.learningMode).toBe("deep_mastery");
    expect(byId.get(cram.id)?.learningMode).toBe("exam_cram");

    const switched = updateCourse(deep.id, { learningMode: "exam_cram" });
    expect(switched.learningMode).toBe("exam_cram");
    expect(getCourseDetail(deep.id).learningMode).toBe("exam_cram");
  });

  it("persists workspaceMode and defaultLearningMode in app settings", () => {
    saveAppSettings({
      workspaceMode: "study",
      defaultLearningMode: "exam_cram",
      onboardingLearningModeDone: true,
    });
    const map = getRawGlobalSettingsMap();
    expect(map.workspaceMode).toBe("study");
    expect(map.defaultLearningMode).toBe("exam_cram");
    expect(map.onboardingLearningModeDone).toBe("true");
  });

  it("keeps Study Mode navigation streamlined while preserving Full Workspace and Quick Create", () => {
    const studyIds = STUDY_PRIMARY_NAV_ITEMS.map((i) => i.id);
    expect(studyIds).toEqual(["today", "study", "mastery", "courses", "library"]);
    expect(studyIds).not.toContain("notes");
    expect(studyIds).not.toContain("chat");

    const fullIds = PRIMARY_NAV_ITEMS.map((i) => i.id);
    expect(fullIds).toEqual(["library", "courses", "notes", "flashcards", "chat", "sandbox"]);

    // Preserve all quick-create targets for backwards compatibility
    const quickHrefs = QUICK_CREATE_ACTIONS.map((a) => a.href);
    expect(quickHrefs).toContain("/library?upload=1");
    expect(quickHrefs).toContain("/notes?new=1");
    expect(quickHrefs).toContain("/courses?new=1");

    // Reader Studio always displays all tabs without collapse/expand hiding
    expect(STUDIO_TABS.map((t) => t.key)).toEqual([
      "chat",
      "notes",
      "flashcards",
      "quiz",
      "mindmap",
      "coach",
    ]);
  });
});
