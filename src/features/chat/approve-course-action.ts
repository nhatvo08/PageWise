import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import { createId, safeJsonParse } from "@/lib/utils";
import type { WorkspaceProposalAction } from "./types";

type CourseWorkspaceAction = Extract<
  WorkspaceProposalAction,
  {
    kind:
      | "create_course_studio_item"
      | "create_course_flashcards"
      | "update_course_study_plan_step";
  }
>;

export function applyCourseWorkspaceProposal(
  action: CourseWorkspaceAction,
  locale: "vi" | "en",
  now: number
): { kind: WorkspaceProposalAction["kind"]; targetId?: string; label: string } {
  const db = getDb();

  switch (action.kind) {
    case "create_course_studio_item": {
      const course = db
        .select({ id: schema.courses.id })
        .from(schema.courses)
        .where(eq(schema.courses.id, action.courseId))
        .get();
      if (!course) throw new ApiError(404, "Course not found");
      const itemId = createId("csi");
      db.insert(schema.courseStudioItems)
        .values({
          id: itemId,
          courseId: course.id,
          kind: action.itemKind,
          title: action.title.trim().slice(0, 200),
          contentMarkdown: action.contentMarkdown,
          payloadJson: JSON.stringify(action.payload ?? {}),
          sourceDocIdsJson: JSON.stringify(action.sourceDocIds ?? []),
          citationsJson: JSON.stringify(action.citations ?? []),
          isPinned: 0,
          createdAt: now,
          updatedAt: now,
        })
        .run();
      db.update(schema.courses)
        .set({ updatedAt: now })
        .where(eq(schema.courses.id, course.id))
        .run();
      return {
        kind: action.kind,
        targetId: itemId,
        label:
          locale === "vi"
            ? "Đã lưu vào Course Studio"
            : "Saved to Course Studio",
      };
    }

    case "create_course_flashcards": {
      const course = db
        .select({ id: schema.courses.id })
        .from(schema.courses)
        .where(eq(schema.courses.id, action.courseId))
        .get();
      if (!course) throw new ApiError(404, "Course not found");
      const courseDocs = db
        .select({ documentId: schema.courseDocuments.documentId })
        .from(schema.courseDocuments)
        .where(eq(schema.courseDocuments.courseId, course.id))
        .all();
      const validDocIds = new Set(courseDocs.map((d) => d.documentId));
      const fallbackDocId = courseDocs[0]?.documentId;
      let created = 0;
      for (const c of action.cards.slice(0, 30)) {
        const docId = validDocIds.has(c.documentId) ? c.documentId : fallbackDocId;
        if (!docId || !c.front.trim() || !c.back.trim()) continue;
        db.insert(schema.flashcards)
          .values({
            id: createId("fc"),
            documentId: docId,
            front: c.front.trim().slice(0, 1200),
            back: c.back.trim().slice(0, 2000),
            cardType: c.cardType === "cloze" ? "cloze" : "qa",
            unitIndex: Math.max(1, c.unitIndex || 1),
            unitLabel: (c.unitLabel || `Unit ${Math.max(1, c.unitIndex || 1)}`).slice(0, 80),
            dueAt: now,
            createdAt: now,
          })
          .run();
        created += 1;
      }
      return {
        kind: action.kind,
        targetId: course.id,
        label:
          locale === "vi"
            ? `Đã lưu ${created} thẻ ghi nhớ vào khóa học`
            : `Saved ${created} flashcards to course`,
      };
    }

    case "update_course_study_plan_step": {
      const course = db
        .select({
          id: schema.courses.id,
          studyPlanJson: schema.courses.studyPlanJson,
        })
        .from(schema.courses)
        .where(eq(schema.courses.id, action.courseId))
        .get();
      if (!course || !course.studyPlanJson) {
        throw new ApiError(
          404,
          locale === "vi"
            ? "Chưa có kế hoạch học tập cho khóa học này."
            : "No study plan found for this course."
        );
      }
      const plan = safeJsonParse<{
        steps?: Array<{ id: string; status: string }>;
      }>(course.studyPlanJson, {});
      const step = plan.steps?.find((s) => s.id === action.stepId);
      if (!step) {
        throw new ApiError(404, "Study plan step not found");
      }
      const normalizedStatus =
        (action.status as string) === "doing" ? "in_progress" : action.status;
      step.status = normalizedStatus;
      db.update(schema.courses)
        .set({ studyPlanJson: JSON.stringify(plan), updatedAt: now })
        .where(eq(schema.courses.id, course.id))
        .run();
      return {
        kind: action.kind,
        targetId: action.stepId,
        label:
          locale === "vi"
            ? "Đã cập nhật tiến độ kế hoạch học"
            : "Updated study plan progress",
      };
    }
  }
}
