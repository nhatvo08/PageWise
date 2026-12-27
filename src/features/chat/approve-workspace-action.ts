import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, getSqlite, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import { safeJsonParse } from "@/lib/utils";
import { applyCourseWorkspaceProposal } from "./approve-course-action";
import {
  applyStandardWorkspaceProposal,
  type WorkspaceActionResult,
} from "./approve-workspace-actionHelpers";
import type {
  ChatActionCardData,
  ChatMessagePart,
  WorkspaceProposalAction,
} from "./types";

export type { WorkspaceActionResult };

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

function isWorkspaceProposal(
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

function applyWorkspaceProposal(
  action: WorkspaceProposalAction,
  sessionDocumentId: string | null,
  locale: "vi" | "en"
): WorkspaceActionResult {
  const now = Date.now();
  switch (action.kind) {
    case "create_course_studio_item":
    case "create_course_flashcards":
    case "update_course_study_plan_step":
      return applyCourseWorkspaceProposal(action, locale, now);
    default:
      return applyStandardWorkspaceProposal(action, sessionDocumentId, locale, now);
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
