import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { resetDbForTests } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import {
  buildCourseGenerationContext,
  createCourse,
  getCourseDetail,
  parseCourseCommand,
  repairCrossDocCitationIndex,
} from "@/features/courses/server";
import { DEFAULT_PROVIDER_OPTIONS } from "@/lib/ai/provider-options";
import type { ResolvedProviderConfig } from "@/lib/ai/provider-factory";

const MOCK_PROVIDER: ResolvedProviderConfig = {
  id: "mock",
  name: "Mock Provider",
  providerType: "openai",
  apiKey: "test-key",
  baseUrl: "",
  model: "gpt-4o",
  embeddingModel: "text-embedding-3-small",
  temperature: 0.3,
  maxTokens: 4096,
  options: { ...DEFAULT_PROVIDER_OPTIONS, contextWindow: 128_000 },
};

describe("Course Quality Pipelines: Intent-Aware Context & Slash Blueprints", () => {
  let tmpDir: string;
  let docA: string;
  let docB: string;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-course-qual-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();

    const a = await ingestDocument({
      buffer: Buffer.from(
        "# Machine Learning\n\n## Chapter 1: Gradient Descent\nStochastic gradient descent updates parameters using mini-batches to optimize loss functions.\n\n## Chapter 2: Regularization\nL2 regularization (weight decay) penalizes large weights to reduce overfitting.",
        "utf8"
      ),
      fileName: "ml_textbook.md",
    });
    const b = await ingestDocument({
      buffer: Buffer.from(
        "# ML Slides\n\n## Lecture 3: Adam Optimizer\nAdam combines momentum and adaptive learning rates per parameter.",
        "utf8"
      ),
      fileName: "ml_slides.md",
    });
    docA = a.id;
    docB = b.id;
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("builds intent-aware multi-source context with TOC map, focus hits, and citation auto-repair", async () => {
    const course = createCourse({
      title: "Machine Learning",
      description: "ML Fundamentals",
      color: "#2563eb",
      documentIds: [docA, docB],
    });
    const detail = getCourseDetail(course.id);

    const ctx = await buildCourseGenerationContext({
      course: detail,
      targetDocIds: [docA, docB],
      providerCfg: MOCK_PROVIDER,
      focusQuery: "Adam Optimizer adaptive learning rates",
      includeWeakSpots: true,
    });

    expect(ctx.citations.length).toBeGreaterThanOrEqual(2);
    expect(ctx.numberedContext).toContain("Adam");
    expect(ctx.docCatalog).toContain(docA);
    expect(ctx.docCatalog).toContain(docB);

    const repaired = repairCrossDocCitationIndex(
      ctx.registry,
      999,
      "Adam combines momentum adaptive learning rates"
    );
    expect(repaired).toBeGreaterThanOrEqual(1);
    expect(repaired).toBeLessThanOrEqual(ctx.registry.size);
  });

  it("expands slash commands into rich tool-guided prompt blueprints", () => {
    const compare = parseCourseCommand("/compare SGD vs Adam", "en");
    expect(compare.deep).toBe(false);
    expect(compare.message).toContain("compare_sources_on_topic");
    expect(compare.message).toContain("SGD vs Adam");

    const contradictions = parseCourseCommand("/contradictions regularization", "vi");
    expect(contradictions.message).toContain("compare_sources_on_topic");

    const flashcards = parseCourseCommand("/flashcards Adam", "en");
    expect(flashcards.message).toContain("propose_course_flashcards");

    const deep = parseCourseCommand("/deep-research optimizers", "en");
    expect(deep.deep).toBe(true);
    expect(deep.message).toBe("optimizers");
  });
});
