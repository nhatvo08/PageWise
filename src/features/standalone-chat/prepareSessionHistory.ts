import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import { translations } from "@/lib/i18n/translations";
import { ApiError } from "@/shared/api/route-handler";
import {
  DEFAULT_CHAT_SESSION_TITLES, hasVisibleAssistantResult, repairLegacyMessageParents,
  resolveActiveMessageChain,
} from "@/features/chat/server";
import type { StandaloneStreamRequestInput } from "./schemas";
import type { ParsedImageDataUrl } from "@/lib/ai/vision-utils";
import type { SyncedChatDefaults } from "./session-service";

export const DEFAULT_TITLES = DEFAULT_CHAT_SESSION_TITLES;

interface PrepareSessionHistoryArgs {
  parsed: StandaloneStreamRequestInput;
  db: ReturnType<typeof getDb>;
  sessionRow: typeof schema.chatSessions.$inferSelect;
  parsedImage: ParsedImageDataUrl | null;
  defaults: SyncedChatDefaults;
}

export function prepareSessionHistory({ parsed, db, sessionRow, parsedImage, defaults }: PrepareSessionHistoryArgs) {
  repairLegacyMessageParents(parsed.sessionId);
  const allSessionRows = db
    .select()
    .from(schema.chatMessages)
    .where(eq(schema.chatMessages.sessionId, parsed.sessionId))
    .orderBy(asc(schema.chatMessages.createdAt))
    .all();

  const activeChain = resolveActiveMessageChain(allSessionRows);
  const existingRows = activeChain.map((r) => ({ ...r }));

  let resolvedSessionTitle = sessionRow.title || "";
  const now = Date.now();
  let pendingUserRow: typeof schema.chatMessages.$inferInsert | null = null;
  let deactivateSiblingsParentId: string | null | undefined = undefined;
  let deactivateAssistantSiblingsParentId: string | null = null;
  let assistantBranchIndex = 0;
  let assistantParentId: string | null = null;
  let assistantIsActive = 1;
  let effectiveAttachments = parsed.attachments;
  const emptyAssistantIdsToDelete: string[] = [];
  let previousActiveUserSiblingId: string | null = null;

  // Remove a trailing failed/tool-only assistant before appending a fresh turn.
  if (
    !parsed.existingUserMessageId &&
    !parsed.editMessageId &&
    !parsed.regenerate
  ) {
    while (existingRows.length > 0) {
      const last = existingRows[existingRows.length - 1];
      if (
        last.role !== "assistant" ||
        hasVisibleAssistantResult(last.content, last.partsJson)
      ) {
        break;
      }
      emptyAssistantIdsToDelete.push(last.id);
      existingRows.pop();
    }
  }

  if (parsed.existingUserMessageId && parsed.compareGroupId) {
    // Compare mode: user message was already inserted by prepareCompareTurn
    const targetUserIdx = existingRows.findIndex(
      (m) => m.id === parsed.existingUserMessageId
    );
    const targetUser =
      targetUserIdx >= 0 && existingRows[targetUserIdx].role === "user"
        ? existingRows[targetUserIdx]
        : null;
    const targetMeta = targetUser
      ? safeJsonParse<{ compareGroupId?: string }>(targetUser.metaJson, {})
      : {};
    if (!targetUser || targetMeta.compareGroupId !== parsed.compareGroupId) {
      throw new ApiError(
        409,
        parsed.locale === "vi"
          ? "Lượt so sánh không còn hợp lệ. Hãy gửi lại câu hỏi."
          : "This comparison turn is no longer valid. Send the question again."
      );
    }
    existingRows.splice(targetUserIdx + 1);
    assistantParentId = parsed.existingUserMessageId;
    assistantBranchIndex = parsed.compareSlot === "B" ? 1 : 0;
    assistantIsActive = parsed.compareSlot === "B" ? 0 : 1;
  } else if (parsed.editMessageId) {
    const targetIdx = existingRows.findIndex(
      (m) => m.id === parsed.editMessageId && m.role === "user"
    );
    if (targetIdx < 0) {
      throw new ApiError(
        409,
        parsed.locale === "vi"
          ? "Tin nhắn cần sửa không còn trong nhánh hiện tại. Hãy tải lại cuộc trò chuyện."
          : "The message being edited is no longer on the active branch. Reload the conversation."
      );
    }
    {
      const targetRow = existingRows[targetIdx];
      const branchParentId =
        targetRow.parentMessageId !== null
          ? targetRow.parentMessageId
          : targetIdx > 0
            ? existingRows[targetIdx - 1].id
            : null;
      const siblings = allSessionRows.filter((r) =>
        branchParentId === null
          ? r.parentMessageId === null
          : r.parentMessageId === branchParentId
      );
      const nextBranchIdx =
        siblings.reduce((acc, s) => Math.max(acc, s.branchIndex), -1) + 1;

      existingRows.splice(targetIdx);
      deactivateSiblingsParentId = branchParentId;
      previousActiveUserSiblingId = targetRow.id;

      const userMsgId = createId("msg");
      const inheritedAttachments = safeJsonParse<
        NonNullable<StandaloneStreamRequestInput["attachments"]>
      >(targetRow.attachmentsJson, []);
      const attachmentsForTurn =
        parsed.attachments && parsed.attachments.length > 0
          ? parsed.attachments
          : inheritedAttachments;
      effectiveAttachments = attachmentsForTurn;
      pendingUserRow = {
        id: userMsgId,
        sessionId: parsed.sessionId,
        role: "user",
        content: parsed.message,
        contextSnippet: null,
        imageDataUrl: parsedImage
          ? parsed.imageDataUrl || null
          : targetRow.imageDataUrl ?? null,
        citationsJson: "[]",
        partsJson: "[]",
        metaJson: "{}",
        attachmentsJson: JSON.stringify(attachmentsForTurn),
        parentMessageId: branchParentId,
        branchIndex: nextBranchIdx,
        isActiveBranch: 1,
        createdAt: now,
      };
      existingRows.push({
        ...pendingUserRow,
        contextSnippet: null,
        imageDataUrl: pendingUserRow.imageDataUrl ?? null,
        citationsJson: "[]",
        partsJson: "[]",
        metaJson: "{}",
        attachmentsJson: pendingUserRow.attachmentsJson ?? "[]",
        parentMessageId: branchParentId,
        branchIndex: nextBranchIdx,
        isActiveBranch: 1,
        siblingIds: [userMsgId],
      });
      assistantParentId = userMsgId;
    }
  } else if (parsed.regenerate) {
    const last = existingRows[existingRows.length - 1];
    if (last && last.role === "assistant") {
      if (!hasVisibleAssistantResult(last.content, last.partsJson)) {
        emptyAssistantIdsToDelete.push(last.id);
      }
      existingRows.pop();
    }
    const prevUser = existingRows[existingRows.length - 1];
    if (prevUser?.role !== "user") {
      throw new ApiError(409, translations[parsed.locale].chatMissingPrompt);
    }
    assistantParentId = prevUser.id;
    deactivateAssistantSiblingsParentId = assistantParentId;
    const assistantSiblings = assistantParentId
      ? allSessionRows.filter(
          (r) =>
            r.role === "assistant" && r.parentMessageId === assistantParentId
        )
      : [];
    assistantBranchIndex =
      assistantSiblings.reduce(
        (acc, s) => Math.max(acc, s.branchIndex),
        -1
      ) + 1;
    if (!parsed.attachments || parsed.attachments.length === 0) {
      const prev = existingRows[existingRows.length - 1];
      const storedAttachments = prev
        ? safeJsonParse<NonNullable<StandaloneStreamRequestInput["attachments"]>>(
            prev.attachmentsJson,
            []
          )
        : [];
      if (storedAttachments.length > 0) {
        effectiveAttachments = storedAttachments;
      }
    }
  } else {
    const userMsgId = createId("msg");
    const parentId =
      existingRows.length > 0
        ? existingRows[existingRows.length - 1].id
        : null;
    pendingUserRow = {
      id: userMsgId,
      sessionId: parsed.sessionId,
      role: "user",
      content: parsed.message,
      contextSnippet: null,
      imageDataUrl: parsedImage ? parsed.imageDataUrl || null : null,
      citationsJson: "[]",
      partsJson: "[]",
      metaJson: "{}",
      attachmentsJson: JSON.stringify(parsed.attachments ?? []),
      parentMessageId: parentId,
      branchIndex: 0,
      isActiveBranch: 1,
      createdAt: now,
    };
    existingRows.push({
      ...pendingUserRow,
      contextSnippet: null,
      imageDataUrl: pendingUserRow.imageDataUrl ?? null,
      citationsJson: "[]",
      partsJson: "[]",
      metaJson: "{}",
      attachmentsJson: pendingUserRow.attachmentsJson ?? "[]",
      parentMessageId: parentId,
      branchIndex: 0,
      isActiveBranch: 1,
      siblingIds: [userMsgId],
    });
    assistantParentId = userMsgId;

    const shouldAutoTitle =
      defaults.chatAutoTitle &&
      existingRows.length === 1 &&
      (!sessionRow.title.trim() || DEFAULT_TITLES.has(sessionRow.title.trim()));
    if (shouldAutoTitle) {
      resolvedSessionTitle = parsed.message.replace(/\s+/g, " ").trim().slice(0, 60);
    }
  }

  return {
    existingRows, effectiveAttachments, resolvedSessionTitle, emptyAssistantIdsToDelete,
    deactivateSiblingsParentId, pendingUserRow, deactivateAssistantSiblingsParentId,
    assistantParentId, assistantBranchIndex, assistantIsActive, previousActiveUserSiblingId,
  };
}
