import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, getSqlite, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import { createId, safeJsonParse } from "@/lib/utils";
import type {
  ChatActionCardData,
  ChatMessagePart,
  WorkspaceProposalAction,
} from "./types";

const WORKSPACE_PROPOSAL_KINDS = new Set<WorkspaceProposalAction["kind"]>([
  "update_flashcard",
  "delete_flashcard",
  "create_quiz",
  "create_summary",
  "update_highlight",
  "delete_highlight",
  "update_document_metadata",
  "update_learner_profile",
  "create_course_studio_item",
  "create_course_flashcards",
  "update_course_study_plan_step",
]);

export function isWorkspaceProposal(
  data: ChatActionCardData
): data is WorkspaceProposalAction {
  return WORKSPACE_PROPOSAL_KINDS.has(
    data.kind as WorkspaceProposalAction["kind"]
  );
}

export const approveWorkspaceActionSchema = z
  .object({
    messageId: z.string().min(1).max(160),
    cardId: z.string().min(1).max(160),
    locale: z.enum(["vi", "en"]).optional().default("vi"),
  })
  .strict();

export interface WorkspaceActionResult {
  kind: WorkspaceProposalAction["kind"];
  targetId?: string;
  label: string;
}

function upsertAppSetting(key: string, value: string, now: number) {
  const db = getDb();
  const existing = db
    .select({ key: schema.appSettings.key })
    .from(schema.appSettings)
    .where(eq(schema.appSettings.key, key))
    .get();
  if (existing) {
    db.update(schema.appSettings)
      .set({ value, updatedAt: now })
      .where(eq(schema.appSettings.key, key))
      .run();
  } else {
    db.insert(schema.appSettings)
      .values({ key, value, updatedAt: now })
      .run();
  }
}

function applyWorkspaceProposal(
  action: WorkspaceProposalAction,
  sessionDocumentId: string | null,
  locale: "vi" | "en"
): WorkspaceActionResult {
  const db = getDb();
  const now = Date.now();

  switch (action.kind) {
    case "update_flashcard": {
      const card = db
        .select()
        .from(schema.flashcards)
        .where(eq(schema.flashcards.id, action.flashcardId))
        .get();
      if (!card) {
        throw new ApiError(
          404,
          locale === "vi" ? "Không tìm thấy thẻ flashcard." : "Flashcard not found."
        );
      }
      const patch: Partial<typeof schema.flashcards.$inferInsert> = {};
      if (action.front !== undefined && action.front.trim()) {
        patch.front = action.front.trim();
      }
      if (action.back !== undefined && action.back.trim()) {
        patch.back = action.back.trim();
      }
      if (action.isSuspended !== undefined) {
        patch.isSuspended = action.isSuspended ? 1 : 0;
      }
      if (typeof action.buryHours === "number" && action.buryHours > 0) {
        patch.buriedUntil = now + Math.min(168, action.buryHours) * 3_600_000;
      }
      if (Object.keys(patch).length > 0) {
        db.update(schema.flashcards)
          .set(patch)
          .where(eq(schema.flashcards.id, card.id))
          .run();
      }
      return {
        kind: action.kind,
        targetId: card.id,
        label: locale === "vi" ? "Đã cập nhật thẻ ghi nhớ" : "Flashcard updated",
      };
    }

    case "delete_flashcard": {
      const card = db
        .select({ id: schema.flashcards.id })
        .from(schema.flashcards)
        .where(eq(schema.flashcards.id, action.flashcardId))
        .get();
      if (!card) {
        throw new ApiError(
          404,
          locale === "vi" ? "Thẻ ghi nhớ không còn tồn tại." : "Flashcard not found."
        );
      }
      db.delete(schema.flashcards).where(eq(schema.flashcards.id, card.id)).run();
      return {
        kind: action.kind,
        targetId: card.id,
        label: locale === "vi" ? "Đã xóa thẻ ghi nhớ" : "Flashcard deleted",
      };
    }

    case "create_quiz": {
      const targetDocId = action.documentId || sessionDocumentId;
      if (!targetDocId) {
        throw new ApiError(400, "Missing target documentId for quiz");
      }
      const doc = db
        .select({ id: schema.documents.id })
        .from(schema.documents)
        .where(eq(schema.documents.id, targetDocId))
        .get();
      if (!doc) throw new ApiError(404, "Target document not found");

      const quizId = createId("quiz");
      db.insert(schema.quizzes)
        .values({
          id: quizId,
          documentId: targetDocId,
          title: action.title.trim().slice(0, 180) || "AI Quiz",
          scopeLabel: (action.scopeLabel || "").slice(0, 120),
          questionsJson: JSON.stringify(action.questions),
          createdAt: now,
        })
        .run();
      return {
        kind: action.kind,
        targetId: quizId,
        label: locale === "vi" ? "Đã lưu bài kiểm tra" : "Quiz saved",
      };
    }

    case "create_summary": {
      const targetDocId = action.documentId || sessionDocumentId;
      if (!targetDocId) {
        throw new ApiError(400, "Missing target documentId for summary");
      }
      const doc = db
        .select({ id: schema.documents.id })
        .from(schema.documents)
        .where(eq(schema.documents.id, targetDocId))
        .get();
      if (!doc) throw new ApiError(404, "Target document not found");

      const id = createId("sum");
      db.insert(schema.summaries)
        .values({
          id,
          documentId: targetDocId,
          scopeKey: action.scopeKey.slice(0, 120),
          scopeLabel: action.scopeLabel.slice(0, 160),
          format: action.format,
          summaryMarkdown: action.summaryMarkdown,
          mermaidCode: action.mermaidCode ?? "",
          createdAt: now,
          updatedAt: now,
        })
        .run();
      return {
        kind: action.kind,
        targetId: id,
        label:
          action.mermaidCode && !action.summaryMarkdown.trim()
            ? locale === "vi"
              ? "Đã lưu sơ đồ tư duy"
              : "Mindmap saved"
            : locale === "vi"
              ? "Đã lưu bản tóm tắt"
              : "Summary saved",
      };
    }

    case "update_highlight": {
      const hl = db
        .select()
        .from(schema.highlights)
        .where(eq(schema.highlights.id, action.highlightId))
        .get();
      if (!hl) {
        throw new ApiError(
          404,
          locale === "vi" ? "Không tìm thấy highlight." : "Highlight not found."
        );
      }
      db.update(schema.highlights)
        .set({
          ...(action.color ? { color: action.color } : {}),
          ...(action.note !== undefined ? { note: action.note } : {}),
          updatedAt: now,
        })
        .where(eq(schema.highlights.id, hl.id))
        .run();
      return {
        kind: action.kind,
        targetId: hl.id,
        label: locale === "vi" ? "Đã cập nhật highlight" : "Highlight updated",
      };
    }

    case "delete_highlight": {
      const hl = db
        .select({ id: schema.highlights.id })
        .from(schema.highlights)
        .where(eq(schema.highlights.id, action.highlightId))
        .get();
      if (!hl) {
        throw new ApiError(
          404,
          locale === "vi" ? "Highlight không còn tồn tại." : "Highlight not found."
        );
      }
      db.delete(schema.highlights).where(eq(schema.highlights.id, hl.id)).run();
      return {
        kind: action.kind,
        targetId: hl.id,
        label: locale === "vi" ? "Đã xóa highlight" : "Highlight deleted",
      };
    }

    case "update_document_metadata": {
      const doc = db
        .select()
        .from(schema.documents)
        .where(eq(schema.documents.id, action.documentId))
        .get();
      if (!doc) throw new ApiError(404, "Document not found");
      const patch: Partial<typeof schema.documents.$inferInsert> = {};
      if (action.title !== undefined && action.title.trim()) {
        patch.title = action.title.trim().slice(0, 240);
      }
      if (action.folder !== undefined) {
        patch.folder = action.folder.trim().slice(0, 120);
      }
      if (action.tags !== undefined) {
        const cleanTags = Array.from(
          new Set(
            action.tags
              .map((t) => t.trim())
              .filter(Boolean)
              .slice(0, 20)
          )
        );
        patch.tagsJson = JSON.stringify(cleanTags);
      }
      if (Object.keys(patch).length > 0) {
        db.update(schema.documents)
          .set(patch)
          .where(eq(schema.documents.id, doc.id))
          .run();
      }
      return {
        kind: action.kind,
        targetId: doc.id,
        label:
          locale === "vi"
            ? "Đã cập nhật thông tin tài liệu"
            : "Document metadata updated",
      };
    }

    case "update_learner_profile": {
      if (typeof action.dailyGoalMinutes === "number") {
        const clamped = Math.max(5, Math.min(480, Math.round(action.dailyGoalMinutes)));
        upsertAppSetting("dailyGoalMinutes", String(clamped), now);
      }
      if (action.learnerLevel) {
        upsertAppSetting("learnerLevel", action.learnerLevel, now);
      }
      if (action.explanationStyle) {
        upsertAppSetting("explanationStyle", action.explanationStyle, now);
      }
      if (action.customStudyInstructions !== undefined) {
        upsertAppSetting(
          "customStudyInstructions",
          action.customStudyInstructions.slice(0, 2000),
          now
        );
      }
      return {
        kind: action.kind,
        label:
          locale === "vi"
            ? "Đã cập nhật hồ sơ học tập"
            : "Learner profile updated",
      };
    }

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

export function approveWorkspaceAction({
  messageId,
  cardId,
  locale = "vi",
}: z.input<typeof approveWorkspaceActionSchema>): WorkspaceActionResult {
  const db = getDb();
  const { chatMessages, chatSessions, courseChatMessages } = schema;
  return getSqlite()
    .transaction(() => {
      const chatRow = db
        .select({
          parts: chatMessages.partsJson,
          role: chatMessages.role,
          documentId: chatSessions.documentId,
        })
        .from(chatMessages)
        .innerJoin(chatSessions, eq(chatMessages.sessionId, chatSessions.id))
        .where(eq(chatMessages.id, messageId))
        .get();

      const courseRow = !chatRow
        ? db
            .select({
              parts: courseChatMessages.partsJson,
              role: courseChatMessages.role,
            })
            .from(courseChatMessages)
            .where(eq(courseChatMessages.id, messageId))
            .get()
        : undefined;

      const row = chatRow
        ? { parts: chatRow.parts, role: chatRow.role, documentId: chatRow.documentId, isCourse: false }
        : courseRow
          ? { parts: courseRow.parts, role: courseRow.role, documentId: null, isCourse: true }
          : null;

      if (!row || row.role !== "assistant") {
        throw new ApiError(404, "Chat message not found");
      }

      const parts = safeJsonParse<ChatMessagePart[]>(row.parts, []);
      const card = parts.find(
        (part) => part.type === "action-card" && part.id === cardId
      );
      if (
        card?.type !== "action-card" ||
        !isWorkspaceProposal(card.data) ||
        card.status === "dismissed"
      ) {
        throw new ApiError(404, "Workspace proposal not found");
      }

      if (card.status === "saved") {
        return {
          kind: card.data.kind,
          label: locale === "vi" ? "Đã áp dụng" : "Already applied",
        };
      }

      const result = applyWorkspaceProposal(card.data, row.documentId, locale);
      card.status = "saved";
      if (row.isCourse) {
        db.update(courseChatMessages)
          .set({ partsJson: JSON.stringify(parts) })
          .where(eq(courseChatMessages.id, messageId))
          .run();
      } else {
        db.update(chatMessages)
          .set({ partsJson: JSON.stringify(parts) })
          .where(eq(chatMessages.id, messageId))
          .run();
      }
      return result;
    })
    .immediate();
}
