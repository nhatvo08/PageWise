import "./helpers/legacy-route-context";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getDb, schema, resetDbForTests } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { getTodayKey } from "@/lib/utils";
import { computeDocumentMastery } from "@/lib/learning/mastery";
import { GET as library } from "@/app/api/documents/route";
import { gradeQuizAttempt, listQuizzes, generateQuiz, generateQuizSchema } from "@/features/quiz/server";
import {
  createCourse, getCourseDetail, listCourses, listExamSessions, submitExamSession,
  startExamSession, courseExamRequestSchema,
} from "@/features/courses/server";
import { createFlashcard, listFlashcards, updateOrReviewFlashcard } from "@/features/flashcards/server";
import { nextWakeTime, reviewQueue } from "@/features/flashcards";
import { draftKey, restoreExamDraft, type CourseExamSession } from "@/features/courses";
import { normalizeLibraryText, uploadFiles } from "@/features/library";
import { importLibraryUrl, importUrlSchema } from "@/features/library/server";

const ai = vi.hoisted(() => ({ enabled: false, generate: vi.fn() }));
vi.mock("@/lib/ai/provider-factory", async original => ({
  ...await original<typeof import("@/lib/ai/provider-factory")>(),
  getActiveChatProvider: () => ai.enabled ? { providerType: "openai" } : null,
  getActiveFastProvider: () => null,
  createLanguageModelFromConfig: () => ({}),
}));
vi.mock("@/lib/ai/structured", async original => ({
  ...await original<typeof import("@/lib/ai/structured")>(),
  generateStructuredJson: ai.generate,
}));

const mcq = {
  id: "q1", type: "mcq", question: "Ngăn xếp hoạt động theo nguyên tắc nào?",
  options: ["LIFO", "FIFO"], correctAnswer: "LIFO", explanation: "Vào sau ra trước.",
  unitIndex: 1, unitLabel: "Mục 1",
};
const open = { ...mcq, id: "q2", type: "open", question: "Ví dụ về ngăn xếp?", correctAnswer: "Hoàn tác", options: undefined };
let tmp: string;
let documentId: string;
const env = process.env.PAGEWISE_DATA_DIR;
beforeEach(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pw-flow-"));
  process.env.PAGEWISE_DATA_DIR = tmp;
  resetDbForTests();
  ai.enabled = false;
  ai.generate.mockReset();
  const doc = await ingestDocument({
    buffer: Buffer.from("# Cấu trúc dữ liệu\n\n## Ngăn xếp\nNgăn xếp dùng LIFO.\n\n## Hàng đợi\nHàng đợi dùng FIFO."),
    fileName: "Cấu trúc dữ liệu.md",
  });
  documentId = doc.id;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 16, 10));
});
afterEach(() => {
  vi.useRealTimers();
  resetDbForTests();
  if (env === undefined) delete process.env.PAGEWISE_DATA_DIR;
  else process.env.PAGEWISE_DATA_DIR = env;
  fs.rmSync(tmp, { recursive: true, force: true });
});

function setting(key: string, value: string) {
  getDb().insert(schema.appSettings).values({ key, value, updatedAt: Date.now() })
    .onConflictDoUpdate({ target: schema.appSettings.key, set: { value } }).run();
}
function quiz(questions: unknown[]) {
  getDb().insert(schema.quizzes).values({
    id: "quiz", documentId, title: "Tự kiểm tra", scopeLabel: "Mục 1",
    questionsJson: JSON.stringify(questions), createdAt: Date.now(),
  }).run();
}
function grade(answers: Record<string, string>, retryAttemptId?: string) {
  return gradeQuizAttempt({ quizId: "quiz", locale: "vi", answers, retryAttemptId });
}
function card(i: number, id = documentId) {
  return createFlashcard({
    documentId: id, unitIndex: 1, unitLabel: "Mục 1",
    front: "Ngăn xếp " + i, back: "LIFO", cardType: "qa",
  });
}
function course(documentIds = [documentId]) {
  return createCourse({ title: "Tin học", description: "", color: "#2563eb", documentIds });
}

it("retries only unanswered grades with original answers, preserving the attempt and valid results", async () => {
  quiz([mcq, open, { ...open, id: "q3" }]);
  ai.enabled = true;
  ai.generate.mockResolvedValueOnce({ data: [{ id: "q2", score: 1, isCorrect: true, feedback: "OK" }] });
  const initial = await grade({ q1: "LIFO", q2: "Đáp án đã chấm", q3: "Hoàn tác" });
  expect(initial).toMatchObject({ score: 2, maxScore: 2 });
  expect(initial.results[2].gradingStatus).toBe("failed");
  ai.generate.mockResolvedValueOnce({ data: [{ id: "q3", score: 1, isCorrect: true, feedback: "OK" }] });
  vi.advanceTimersByTime(1000);
  const retry = await grade({ q1: "FIFO", q3: "changed" }, initial.id);
  const prompt = ai.generate.mock.calls[1][0].prompt;
  expect(prompt).toContain("Hoàn tác");
  expect(prompt).not.toContain("Đáp án đã chấm");
  expect(retry).toMatchObject({ id: initial.id, createdAt: initial.createdAt, answers: initial.answers, score: 3, maxScore: 3 });
  expect(listQuizzes(documentId)[0].attemptCount).toBe(1);
  expect(computeDocumentMastery(documentId).units[0].status).toBe("strong");
});

it("distinguishes an outage from a blank answer, keeping the last valid evidence per question", async () => {
  quiz([open]);
  expect((await grade({ q2: "X" })).maxScore).toBe(0);
  expect(computeDocumentMastery(documentId).testedUnitsCount).toBe(0);
  const wrong = await grade({ q2: " " });
  expect(wrong).toMatchObject({ score: 0, maxScore: 1 });
  const pending = await grade({ q2: "Hoàn tác" });
  expect(listQuizzes(documentId)[0]).toMatchObject({ attemptCount: 3, latestAttempt: { id: pending.id, maxScore: 0 } });
  expect(computeDocumentMastery(documentId).weakSpots[0]).toMatchObject({
    quizTotal: 1, quizCorrect: 0, fallbackQuizAt: wrong.createdAt,
  });
  ai.enabled = true;
  ai.generate.mockResolvedValueOnce({ data: [{ id: "q2", score: 1, isCorrect: true, feedback: "OK" }] });
  await grade({}, pending.id);
  const unit = computeDocumentMastery(documentId).units[0];
  expect(unit.fallbackQuizAt).toBeUndefined();
  expect(unit).toMatchObject({ quizTotal: 1, quizCorrect: 1, status: "developing" });
});

it("includes the selected weak topic in the prompt and keeps the resulting quiz on that unit", async () => {
  quiz([mcq, { ...mcq, id: "other", unitIndex: 2, question: "Unrelated question" }]);
  await grade({});
  ai.enabled = true;
  ai.generate.mockResolvedValueOnce({ data: { questions: [{ ...mcq, unitIndex: 999 }] } });
  const result = await generateQuiz(generateQuizSchema.parse({ documentId, scope: "unit", remedial: true }));
  const prompt = ai.generate.mock.calls[0][0].prompt;
  expect(prompt).toContain(mcq.question);
  expect(prompt).not.toContain("Unrelated question");
  expect(result.questions[0].unitIndex).toBe(1);
});

it("keeps the selected video range in the quiz and passes provider configuration", async () => {
  const lesson = await importLibraryUrl(importUrlSchema.parse({
    url: "https://youtu.be/arj7oStGLkU", videoMode: "captions",
    pastedText: "00:12 Introduction\n01:17.250 Selected part\n01:17.900 Next cue",
  }));
  ai.enabled = true;
  ai.generate.mockResolvedValueOnce({ data: { questions: [{ ...mcq, unitIndex: 1 }] } });
  const result = await generateQuiz(generateQuizSchema.parse({ documentId: lesson.id, scope: "unit", startUnit: 2 }));
  const request = ai.generate.mock.calls[0][0];
  expect(request.providerConfig).toMatchObject({ providerType: "openai" });
  expect(request.prompt).toContain("[01:17.250] Selected part");
    expect(request.prompt).toContain("Cite a real cue time");
    expect(request.prompt).toContain('"type":"open"');
    expect(request.prompt).toContain('"correctAnswer":"Concise reference answer"');
  expect(request.prompt).toContain("[01:17.900] Next cue");
  expect(result.questions[0]).toMatchObject({ unitIndex: 2, unitLabel: "01:17 – 01:22.900" });
  expect(result.scopeLabel).toContain("01:17 – 01:22.900");
});

it("reports timeout and invalid AI output without saving an empty quiz", async () => {
  ai.enabled = true;
  const input = generateQuizSchema.parse({ documentId, scope: "unit" });
  ai.generate.mockRejectedValueOnce(new DOMException("deadline", "TimeoutError"))
    .mockRejectedValueOnce(new Error("AI structured generation timed out"))
    .mockRejectedValueOnce(new Error("AI returned invalid structured output: private text"));
  for (const status of [504, 504, 502]) {
    await expect(generateQuiz(input)).rejects.toMatchObject({ status, message: expect.not.stringContaining("private text") });
  }
  expect(listQuizzes(documentId)).toHaveLength(0);
});

it("agrees across library, course, coach and queue at 0, 59 and 60 seconds, including a refetch", async () => {
  setting("fsrsDailyNewLimit", "1");
  const id = course().id;
  for (let i = 0; i < 4; i++) card(i);
  const first = listFlashcards({ documentId, dueOnly: true });
  expect(first.dueCount).toBe(1);
  const now = Date.now();
  updateOrReviewFlashcard(first.flashcards[0].id, { rating: "again" });
  for (const elapsed of [0, 59, 60]) {
    vi.setSystemTime(now + elapsed * 1000);
    const expected = elapsed === 60 ? 1 : 0;
    const queue = listFlashcards({ documentId });
    expect(queue.dueCount).toBe(expected);
    expect(reviewQueue(queue.flashcards)).toHaveLength(expected);
    if (!expected) expect(nextWakeTime(queue.flashcards)).toBe(now + 60000);
    const { stats } = await (await library()).json();
    const cardLimits = { waitingNew: 3, newStudiedToday: 1, newLimit: 1 };
    expect(stats).toMatchObject({ dueFlashcards: expected, waitingFlashcards: 3, cardLimits });
    for (const summary of [listCourses()[0], getCourseDetail(id).mastery, computeDocumentMastery(documentId)]) {
      expect(summary).toMatchObject({ dueFlashcardsCount: expected, cardLimits });
    }
  }
});

it("applies global limits once across documents, extending old reviews independently", async () => {
  const other = await ingestDocument({ buffer: Buffer.from("# Khác\nMục khác"), fileName: "other.md" });
  setting("fsrsDailyReviewLimit", "1");
  card(1);
  card(2, other.id);
  getDb().update(schema.flashcards).set({ state: 2 }).run();
  expect(course([documentId, other.id]).mastery.dueFlashcardsCount).toBe(1);
  expect(listFlashcards({ extraNew: 10 }).dailyStats).toMatchObject({ cappedDueCount: 1, waitingReview: 1 });
  expect(listFlashcards({ extraReview: 10 }).dueCount).toBe(2);
});

it("allows an already-counted same-day relearning step but keeps the other review capped", async () => {
  setting("fsrsDailyReviewLimit", "1");
  const first = card(1);
  card(2);
  getDb().update(schema.flashcards).set({
    state: 2, stability: 5, difficulty: 5, reps: 2, lastReviewAt: Date.now() - 86400000,
  }).run();
  const { flashcard } = updateOrReviewFlashcard(first.id, { rating: "again" });
  if (!flashcard) throw new Error("Missing review result");
  expect(flashcard.state).toBe(3);
  expect(listFlashcards({ documentId }).dueCount).toBe(0);
  vi.setSystemTime(flashcard.dueAt);
  const queue = listFlashcards({ documentId, dueOnly: true });
  expect(queue.dailyStats).toMatchObject({ reviewsDoneToday: 1, waitingReview: 1 });
  expect(queue.flashcards.map(c => c.id)).toEqual([first.id]);
  expect(computeDocumentMastery(documentId).dueFlashcardsCount).toBe(1);
  expect((await (await library()).json()).stats.dueFlashcards).toBe(1);
  expect(listFlashcards({ extraReview: 1 }).dueCount).toBe(2);
});

it.each([5, 10, 30, 480])("fits the main plan within %i minutes across two books without AI", async minutes => {
  const other = await ingestDocument({ buffer: Buffer.from("# Another\nSecond"), fileName: "other.md" });
  setting("dailyGoalMinutes", String(minutes));
  quiz([mcq]);
  await grade({});
  for (let i = 0; i < 4; i++) card(i);
  const db = getDb();
  db.insert(schema.readingLogs).values([documentId, other.id].map((id, i) => ({
    documentId: id, id: "log" + i, dateKey: getTodayKey(), updatedAt: Date.now(), durationSeconds: 60,
  }))).run();
  const report = computeDocumentMastery(documentId);
  expect(report).toMatchObject({ dailyGoalMinutes: minutes, remainingMinutes: minutes - 2, hasChatProvider: false });
  expect(report.studyPlan.length).toBeGreaterThan(0);
  expect(report.studyPlan.reduce((sum, s) => sum + s.estimatedMinutes, 0)).toBeLessThanOrEqual(minutes - 2);
  if (minutes < 30) expect(report.optionalSteps.length).toBeGreaterThan(0);
  db.update(schema.readingLogs).set({ durationSeconds: minutes * 30 }).run();
  expect(computeDocumentMastery(documentId)).toMatchObject({ studyPlan: [], remainingMinutes: 0, goalReached: true });
});

it("keeps the previous exam if generation fails and refuses invented source pairs", async () => {
  const id = course().id;
  const input = courseExamRequestSchema.parse({ documentIds: [documentId] });
  ai.enabled = true;
  ai.generate.mockResolvedValueOnce({ data: {
    title: "Exam",
    questions: [
      { ...mcq, sourceDocumentId: documentId },
      { ...mcq, sourceDocumentId: documentId, unitIndex: 999 },
      { ...open, sourceDocumentId: "unknown" },
    ],
  } });
  const previous = await startExamSession(id, input);
  expect(previous.exam.questions.map(q => q.sourceDocumentId)).toEqual([documentId, "", ""]);
  ai.generate.mockRejectedValueOnce(new Error("Offline"));
  await expect(startExamSession(id, input)).rejects.toThrow("Offline");
  expect(listExamSessions(id)).toEqual([previous]);
});

it("persists a submitted exam once, counting only verified MCQs in document progress", () => {
  const id = course().id;
  const exam = { title: "Ôn tập", questions: [
    { ...mcq, sourceDocumentId: documentId }, { ...open, sourceDocumentId: documentId },
    { ...mcq, sourceDocumentId: documentId, unitIndex: 999, id: "unknown" },
    { ...mcq, sourceDocumentId: "missing", id: "missing" },
  ] };
  getDb().insert(schema.courseExamSessions).values({
    id: "s1", courseId: id, examJson: JSON.stringify(exam), createdAt: Date.now(),
  }).run();
  expect(() => submitExamSession("other", "s1", {})).toThrow();
  const first = submitExamSession(id, "s1", { q1: "FIFO", q2: "Hoàn tác" });
  expect(submitExamSession(id, "s1", { q1: "LIFO" })).toEqual(first);
  expect(listExamSessions(id)).toEqual([first]);
  expect(first.answers.q2).toBe("Hoàn tác");
  expect(listQuizzes(documentId)).toHaveLength(1);
  expect(computeDocumentMastery(documentId).units[0]).toMatchObject({ quizTotal: 1, quizCorrect: 0 });
});

it("matches Vietnamese titles across accent, Đ, case and whitespace differences", () => {
  expect(normalizeLibraryText("  CẤU   trúc DỮ liệu ĐẸP ")).toBe("cau truc du lieu dep");
});


it("restores only matching draft answers and never replaces a submitted answer", () => {
  const row: CourseExamSession = {
    id: "s1", answers: {}, createdAt: 1, submittedAt: null,
    exam: { title: "Exam", questions: [{
      ...open, type: "open", sourceDocumentId: documentId, sourceDocumentTitle: "Book", bloomLevel: "apply",
    }] },
  };
  const storage = {
    getItem: (key: string) => key === draftKey("a", "s1") ? JSON.stringify({ q2: "Hoàn tác", other: "ignored" }) : null,
  };
  expect(restoreExamDraft("a", row, storage).answers).toEqual({ q2: "Hoàn tác" });
  expect(restoreExamDraft("b", row, storage)).toBe(row);
  expect(restoreExamDraft("a", { ...row, id: "s2" }, storage).answers).toEqual({});
  const submitted = { ...row, submittedAt: 2, answers: { q2: "submitted" } };
  expect(restoreExamDraft("a", submitted, storage)).toBe(submitted);
});

it("continues uploading after an error and retries only failed files", async () => {
  const files = ["a.md", "b.pdf", "c.txt"].map(name => new File([], name));
  const send = vi.fn(async (file: File) => {
    if (file === files[1]) throw new Error("Invalid PDF");
  });
  const result = await uploadFiles(files, send, "Failed");
  expect(send).toHaveBeenCalledTimes(3);
  expect(result.errors).toEqual(["b.pdf — Invalid PDF"]);
  const retry = vi.fn(async () => {});
  expect((await uploadFiles(result.failed, retry, "Failed")).errors).toEqual([]);
  expect(retry).toHaveBeenCalledExactlyOnceWith(files[1]);
});
