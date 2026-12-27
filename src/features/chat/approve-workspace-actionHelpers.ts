import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import { createId } from "@/lib/utils";
import type { WorkspaceProposalAction } from "./types";

export interface WorkspaceActionResult {
  kind: WorkspaceProposalAction["kind"];
  targetId?: string;
  label: string;
}

type StandardWorkspaceAction = Exclude<
  WorkspaceProposalAction,
  {
    kind:
      | "create_course_studio_item"
      | "create_course_flashcards"
      | "update_course_study_plan_step";
  }
>;

type ChatDb = ReturnType<typeof getDb>;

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

function handleUpdateFlashcard(
  db: ChatDb,
  action: Extract<StandardWorkspaceAction, { kind: "update_flashcard" }>,
  locale: "vi" | "en",
  now: number
): WorkspaceActionResult {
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

function handleDeleteFlashcard(
  db: ChatDb,
  action: Extract<StandardWorkspaceAction, { kind: "delete_flashcard" }>,
  locale: "vi" | "en"
): WorkspaceActionResult {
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

function assertTargetDocument(
  db: ChatDb,
  documentId: string | null | undefined,
  sessionDocumentId: string | null,
  missingMessage: string
): string {
  const targetDocId = documentId || sessionDocumentId;
  if (!targetDocId) {
    throw new ApiError(400, missingMessage);
  }
  const doc = db
    .select({ id: schema.documents.id })
    .from(schema.documents)
    .where(eq(schema.documents.id, targetDocId))
    .get();
  if (!doc) throw new ApiError(404, "Target document not found");
  return targetDocId;
}

function handleCreateQuiz(
  db: ChatDb,
  action: Extract<StandardWorkspaceAction, { kind: "create_quiz" }>,
  sessionDocumentId: string | null,
  locale: "vi" | "en",
  now: number
): WorkspaceActionResult {
  const targetDocId = assertTargetDocument(
    db,
    action.documentId,
    sessionDocumentId,
    "Missing target documentId for quiz"
  );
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

function handleCreateSummary(
  db: ChatDb,
  action: Extract<StandardWorkspaceAction, { kind: "create_summary" }>,
  sessionDocumentId: string | null,
  locale: "vi" | "en",
  now: number
): WorkspaceActionResult {
  const targetDocId = assertTargetDocument(
    db,
    action.documentId,
    sessionDocumentId,
    "Missing target documentId for summary"
  );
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
  const isMindmapOnly = Boolean(action.mermaidCode && !action.summaryMarkdown.trim());
  const label = isMindmapOnly
    ? locale === "vi"
      ? "Đã lưu sơ đồ tư duy"
      : "Mindmap saved"
    : locale === "vi"
      ? "Đã lưu bản tóm tắt"
      : "Summary saved";
  return { kind: action.kind, targetId: id, label };
}

function handleUpdateHighlight(
  db: ChatDb,
  action: Extract<StandardWorkspaceAction, { kind: "update_highlight" }>,
  locale: "vi" | "en",
  now: number
): WorkspaceActionResult {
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

function handleDeleteHighlight(
  db: ChatDb,
  action: Extract<StandardWorkspaceAction, { kind: "delete_highlight" }>,
  locale: "vi" | "en"
): WorkspaceActionResult {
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

function handleUpdateDocumentMetadata(
  db: ChatDb,
  action: Extract<StandardWorkspaceAction, { kind: "update_document_metadata" }>,
  locale: "vi" | "en"
): WorkspaceActionResult {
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
      new Set(action.tags.map((t) => t.trim()).filter(Boolean).slice(0, 20))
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

function handleUpdateLearnerProfile(
  action: Extract<StandardWorkspaceAction, { kind: "update_learner_profile" }>,
  locale: "vi" | "en",
  now: number
): WorkspaceActionResult {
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

export function applyStandardWorkspaceProposal(
  action: StandardWorkspaceAction,
  sessionDocumentId: string | null,
  locale: "vi" | "en",
  now: number
): WorkspaceActionResult {
  const db = getDb();
  switch (action.kind) {
    case "update_flashcard":
      return handleUpdateFlashcard(db, action, locale, now);
    case "delete_flashcard":
      return handleDeleteFlashcard(db, action, locale);
    case "create_quiz":
      return handleCreateQuiz(db, action, sessionDocumentId, locale, now);
    case "create_summary":
      return handleCreateSummary(db, action, sessionDocumentId, locale, now);
    case "update_highlight":
      return handleUpdateHighlight(db, action, locale, now);
    case "delete_highlight":
      return handleDeleteHighlight(db, action, locale);
    case "update_document_metadata":
      return handleUpdateDocumentMetadata(db, action, locale);
    case "update_learner_profile":
      return handleUpdateLearnerProfile(action, locale, now);
  }
}
