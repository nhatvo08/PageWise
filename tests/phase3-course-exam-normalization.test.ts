import { generateQuiz, generateQuizSchema } from "@/features/quiz/server";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { resetDbForTests } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { createCourse } from "@/features/courses/server";
import { generateCourseExam } from "@/features/courses/server";

const examState = vi.hoisted(() => ({
  reply: "{}",
}));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>();
  return {
    ...actual,
    generateText: vi.fn(async () => {
      if (examState.reply === "__FAIL__") throw new Error("provider down");
      return { text: examState.reply };
    }),
  };
});

vi.mock("@/lib/ai/provider-factory", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/ai/provider-factory")>();
  return {
    ...actual,
    getActiveChatProvider: () => ({
      id: "provider_mock",
      name: "Mock Provider",
      providerType: "openai-compatible",
      baseUrl: "https://example.com/v1",
      apiKey: "sk-test",
      model: "gpt-4o",
      embeddingModel: "",
      temperature: 0.3,
      maxTokens: 1000,
      isDefaultChat: 1,
      isDefaultFast: 0,
      isDefaultEmbedding: 0,
    }),
    getActiveFastProvider: () => null,
    createLanguageModelFromConfig: () => ({}) as never,
    getEffectiveMaxTokens: () => 1000,
  };
});

describe("Phase 3 course exam normalization", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-p3-exam-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("checks a model's original unit and document before single-unit normalization", async () => {
    const doc = await ingestDocument({ buffer: Buffer.from("# Lesson\n\nTrusted source text."), fileName: "lesson.md" });
    examState.reply = JSON.stringify({
      title: "Sources",
      questions: [1, 42, 1].map((unitIndex, i) => ({
        type: "open", question: "Explain source " + i, correctAnswer: "Text",
        documentId: i === 2 ? "unrelated" : doc.id, unitIndex,
      })),
    });
    const quiz = await generateQuiz(generateQuizSchema.parse({ documentId: doc.id, scope: "unit", count: 3 }));
    expect(quiz.questions.map(q => q.sourceVerified)).toEqual([true, false, false]);
  });

  it("uses the shared quiz normalizer for course exams instead of trusting raw LLM MCQ fields", async () => {
    const doc = await ingestDocument({
      buffer: Buffer.from(
        "# Course Source\n\n## Unit 1\nFirst unit content.\n\n## Unit 2\nSecond unit content.",
        "utf8"
      ),
      fileName: "course-exam.md",
    });
    const course = createCourse({
      title: "Mock Course",
      description: "",
      color: "#2563eb",
      documentIds: [doc.id],
    });
    examState.reply = JSON.stringify({
      title: "Mock Exam",
      questions: [
        {
          type: "mcq",
          question: "Malformed MCQ with missing answer",
          options: ["One", "Two", "Three"],
          correctAnswer: "E",
          explanation: "No matching option",
          bloomLevel: "understand",
          sourceDocumentId: doc.id,
          unitIndex: 1,
          unitLabel: "Unit 1",
        },
        {
          type: "mcq",
          question: "Valid letter-answer MCQ",
          options: ["Alpha", "Beta", "Gamma"],
          correctAnswer: "B",
          explanation: "Beta is correct",
          bloomLevel: "understand",
          sourceDocumentId: doc.id,
          unitIndex: 1,
          unitLabel: "Unit 1",
        },
        {
          type: "open",
          question: "Explain the concept in your own words.",
          correctAnswer: "Reference answer",
          explanation: "",
          bloomLevel: "understand",
          sourceDocumentId: doc.id,
          unitIndex: 2,
          unitLabel: "Unit 2",
        },
      ],
    });

    const exam = await generateCourseExam(course.id, {
      count: 3,
      quizType: "mixed",
      bloomLevel: "understand",
      focusWeakSpots: false,
      documentIds: [doc.id],
      locale: "en",
    });

    expect(exam.questions).toHaveLength(3);
    // Unresolvable MCQ becomes an open question instead of defaulting to option A.
    expect(exam.questions[0].type).toBe("open");
    expect(exam.questions[0].options).toBeUndefined();
    expect(exam.questions[0].correctAnswer).toBe("E");

    // Valid MCQ letter answer is resolved to the exact option text.
    expect(exam.questions[1].type).toBe("mcq");
    expect(exam.questions[1].correctAnswer).toBe("Beta");
    expect(exam.questions[1].options).toContain("Beta");
    expect(exam.questions[1].sourceDocumentId).toBe(doc.id);
    expect(exam.questions[1].sourceVerified).toBe(true);

    // Requesting only open questions converts any valid MCQ to open too.
    const openExam = await generateCourseExam(course.id, {
      count: 3,
      quizType: "open",
      bloomLevel: "understand",
      focusWeakSpots: false,
      documentIds: [doc.id],
      locale: "en",
    });
    expect(openExam.questions.every((q) => q.type === "open")).toBe(true);
    expect(openExam.questions.every((q) => q.options === undefined)).toBe(true);
    expect(openExam.questions[1].correctAnswer).toBe("Beta");
  });
});
