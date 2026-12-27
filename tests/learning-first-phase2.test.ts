import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resetDbForTests } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { createCourse } from "@/features/courses/server";
import {
  computeCalibrationKappa,
  createManualConcept,
  ensureTocFallbackConcepts,
  extractUnitConcepts,
  getConceptDetail,
  getMasteryOverview,
  linkCourseConcepts,
  recordLearningEvidence,
  recordMisconception,
  updateMisconceptionStatus,
} from "@/features/concepts/server";
import { GET as listConceptsRoute, POST as createConceptRoute } from "@/app/api/concepts/route";
import { POST as extractRoute } from "@/app/api/concepts/extract/route";
import { POST as evidenceRoute } from "@/app/api/concepts/evidence/route";
import {
  DELETE as deleteConceptRoute,
  GET as getConceptRoute,
  PATCH as patchConceptRoute,
} from "@/app/api/concepts/[id]/route";

const aiMock = vi.hoisted(() => ({ enabled: false, generate: vi.fn() }));
vi.mock("@/lib/ai/provider-factory", async (original) => ({
  ...(await original<typeof import("@/lib/ai/provider-factory")>()),
  getActiveChatProvider: () => (aiMock.enabled ? { providerType: "openai", model: "gpt-4o-mini" } : null),
  getActiveFastProvider: () => null,
  createLanguageModelFromConfig: () => ({}),
}));
vi.mock("@/lib/ai/structured", async (original) => ({
  ...(await original<typeof import("@/lib/ai/structured")>()),
  generateStructuredJson: aiMock.generate,
}));

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

let tmpDir: string;
let docId1: string;
let docId2: string;
const prevDataDir = process.env.PAGEWISE_DATA_DIR;

beforeEach(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-phase2-"));
  process.env.PAGEWISE_DATA_DIR = tmpDir;
  resetDbForTests();
  aiMock.enabled = false;
  aiMock.generate.mockReset();

  const d1 = await ingestDocument({
    buffer: Buffer.from(
      "# Ngăn xếp LIFO\n\nNgăn xếp hoạt động theo nguyên tắc vào sau ra trước (LIFO), rất phù hợp cho thao tác hoàn tác và quản lý lời gọi hàm.\n\n## Hàng đợi FIFO\nHàng đợi hoạt động theo nguyên tắc vào trước ra trước (FIFO)."
    ),
    fileName: "dsa-textbook.md",
  });
  const d2 = await ingestDocument({
    buffer: Buffer.from(
      "# Bài giảng DSA\n\n## Ngan xep LIFO\nỨng dụng ngăn xếp trong call stack và undo/redo."
    ),
    fileName: "dsa-slides.md",
  });
  docId1 = d1.id;
  docId2 = d2.id;
});

afterEach(() => {
  resetDbForTests();
  if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
  else process.env.PAGEWISE_DATA_DIR = prevDataDir;
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe("Phase 2: Lazy Concept Graph & Extraction", () => {
  it("seeds concepts offline from TOC/headings with 0 AI calls and stays idempotent", () => {
    const seeded1 = ensureTocFallbackConcepts(docId1);
    expect(seeded1.length).toBeGreaterThan(0);
    expect(seeded1.every((c) => c.extractionSource === "toc_fallback")).toBe(true);

    const seeded2 = ensureTocFallbackConcepts(docId1);
    expect(seeded2.length).toBe(seeded1.length);
  });

  it("lazily extracts unit concepts with AI and caches permanently on subsequent calls", async () => {
    aiMock.enabled = true;
    aiMock.generate.mockResolvedValue({
      data: {
        concepts: [
          {
            title: "Ngăn xếp LIFO",
            shortDefinition: "Cấu trúc dữ liệu vào sau ra trước.",
            sourceQuote: "Ngăn xếp hoạt động theo nguyên tắc vào sau ra trước",
            importanceWeight: 1.5,
          },
          {
            title: "Thao tác hoàn tác",
            shortDefinition: "Ứng dụng trực tiếp của ngăn xếp để quay lui trạng thái.",
            sourceQuote: "rất phù hợp cho thao tác hoàn tác",
            importanceWeight: 1.0,
          },
        ],
        edges: [
          {
            sourceTitle: "Ngăn xếp LIFO",
            targetTitle: "Thao tác hoàn tác",
            relationType: "prerequisite",
            rationale: "Hiểu LIFO trước khi triển khai undo stack.",
          },
        ],
      },
      rawText: "{}",
      repaired: false,
    });

    const first = await extractUnitConcepts({
      documentId: docId1,
      unitIndex: 1,
      locale: "vi",
      mode: "lazy_ai",
    });
    expect(first.source).toBe("lazy_ai");
    expect(first.concepts.length).toBeGreaterThanOrEqual(2);
    expect(aiMock.generate).toHaveBeenCalledTimes(1);

    const second = await extractUnitConcepts({
      documentId: docId1,
      unitIndex: 1,
      locale: "vi",
      mode: "lazy_ai",
    });
    expect(second.source).toBe("cache");
    expect(aiMock.generate).toHaveBeenCalledTimes(1); // 0 extra LLM calls!

    const undoConcept = second.concepts.find((c) => c.title === "Thao tác hoàn tác")!;
    const detail = getConceptDetail(undoConcept.id);
    expect(detail.edges).toHaveLength(1);
    expect(detail.edges[0].relationType).toBe("prerequisite");
    expect(detail.concept.prerequisiteGapsCount).toBe(1);
  });

  it("links matching concepts across documents inside a Course under canonicalConceptId", () => {
    const course = createCourse({
      title: "DSA Course",
      description: "",
      color: "#2563eb",
      documentIds: [docId1, docId2],
    });

    const c1 = createManualConcept({ documentId: docId1, title: "Ngăn xếp LIFO" });
    const c2 = createManualConcept({ documentId: docId2, title: "Ngan xep LIFO" });
    const c3 = createManualConcept({ documentId: docId1, title: "Hàng đợi FIFO" });

    const linked = linkCourseConcepts(course.id);
    expect(linked.canonicalGroups).toBe(1);
    expect(linked.linkedCount).toBe(2);

    const d1 = getConceptDetail(c1.id).concept;
    const d2 = getConceptDetail(c2.id).concept;
    const d3 = getConceptDetail(c3.id).concept;
    expect(d1.canonicalConceptId).toBeTruthy();
    expect(d1.canonicalConceptId).toBe(d2.canonicalConceptId);
    expect(d3.canonicalConceptId).toBeNull();
  });
});

describe("Phase 2: Evidence Ledger, Calibration κ & Verification Invariants", () => {
  it("never grants verified mastery for assisted events, escape hatches, or short delays", () => {
    const concept = createManualConcept({
      documentId: docId1,
      title: "Ngăn xếp LIFO",
    });
    const t0 = Date.UTC(2026, 11, 1, 9, 0, 0);

    // Assisted / Escape hatch cannot reach verified or practicing
    const esc = recordLearningEvidence(
      {
        conceptId: concept.id,
        documentId: docId1,
        eventType: "escape_hatch",
        assisted: true,
        outcomeScore: 1,
      },
      t0
    );
    expect(esc.concept?.masteryTier).toBe("fragile");
    expect(esc.concept?.unassistedStreak).toBe(0);

    // Immediate unassisted transfer (delay = 0h) -> practicing only
    const immediate = recordLearningEvidence(
      {
        conceptId: concept.id,
        documentId: docId1,
        eventType: "transfer_probe",
        assisted: false,
        confidenceLevel: 2,
        outcomeScore: 1,
        delayHoursSincePrev: 0,
      },
      t0 + HOUR_MS
    );
    expect(immediate.concept?.masteryTier).toBe("practicing");

    // Assisted transfer even after 10 days -> still NEVER verified
    const assistedDelayed = recordLearningEvidence(
      {
        conceptId: concept.id,
        documentId: docId1,
        eventType: "transfer_probe",
        assisted: true,
        outcomeScore: 1,
        delayHoursSincePrev: 240,
      },
      t0 + 10 * DAY_MS
    );
    expect(assistedDelayed.concept?.masteryTier).not.toBe("verified");

    // Genuine unassisted delayed retrieval >= 7d with prior transfer passed -> VERIFIED!
    const verified = recordLearningEvidence(
      {
        conceptId: concept.id,
        documentId: docId1,
        eventType: "flashcard_review",
        assisted: false,
        confidenceLevel: 3,
        outcomeScore: 0.95,
        delayHoursSincePrev: 170,
      },
      t0 + 18 * DAY_MS
    );
    expect(verified.concept?.masteryTier).toBe("verified");
    expect(verified.concept?.verifiedAt).toBe(t0 + 18 * DAY_MS);
  });

  it("isolates exam_cram cram_ready (24h) from deep_mastery verified (7d)", () => {
    const concept = createManualConcept({
      documentId: docId1,
      title: "Hàng đợi FIFO",
    });
    const t0 = Date.UTC(2026, 11, 1, 9, 0, 0);

    recordLearningEvidence(
      {
        conceptId: concept.id,
        documentId: docId1,
        eventType: "quiz_item",
        assisted: false,
        outcomeScore: 1,
        learningMode: "exam_cram",
      },
      t0
    );

    const cramReady = recordLearningEvidence(
      {
        conceptId: concept.id,
        documentId: docId1,
        eventType: "transfer_probe",
        assisted: false,
        outcomeScore: 0.9,
        delayHoursSincePrev: 30,
        learningMode: "exam_cram",
      },
      t0 + 30 * HOUR_MS
    );
    expect(cramReady.concept?.masteryTier).toBe("cram_ready");
    expect(cramReady.concept?.verifiedAt).toBeNull();
  });

  it("detects Illusion of Fluency (high confidence + low outcome) and enforces misconception guard", () => {
    const concept = createManualConcept({
      documentId: docId1,
      title: "Độ phức tạp O(log n)",
    });
    const t0 = Date.UTC(2026, 11, 1, 9, 0, 0);

    for (let i = 0; i < 6; i += 1) {
      recordLearningEvidence(
        {
          conceptId: concept.id,
          documentId: docId1,
          eventType: "quiz_item",
          assisted: false,
          confidenceLevel: 3, // 0.92 confidence
          outcomeScore: 0.1, // failed!
        },
        t0 + i * HOUR_MS
      );
    }

    const detail = getConceptDetail(concept.id).concept;
    expect(detail.overconfidenceBias).toBeGreaterThan(0.25);
    expect(computeCalibrationKappa(detail.brierScoreEma)).toBe(0);
    expect(detail.masteryTier).toBe("fragile");

    // Misconception deduplication & lifecycle
    const m1 = recordMisconception({
      conceptId: concept.id,
      documentId: docId1,
      patternSummary: "Nhầm log cơ số 2 với tuyến tính",
      correctModel: "Chia đôi không gian tìm kiếm ở mỗi bước.",
      sourceType: "quiz",
    });
    const m2 = recordMisconception({
      conceptId: concept.id,
      documentId: docId1,
      patternSummary: "Nhầm log cơ số 2 với tuyến tính",
      sourceType: "feynman",
    });
    expect(m2.id).toBe(m1.id);

    const overview = getMasteryOverview({ documentId: docId1 });
    expect(overview.activeMisconceptionsCount).toBe(1);
    expect(overview.activeMisconceptions[0].occurrences).toBe(2);

    updateMisconceptionStatus(m1.id, "resolved");
    const afterResolve = getMasteryOverview({ documentId: docId1 });
    expect(afterResolve.activeMisconceptionsCount).toBe(0);
  });
});

describe("Phase 2: Thin API routes integration", () => {
  it("supports create, list, extract, evidence, patch misconception, and delete", async () => {
    const createRes = await createConceptRoute(
      new Request("http://localhost/api/concepts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: docId1,
          title: "Cây nhị phân tìm kiếm",
          shortDefinition: "Nhánh trái nhỏ hơn gốc, nhánh phải lớn hơn gốc.",
          unitIndex: 1,
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const createdId = (await createRes.json()).concept.id as string;

    const extractRes = await extractRoute(
      new Request("http://localhost/api/concepts/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: docId1, mode: "toc_fallback" }),
      })
    );
    expect(extractRes.status).toBe(200);
    expect((await extractRes.json()).source).toBe("toc_fallback");

    const evRes = await evidenceRoute(
      new Request("http://localhost/api/concepts/evidence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conceptId: createdId,
          documentId: docId1,
          eventType: "micro_retrieval",
          assisted: false,
          confidenceLevel: 2,
          outcomeScore: 0.9,
        }),
      })
    );
    expect(evRes.status).toBe(201);

    const miscRes = await evidenceRoute(
      new Request("http://localhost/api/concepts/evidence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "misconception",
          conceptId: createdId,
          documentId: docId1,
          patternSummary: "Nghĩ cây BST luôn cân bằng",
          sourceType: "quiz",
        }),
      })
    );
    const miscId = (await miscRes.json()).id as string;

    const patchRes = await patchConceptRoute(
      new Request(`http://localhost/api/concepts/${createdId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ misconceptionId: miscId, status: "resolved" }),
      }),
      { params: Promise.resolve({ id: createdId }) }
    );
    expect(patchRes.status).toBe(200);

    const detailRes = await getConceptRoute(
      new Request(`http://localhost/api/concepts/${createdId}`),
      { params: Promise.resolve({ id: createdId }) }
    );
    const detailJson = await detailRes.json();
    expect(detailJson.recentEvidence).toHaveLength(1);
    expect(detailJson.misconceptions[0].status).toBe("resolved");

    const listRes = await listConceptsRoute(
      new Request(`http://localhost/api/concepts?documentId=${docId1}`)
    );
    expect((await listRes.json()).totalConcepts).toBeGreaterThanOrEqual(2);

    const delRes = await deleteConceptRoute(
      new Request(`http://localhost/api/concepts/${createdId}`, { method: "DELETE" }),
      { params: Promise.resolve({ id: createdId }) }
    );
    expect(delRes.status).toBe(200);
  });
});
