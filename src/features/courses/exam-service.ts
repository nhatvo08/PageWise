import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import { generateCourseExam } from "./rag-service";
import type { CourseExamRequestInput, CourseExamSession } from "./schemas";

const sessions = schema.courseExamSessions;
function decode(row: typeof sessions.$inferSelect): CourseExamSession {
  return {
    id: row.id, exam: JSON.parse(row.examJson),
    answers: JSON.parse(row.answersJson ?? "{}"),
    createdAt: row.createdAt, submittedAt: row.submittedAt,
  };
}

export function listExamSessions(courseId: string) {
  return getDb().select().from(sessions).where(eq(sessions.courseId, courseId))
    .orderBy(desc(sessions.createdAt)).all().map(decode);
}

export async function startExamSession(courseId: string, input: CourseExamRequestInput) {
  const exam = await generateCourseExam(courseId, input);
  const row = getDb().insert(sessions).values({
    id: createId("exam"), courseId, examJson: JSON.stringify(exam), createdAt: Date.now(),
  }).returning().get();
  return decode(row);
}

// Only MCQs have objective grades. Open responses stay in the session for self-check.
export function submitExamSession(courseId: string, id: string, answers: Record<string, string>) {
  return getDb().transaction(tx => {
    const where = and(eq(sessions.id, id), eq(sessions.courseId, courseId));
    const row = tx.select().from(sessions).where(where).get();
    if (!row) throw new ApiError(404, "Exam not found");
    if (row.submittedAt !== null) return decode(row);

    const { exam } = decode(row);
    const submittedAt = Date.now();
    const saved = Object.fromEntries(exam.questions.map(q => [q.id, answers[q.id] ?? ""]));
    const updated = tx.update(sessions).set({ answersJson: JSON.stringify(saved), submittedAt })
      .where(and(where, isNull(sessions.submittedAt))).returning().get();
    if (!updated) throw new ApiError(409, "Exam already submitted");

    const docs = tx.select({ id: schema.documents.id, units: schema.documents.totalUnits })
      .from(schema.courseDocuments)
      .innerJoin(schema.documents, eq(schema.courseDocuments.documentId, schema.documents.id))
      .where(eq(schema.courseDocuments.courseId, courseId)).all();
    for (const doc of docs) {
      const questions = exam.questions.filter(q =>
        q.sourceVerified !== false && q.type === "mcq" && q.sourceDocumentId === doc.id &&
        q.unitIndex >= 1 && q.unitIndex <= doc.units
      );
      if (!questions.length) continue;
      const quizId = createId("quiz");
      const results = questions.map(q => {
        const isCorrect = saved[q.id] === q.correctAnswer;
        return {
          questionId: q.id, isCorrect, score: Number(isCorrect),
          feedback: q.explanation, gradingStatus: "graded",
        };
      });
      tx.insert(schema.quizzes).values({
        id: quizId, documentId: doc.id, title: exam.title, scopeLabel: "MCQ",
        questionsJson: JSON.stringify(questions), createdAt: submittedAt,
      }).run();
      tx.insert(schema.quizAttempts).values({
        id: createId("qatt"), quizId,
        answersJson: JSON.stringify(Object.fromEntries(questions.map(q => [q.id, saved[q.id]]))),
        resultsJson: JSON.stringify(results), score: results.filter(r => r.isCorrect).length,
        maxScore: results.length, createdAt: submittedAt,
      }).run();
    }
    return decode(updated);
  }, { behavior: "immediate" });
}
