import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import {
  createNote,
  createNoteSchema,
  deleteNote,
  getNoteById,
  listNotesAndHighlights,
  updateNote,
  updateNoteSchema,
} from "@/features/notes/server";
import {
  batchCreateFlashcards,
  batchCreateFlashcardsSchema,
  createFlashcard,
  createFlashcardSchema,
  listFlashcards,
} from "@/features/flashcards/server";
import {
  gradeQuizAttempt,
  gradeQuizSchema,
  listQuizzes,
  type QuizQuestion,
} from "@/features/quiz/server";

describe("Feature services integration (notes, flashcards, quiz)", () => {
  let tmpDir: string;
  let docId: string;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-svc-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();

    const ingested = await ingestDocument({
      buffer: Buffer.from(
        "# Architecture Guide\n\n## Chapter 1\nVertical slices reduce merge conflicts across parallel AI development.\n",
        "utf8"
      ),
      fileName: "arch.md",
      folder: "Engineering",
      tags: ["arch"],
    });
    docId = ingested.id;
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("supports full CRUD, filtering, pinning, and deletion in notes service", () => {
    const created = createNote(
      createNoteSchema.parse({
        documentId: docId,
        title: "Vertical Slice Summary",
        content: "Keep feature modules isolated.",
        category: "key_idea",
        tags: ["architecture", "ai", "architecture"],
        unitIndex: 1,
        unitLabel: "Chapter 1",
        isPinned: true,
      })
    );

    expect(created.id).toMatch(/^note_/);
    expect(created.tags).toEqual(["architecture", "ai"]);
    expect(created.isPinned).toBe(true);

    const fetched = getNoteById(created.id);
    expect(fetched.title).toBe("Vertical Slice Summary");

    const updated = updateNote(
      created.id,
      updateNoteSchema.parse({
        title: "Updated Slice Summary",
        isPinned: false,
      })
    );
    expect(updated?.title).toBe("Updated Slice Summary");
    expect(updated?.isPinned).toBe(false);

    const listed = listNotesAndHighlights({
      documentId: docId,
      q: "updated slice",
      category: "key_idea",
      includeHighlights: true,
    });
    expect(listed.notes.length).toBe(1);
    expect(listed.highlights).toEqual([]);

    deleteNote(created.id);
    expect(() => getNoteById(created.id)).toThrow(/Note not found/);
  });

  it("creates manual and batch flashcards (including Cloze detection) and lists due cards", () => {
    const single = createFlashcard(
      createFlashcardSchema.parse({
        documentId: docId,
        front: "What does {{c1::Vertical Slice}} minimize?",
        back: "Cross-feature merge conflicts.",
        unitIndex: 1,
      })
    );
    expect(single.cardType).toBe("cloze");

    const batch = batchCreateFlashcards(
      batchCreateFlashcardsSchema.parse({
        action: "batch-create",
        documentId: docId,
        cards: [
          {
            front: "Why separate index.ts and server.ts?",
            back: "To keep client bundles free of server-only DB imports.",
          },
          {
            front: "Single source of truth for SQLite schema?",
            back: "Drizzle schema + versioned migrations.",
          },
        ],
      })
    );
    expect(batch.flashcards.length).toBe(2);

    const listed = listFlashcards({ documentId: docId, dueOnly: true });
    expect(listed.flashcards.length).toBe(3);
    expect(listed.dueCount).toBe(3);
    expect(listed.flashcards[0].nextIntervals.good).toBeTruthy();
  });

  it("grades MCQ quizzes deterministically and persists attempt history", async () => {
    const db = getDb();
    const questions: QuizQuestion[] = [
      {
        id: "q1",
        type: "mcq",
        question: "Which architecture best isolates parallel feature edits?",
        options: [
          "Single 5000-line file",
          "Feature-First Vertical Slices",
          "Global mutable variables",
          "Copy-pasted routes",
        ],
        correctAnswer: "Feature-First Vertical Slices",
        explanation: "Vertical slices keep feature code cohesive and isolated.",
        unitIndex: 1,
        unitLabel: "Chapter 1",
      },
      {
        id: "q2",
        type: "mcq",
        question: "Which tool manages SQLite migrations in PageWise?",
        options: ["Drizzle Kit", "Webpack", "PostCSS", "KaTeX"],
        correctAnswer: "a",
        explanation: "Drizzle Kit generates SQL migrations from Drizzle schema.",
        unitIndex: 1,
        unitLabel: "Chapter 1",
      },
    ];

    db.insert(schema.quizzes)
      .values({
        id: "quiz_test_1",
        documentId: docId,
        title: "Architecture Quiz",
        scopeLabel: "Mục 1 · Hiểu bài",
        questionsJson: JSON.stringify(questions),
        createdAt: Date.now(),
      })
      .run();

    const attempt = await gradeQuizAttempt(
      gradeQuizSchema.parse({
        quizId: "quiz_test_1",
        answers: {
          q1: "Feature-First Vertical Slices",
          q2: "Drizzle Kit",
        },
        locale: "en",
      })
    );

    expect(attempt.score).toBe(2);
    expect(attempt.maxScore).toBe(2);
    expect(attempt.results.every((r) => r.isCorrect)).toBe(true);

    const quizzes = listQuizzes(docId);
    expect(quizzes.length).toBe(1);
    expect(quizzes[0].attemptCount).toBe(1);
    expect(quizzes[0].latestAttempt?.score).toBe(2);
  });
});
