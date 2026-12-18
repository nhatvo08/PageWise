import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import {
  extractJsonPayload,
  sanitizeMermaidDiagram,
} from "@/lib/ai/structured";
import {
  formatClozeFront,
  formatClozeBack,
  hasClozeSyntax,
  isDuplicateCard,
} from "@/lib/learning/cloze";
import {
  buildLearnerProfilePrompt,
  getLearnerProfile,
} from "@/lib/ai/learner-profile";
import {
  formatTocOutline,
  getDocumentEmbeddingStats,
  getStratifiedDocumentChunks,
} from "@/lib/ai/retrieval";
import { getActiveFastProvider } from "@/lib/ai/provider-factory";
import { computeDocumentMastery } from "@/lib/learning/mastery";
import { createInitialFsrsState } from "@/lib/learning/fsrs";

describe("AI Upgrade Utilities (Structured JSON, Mermaid, Cloze, Dedup)", () => {
  it("extracts balanced JSON objects and arrays even with prose, fences, and braces in strings", () => {
    const rawObj = `Here is the result:\n\`\`\`json\n{"title": "Test {brace}", "items": [1, 2,],}\n\`\`\`\nHope this helps!`;
    const extracted = extractJsonPayload(rawObj, "object");
    expect(extracted).toBeTruthy();
    const parsed = JSON.parse(extracted!);
    expect(parsed.title).toBe("Test {brace}");
    expect(parsed.items).toEqual([1, 2]);

    const rawArr = `Output:\n[{"front":"Q1","back":"A[1]"},{"front":"Q2","back":"A2",}]`;
    const arrStr = extractJsonPayload(rawArr, "array");
    expect(arrStr).toBeTruthy();
    expect(JSON.parse(arrStr!)).toHaveLength(2);
  });

  it("sanitizes unsafe Mermaid labels and handles non-mermaid fallbacks", () => {
    const dirty = '```mermaid\nflowchart LR\n  Root["Main [Topic]"] --> A["Branch <1>"]\n```';
    const clean = sanitizeMermaidDiagram(dirty, "Fallback");
    expect(clean).toContain('Root["Main (Topic)"]');
    expect(clean).toContain('A["Branch \'1\'"]');

    const fallback = sanitizeMermaidDiagram("Sorry I cannot draw that.", "My Book");
    expect(fallback).toContain("flowchart LR");
    expect(fallback).toContain("My Book");
  });

  it("formats Cloze flashcards and detects near-duplicate cards", () => {
    const raw = "Thuật toán {{c1::FSRS::thuật toán ôn tập}} giúp tối ưu hóa {{c2::spaced repetition}}.";
    expect(hasClozeSyntax(raw)).toBe(true);
    expect(formatClozeFront(raw)).toContain("[... (thuật toán ôn tập)]");
    expect(formatClozeFront(raw)).toContain("[...]");
    expect(formatClozeBack(raw)).toContain("**FSRS**");
    expect(formatClozeBack(raw)).toContain("**spaced repetition**");

    const existing = [
      "What is the primary goal of the FSRS spaced repetition algorithm?",
      "Explain convolutional neural networks in computer vision.",
    ];
    expect(
      isDuplicateCard(
        "What is the primary goal of FSRS spaced repetition algorithm?",
        existing
      )
    ).toBe(true);
    expect(
      isDuplicateCard("How does Raft achieve distributed consensus?", existing)
    ).toBe(false);
  });
});

describe("Learner Profile, Fast Provider Routing, Deep RAG & Study Coach Mastery", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-ai-up-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("reads Learner Profile from app_settings and builds personalized Vietnamese prompt", () => {
    const db = getDb();
    const now = Date.now();
    const entries = [
      ["learnerLevel", "advanced"],
      ["explanationStyle", "concise"],
      ["preserveEnglishTerms", "true"],
      ["customStudyInstructions", "Focus on distributed systems trade-offs"],
    ];
    for (const [key, value] of entries) {
      db.insert(schema.appSettings).values({ key, value, updatedAt: now }).run();
    }

    const profile = getLearnerProfile();
    expect(profile.level).toBe("advanced");
    expect(profile.style).toBe("concise");
    expect(profile.preserveEnglishTerms).toBe(true);
    expect(profile.customInstructions).toContain("distributed systems");

    const promptVi = buildLearnerProfilePrompt(profile, "vi");
    expect(promptVi).toContain("Chuyên sâu");
    expect(promptVi).toContain("GIỮ NGUYÊN");
    expect(promptVi).toContain("distributed systems");
  });

  it("routes Fast AI provider cleanly and falls back to Default Chat when unset", () => {
    const db = getDb();
    const now = Date.now();
    db.insert(schema.aiProviders)
      .values({
        id: "prov_main",
        name: "Main",
        providerType: "openai",
        model: "gpt-4o",
        isDefaultChat: 1,
        isDefaultFast: 0,
        isDefaultEmbedding: 0,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    // No fast provider configured -> falls back to Default Chat
    expect(getActiveFastProvider()?.id).toBe("prov_main");

    db.insert(schema.aiProviders)
      .values({
        id: "prov_fast",
        name: "Fast",
        providerType: "google",
        model: "gemini-2.5-flash",
        isDefaultChat: 0,
        isDefaultFast: 1,
        isDefaultEmbedding: 0,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    expect(getActiveFastProvider()?.id).toBe("prov_fast");
    expect(getActiveFastProvider()?.model).toBe("gemini-2.5-flash");
  });

  it("samples stratified chunks across long documents and computes Study Coach mastery & weak spots", async () => {
    const sections = Array.from({ length: 8 }, (_, idx) => {
      return `## Chương ${idx + 1}: Chủ đề ${idx + 1}\nNội dung chi tiết của chương ${idx + 1} về kiến trúc hệ thống và tối ưu hóa hiệu năng trong thực tế.`;
    }).join("\n\n");

    const ingested = await ingestDocument({
      buffer: Buffer.from(`# Sách Kiến Trúc\n\n${sections}`, "utf8"),
      fileName: "arch.md",
    });

    const sampled = getStratifiedDocumentChunks(ingested.id, 4);
    expect(sampled.length).toBe(4);
    expect(sampled[0].unitIndex).toBeLessThan(sampled[sampled.length - 1].unitIndex);

    const tocStr = formatTocOutline(
      JSON.stringify([
        { title: "Chương 1", unitIndex: 1, level: 1 },
        { title: "Chương 2", unitIndex: 2, level: 1 },
      ])
    );
    expect(tocStr).toContain("[Mục 1] Chương 1");

    const embedStats = getDocumentEmbeddingStats(ingested.id);
    expect(embedStats.totalChunks).toBeGreaterThan(0);
    expect(embedStats.embeddedChunks).toBe(0);

    // Insert quiz mistake on Unit 2 + single correct response on Unit 1 + Feynman check on Unit 2 + lapsed flashcard on Unit 2
    const db = getDb();
    const now = Date.now();
    db.insert(schema.quizzes)
      .values({
        id: "quiz_1",
        documentId: ingested.id,
        title: "Kiểm tra Chương 1-2",
        scopeLabel: "Mục 1-2",
        questionsJson: JSON.stringify([
          {
            id: "q1",
            type: "mcq",
            question: "Câu hỏi chương 1",
            correctAnswer: "A",
            explanation: "",
            unitIndex: 1,
            unitLabel: "Mục 1",
          },
          {
            id: "q2",
            type: "mcq",
            question: "Câu hỏi chương 2 về đồng thuận",
            correctAnswer: "B",
            explanation: "",
            unitIndex: 2,
            unitLabel: "Mục 2",
          },
        ]),
        createdAt: now,
      })
      .run();

    db.insert(schema.quizAttempts)
      .values({
        id: "att_1",
        quizId: "quiz_1",
        answersJson: JSON.stringify({ q1: "A", q2: "C" }),
        resultsJson: JSON.stringify([
          { questionId: "q1", isCorrect: true, score: 1, feedback: "OK" },
          { questionId: "q2", isCorrect: false, score: 0, feedback: "Sai" },
        ]),
        score: 1,
        maxScore: 2,
        createdAt: now,
      })
      .run();

    db.insert(schema.feynmanChecks)
      .values({
        id: "feyn_1",
        documentId: ingested.id,
        noteId: null,
        unitIndex: 2,
        unitLabel: "Mục 2",
        score: 52,
        verdict: "Còn thiếu cơ chế chính",
        feedbackMarkdown: "...",
        createdAt: now,
      })
      .run();

    const fsrs = createInitialFsrsState(new Date(now));
    db.insert(schema.flashcards)
      .values({
        id: "card_1",
        documentId: ingested.id,
        front: "Khái niệm khó ở chương 2",
        back: "Giải thích",
        cardType: "qa",
        unitIndex: 2,
        unitLabel: "Mục 2",
        ...fsrs,
        lapses: 3,
        createdAt: now,
      })
      .run();

    const mastery = computeDocumentMastery(ingested.id);
    expect(mastery.weakSpotCount).toBe(1);
    expect(mastery.weakSpots[0].unitIndex).toBe(2);
    expect(mastery.weakSpots[0].status).toBe("weak");
    expect(mastery.weakSpots[0].latestFeynmanScore).toBe(52);
    expect(mastery.weakSpots[0].flashcardsLapses).toBe(3);

    const unit1 = mastery.units.find((u) => u.unitIndex === 1);
    // A single correct response is positive but insufficient for confident mastery.
    expect(unit1?.status).toBe("developing");
    expect(unit1?.masteryScore).toBe(100);
  });
});
