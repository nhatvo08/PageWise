import type { CourseExamSession } from "./schemas";

export const draftKey = (courseId: string, id: string) =>
  "pw_exam_draft_v1:" + courseId + ":" + id;

export function restoreExamDraft(courseId: string, row: CourseExamSession, storage: Pick<Storage, "getItem">) {
  if (row.submittedAt !== null) return row;
  const raw = storage.getItem(draftKey(courseId, row.id));
  if (!raw) return row;
  const data = JSON.parse(raw);
  const answers = { ...row.answers };
  for (const q of row.exam.questions) {
    if (typeof data?.[q.id] === "string") answers[q.id] = data[q.id];
  }
  return { ...row, answers };
}
