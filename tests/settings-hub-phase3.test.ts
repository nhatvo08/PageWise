import { describe, expect, it } from "vitest";
import { settingsRegistry } from "@/core";
import {
  DEFAULT_FSRS_ADVANCED_SETTINGS,
  DEFAULT_KNOWLEDGE_WORKSPACE_SETTINGS,
  DEFAULT_RAG_SETTINGS,
  parseFsrsAdvancedSettings,
  parseKnowledgeWorkspaceSettings,
  parseRagSettings,
} from "@/features/settings";
import { fuseWithRrf } from "@/lib/ai/retrieval/hybrid";
import type { RetrievedChunk } from "@/lib/ai/retrieval/types";
import {
  createInitialFsrsState,
  parseFsrsWeights,
  previewNextIntervals,
  scheduleFlashcardReview,
} from "@/lib/learning/fsrs";
import { computeQuizDecayFactor } from "@/lib/learning/mastery";
import { buildStudyPlan } from "@/lib/learning/study-plan";

function makeChunk(id: number, source: "fts" | "vector"): RetrievedChunk {
  return {
    id,
    unitIndex: 1,
    unitLabel: "Unit 1",
    heading: `Heading ${id}`,
    content: `Chunk ${id}`,
    chunkIndex: id,
    score: 0.5,
    source,
  };
}

describe("Settings Hub Phase 3 — RAG, FSRS Advanced & Workspace Tuning", () => {
  it("clamps invalid values safely across all Phase 3 parsers", () => {
    const rag = parseRagSettings(
      JSON.stringify({
        rrfK: 9999,
        vectorWeight: -5,
        ftsWeight: 10,
        chunkSizeChars: 10,
        ocrLanguage: "vi+en",
      })
    );
    expect(rag.rrfK).toBe(200);
    expect(rag.vectorWeight).toBe(0.1);
    expect(rag.ftsWeight).toBe(5);
    expect(rag.chunkSizeChars).toBe(400);
    expect(rag.ocrLanguage).toBe("vi+en");
    expect(parseRagSettings("bad-json")).toEqual(DEFAULT_RAG_SETTINGS);

    const fsrsAdv = parseFsrsAdvancedSettings(
      JSON.stringify({
        requestRetention: 1.5,
        maximumInterval: 5,
        leechAction: "suspend",
        studyPlanMaxSteps: 20,
      })
    );
    expect(fsrsAdv.requestRetention).toBe(0.99);
    expect(fsrsAdv.maximumInterval).toBe(30);
    expect(fsrsAdv.leechAction).toBe("suspend");
    expect(fsrsAdv.studyPlanMaxSteps).toBe(8);
    expect(parseFsrsAdvancedSettings(undefined)).toEqual(
      DEFAULT_FSRS_ADVANCED_SETTINGS
    );

    const ws = parseKnowledgeWorkspaceSettings(
      JSON.stringify({
        readerDefaultHighlightColor: "purple",
        readerDefaultSplitRatio: 99,
        graphChargeStrength: -1000,
        courseDefaultAudioLength: "deep",
      })
    );
    expect(ws.readerDefaultHighlightColor).toBe("purple");
    expect(ws.readerDefaultSplitRatio).toBe(80);
    expect(ws.graphChargeStrength).toBe(-600);
    expect(ws.courseDefaultAudioLength).toBe("deep");
    expect(parseKnowledgeWorkspaceSettings("{}")).toEqual(
      DEFAULT_KNOWLEDGE_WORKSPACE_SETTINGS
    );
  });

  it("registers Phase 3 keys in the Core Settings Registry with reindex flag on RAG", () => {
    const ragDef = settingsRegistry.require("ragSettings");
    expect(ragDef.requiresReindex).toBe(true);
    expect(ragDef.scopes).toContain("course");
    expect(ragDef.scopes).toContain("document");

    expect(settingsRegistry.has("fsrsAdvancedSettings")).toBe(true);
    expect(settingsRegistry.has("knowledgeWorkspaceSettings")).toBe(true);
  });

  it("applies custom RRF weights and K inside fuseWithRrf", () => {
    const fts = [makeChunk(1, "fts")];
    const vec = [makeChunk(2, "vector")];

    // Default vector weight (1.15) > FTS weight (1.0) -> chunk 2 ranks first
    const defRanked = fuseWithRrf(fts, vec, 2);
    expect(defRanked[0].id).toBe(2);

    // Custom high FTS weight -> chunk 1 ranks first
    const ftsHeavy = fuseWithRrf(fts, vec, 2, {
      rrfK: 20,
      ftsWeight: 3.0,
      vectorWeight: 0.5,
    });
    expect(ftsHeavy[0].id).toBe(1);
    expect(ftsHeavy[0].score).toBeGreaterThan(ftsHeavy[1].score);
  });

  it("validates FSRS custom weights and schedules with tuned retention & max interval", () => {
    expect(parseFsrsWeights("")).toBeUndefined();
    expect(parseFsrsWeights("1,2,3")).toBeUndefined();
    const w21 = Array.from({ length: 21 }, (_, i) => Number((0.4 + i * 0.05).toFixed(2)));
    expect(parseFsrsWeights(w21.join(","))).toHaveLength(21);

    const now = new Date("2026-01-01T00:00:00Z");
    const card = createInitialFsrsState(now);
    const highRet = scheduleFlashcardReview(card, "easy", now, {
      requestRetention: 0.98,
      maximumInterval: 60,
      enableFuzz: false,
      enableShortTerm: false,
    });
    const lowRet = scheduleFlashcardReview(card, "easy", now, {
      requestRetention: 0.75,
      maximumInterval: 36500,
      enableFuzz: false,
      enableShortTerm: false,
    });
    expect(highRet.dueAt).toBeLessThanOrEqual(lowRet.dueAt);

    const preview = previewNextIntervals(card, now, {
      requestRetention: 0.9,
      maximumInterval: 30,
    });
    expect(preview.again).toBeTruthy();
    expect(preview.easy).toBeTruthy();
  });

  it("applies custom decay settings and study plan limits", () => {
    const now = 100 * 86_400_000;
    const oldAttempt = 0; // 100 days ago
    expect(computeQuizDecayFactor(oldAttempt, now)).toBe(0.72);
    expect(
      computeQuizDecayFactor(oldAttempt, now, {
        graceDays: 120,
        ratePerDay: 0.02,
        floor: 0.5,
      })
    ).toBe(1);
    expect(
      computeQuizDecayFactor(oldAttempt, now, {
        graceDays: 10,
        ratePerDay: 0.02,
        floor: 0.5,
      })
    ).toBe(0.5);

    const { studyPlan } = buildStudyPlan([], undefined, 1, 5, 10, 60, {
      maxSteps: 1,
      minutesPerCard: 1.0,
    });
    expect(studyPlan).toHaveLength(1);
    expect(studyPlan[0].kind).toBe("review_flashcards");
    expect(studyPlan[0].estimatedMinutes).toBe(10);
  });
});
