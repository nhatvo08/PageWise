import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import { translations } from "@/lib/i18n/translations";
import { ApiError } from "@/shared/api/route-handler";
import type { ChatRequestInput } from "./schemas";
import { DEFAULT_CHAT_SESSION_TITLES, hasVisibleAssistantResult } from "./service-helpers";
import { repairLegacyMessageParents, resolveActiveMessageChain } from "./branching";
import type { ParsedImageDataUrl } from "@/lib/ai/vision-utils";

export const DEFAULT_SESSION_TITLES = DEFAULT_CHAT_SESSION_TITLES;

interface PrepareChatHistoryArgs {
  parsed: ChatRequestInput;
  db: ReturnType<typeof getDb>;
  sessionRow: typeof schema.chatSessions.$inferSelect;
  parsedImage: ParsedImageDataUrl | null;
}

export function prepareChatHistory({ parsed, db, sessionRow, parsedImage }: PrepareChatHistoryArgs) {
  // Legacy sessions have a flat message list. Normalize it before a branch-
  // aware turn so editing/regenerating never fragments the old conversation.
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
  let shouldAutoTitle = false;
  let deactivateSiblingsParentId: string | null | undefined = undefined;
  let deactivateAssistantSiblingsParentId: string | null = null;
  let assistantBranchIndex = 0;
  let previousActiveSiblingId: string | null = null;
  let assistantParentId: string | null = null;
  let effectiveAttachments = parsed.attachments;
  const emptyAssistantIdsToDelete: string[] = [];

  // Drop a previous failed/tool-only assistant with no usable result before
  // appending a new turn, so it can never become a blank ancestor.
  if (!parsed.editMessageId && !parsed.regenerate) {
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

  if (parsed.editMessageId) {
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
    const targetRow = existingRows[targetIdx];
    previousActiveSiblingId = targetRow.id;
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

    const userMsgId = createId("msg");
    const inheritedAttachments = safeJsonParse<
      NonNullable<ChatRequestInput["attachments"]>
    >(targetRow.attachmentsJson, []);
    const attachmentsForTurn =
      parsed.attachments && parsed.attachments.length > 0
        ? parsed.attachments
        : inheritedAttachments;
    effectiveAttachments = attachmentsForTurn;
    const attachmentsJson = JSON.stringify(attachmentsForTurn);
    pendingUserRow = {
      id: userMsgId,
      sessionId: parsed.sessionId,
      role: "user",
      content: parsed.message,
      contextSnippet: parsed.selectedText?.slice(0, 500) || null,
      imageDataUrl: parsedImage
        ? parsed.imageDataUrl || null
        : targetRow.imageDataUrl ?? null,
      citationsJson: "[]",
      partsJson: "[]",
      metaJson: "{}",
      attachmentsJson,
      parentMessageId: branchParentId,
      branchIndex: nextBranchIdx,
      isActiveBranch: 1,
      createdAt: now,
    };
    existingRows.push({
      id: userMsgId,
      sessionId: parsed.sessionId,
      role: "user",
      content: parsed.message,
      contextSnippet: parsed.selectedText?.slice(0, 500) || null,
      imageDataUrl: parsedImage
        ? parsed.imageDataUrl || null
        : targetRow.imageDataUrl ?? null,
      citationsJson: "[]",
      partsJson: "[]",
      metaJson: "{}",
      attachmentsJson,
      parentMessageId: branchParentId,
      branchIndex: nextBranchIdx,
      isActiveBranch: 1,
      createdAt: now,
      siblingIds: [userMsgId],
    });
    assistantParentId = userMsgId;
  } else if (parsed.regenerate) {
    if (parsed.regenerateMessageId) {
      const targetIdx = existingRows.findIndex(
        (m) => m.id === parsed.regenerateMessageId && m.role === "assistant"
      );
      if (targetIdx < 0) {
        throw new ApiError(409, translations[parsed.locale].chatMissingPrompt);
      }
      {
        const targetAssistant = existingRows[targetIdx];
        if (
          !hasVisibleAssistantResult(
            targetAssistant.content,
            targetAssistant.partsJson
          )
        ) {
          emptyAssistantIdsToDelete.push(targetAssistant.id);
        }
        existingRows.splice(targetIdx);
      }
    } else {
      const last = existingRows[existingRows.length - 1];
      if (last && last.role === "assistant") {
        // Keep the previous answer as a sibling response. On success the new
        // variant becomes active; on failure the old one remains untouched.
        if (!hasVisibleAssistantResult(last.content, last.partsJson)) {
          emptyAssistantIdsToDelete.push(last.id);
        }
        existingRows.pop();
      }
    }
    const prevUser = existingRows[existingRows.length - 1];
    if (prevUser?.role !== "user") {
      throw new ApiError(409, translations[parsed.locale].chatMissingPrompt);
    }
    assistantParentId = prevUser.id;
    deactivateAssistantSiblingsParentId = assistantParentId;
    const siblingAssistants = assistantParentId
      ? allSessionRows.filter(
          (r) =>
            r.role === "assistant" && r.parentMessageId === assistantParentId
        )
      : [];
    assistantBranchIndex =
      siblingAssistants.reduce(
        (acc, s) => Math.max(acc, s.branchIndex),
        -1
      ) + 1;
    if (prevUser && (!parsed.attachments || parsed.attachments.length === 0)) {
      const storedAttachments = safeJsonParse<
        NonNullable<ChatRequestInput["attachments"]>
      >(prevUser.attachmentsJson, []);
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
    const attachmentsJson = JSON.stringify(parsed.attachments ?? []);
    const userContextSnippet =
      parsed.selectedText?.slice(0, 500) ||
      (parsedImage
        ? parsed.locale === "vi"
          ? "[Ảnh đính kèm]"
          : "[Attached image]"
        : null);
    pendingUserRow = {
      id: userMsgId,
      sessionId: parsed.sessionId,
      role: "user",
      content: parsed.message,
      contextSnippet: userContextSnippet,
      imageDataUrl: parsedImage ? parsed.imageDataUrl || null : null,
      citationsJson: "[]",
      partsJson: "[]",
      metaJson: "{}",
      attachmentsJson,
      parentMessageId: parentId,
      branchIndex: 0,
      isActiveBranch: 1,
      createdAt: now,
    };

    existingRows.push({
      id: userMsgId,
      sessionId: parsed.sessionId,
      role: "user",
      content: parsed.message,
      contextSnippet: userContextSnippet,
      imageDataUrl: parsedImage ? parsed.imageDataUrl || null : null,
      citationsJson: "[]",
      partsJson: "[]",
      metaJson: "{}",
      attachmentsJson,
      parentMessageId: parentId,
      branchIndex: 0,
      isActiveBranch: 1,
      createdAt: now,
      siblingIds: [userMsgId],
    });
    assistantParentId = userMsgId;

    shouldAutoTitle =
      existingRows.length === 1 &&
      (!sessionRow.title.trim() ||
        DEFAULT_SESSION_TITLES.has(sessionRow.title.trim()));

    if (shouldAutoTitle) {
      resolvedSessionTitle = parsed.message.slice(0, 60);
    }
  }

  return {
    existingRows, effectiveAttachments, deactivateAssistantSiblingsParentId,
    assistantParentId, assistantBranchIndex, emptyAssistantIdsToDelete, now, pendingUserRow,
    deactivateSiblingsParentId, shouldAutoTitle, resolvedSessionTitle,
    previousActiveSiblingId,
  };
}
