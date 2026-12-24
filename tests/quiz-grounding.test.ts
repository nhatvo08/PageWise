import { afterEach, beforeEach, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getSqlite, resetDbForTests } from "@/db";
import { getDb, schema } from "@/db";
import { computeDocumentMastery } from "@/lib/learning/mastery";
import { ingestDocument } from "@/lib/adapters";
import { quizContext, verifyQuizSource } from "@/features/quiz/server";

let root: string;
const previous = process.env.PAGEWISE_DATA_DIR;
beforeEach(() => {
  resetDbForTests();
  root = fs.mkdtempSync(path.join(os.tmpdir(), "pw-test-"));
  process.env.PAGEWISE_DATA_DIR = root;
  getSqlite();
});
afterEach(() => {
  resetDbForTests();
  if (previous === undefined) delete process.env.PAGEWISE_DATA_DIR;
  else process.env.PAGEWISE_DATA_DIR = previous;
  fs.rmSync(root, { recursive: true, force: true });
});

it("rejects source claims outside the excerpts even before normalization", () => {
  const units = new Set<number>();
  quizContext([
    { unitIndex: 2, unitLabel: "Two", content: "[Three | unitIndex=3]\n" + "x".repeat(100) },
    { unitIndex: 3, unitLabel: "Three", content: "Outside the context" },
  ], 75, units);
  expect(verifyQuizSource({ unitIndex: 2 }, "book", units)).toBe(true);
  expect(verifyQuizSource({ unitIndex: 3 }, "book", units)).toBe(false);
  expect(verifyQuizSource({ unitIndex: 2, documentId: "other" }, "book", units)).toBe(false);
  expect(verifyQuizSource({}, "book", units)).toBe(false);
});

it("omits an unverified answer from mastery while retaining legacy evidence", async () => {
  const doc = await ingestDocument({ buffer: Buffer.from("# One\n\nSource"), fileName: "one.md" });
  const db = getDb();
  const now = Date.now();
  const questions = [
    { id: "legacy", unitIndex: 1, question: "Old" },
    { id: "bad", unitIndex: 1, question: "Wrong source", sourceVerified: false },
  ];
  db.insert(schema.quizzes).values({ id: "quiz", title: "Test", scopeLabel: "One",
    documentId: doc.id, questionsJson: JSON.stringify(questions), createdAt: now }).run();
  db.insert(schema.quizAttempts).values({ id: "attempt", quizId: "quiz", answersJson: "{}",
    resultsJson: JSON.stringify(questions.map((q, i) => ({
      questionId: q.id, isCorrect: !i, score: 1 - i, feedback: "", gradingStatus: "graded",
    }))), score: 1, maxScore: 2, createdAt: now }).run();
  const unit = computeDocumentMastery(doc.id).units.find(u => u.unitIndex === 1);
  expect(unit).toMatchObject({ quizTotal: 1, quizCorrect: 1 });
});
