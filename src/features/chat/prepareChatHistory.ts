import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import { translations } from "@/lib/i18n/translations";
import { ApiError } from "@/shared/api/route-handler";
import type { ChatRequestInput } from "./schemas";
import { DEFAULT_CHAT_SESSION_TITLES, hasVisibleAssistantResult, truncateChatTitle } from "./service-helpers";
import {
  repairLegacyMessageParents,
  resolveActiveMessageChain,
  resolveEditBranchPosition,
} from "./branching";
import type { ParsedImageDataUrl } from "@/lib/ai/vision-utils";

export const DEFAULT_SESSION_TITLES = DEFAULT_CHAT_SESSION_TITLES;

interface PrepareChatHistoryArgs {
  parsed: ChatRequestInput;
  db: ReturnType<typeof getDb>;
  sessionRow: typeof schema.chatSessions.$inferSelect;
  parsedImage: ParsedImageDataUrl | null;
}

type ActiveMessageRow = ReturnType<typeof resolveActiveMessageChain>[number];
type SessionMessageRow = typeof schema.chatMessages.$inferSelect;
type PendingUserInsert = typeof schema.chatMessages.$inferInsert;

function trimTrailingEmptyAssistants(existingRows: ActiveMessageRow[]): string[] {
  const emptyAssistantIds: string[] = [];
  while (existingRows.length > 0) {
    const last = existingRows[existingRows.length - 1];
    if (
      last.role !== "assistant" ||
      hasVisibleAssistantResult(last.content, last.partsJson)
    ) {
      break;
    }
    emptyAssistantIds.push(last.id);
    existingRows.pop();
  }
  return emptyAssistantIds;
}

function buildPendingUserRow(opts: {
  userMsgId: string;
  sessionId: string;
  message: string;
  contextSnippet: string | null;
  imageDataUrl: string | null;
  attachmentsJson: string;
  parentMessageId: string | null;
  branchIndex: number;
  now: number;
}) {
  return {
    id: opts.userMsgId,
    sessionId: opts.sessionId,
    role: "user" as const,
    content: opts.message,
    contextSnippet: opts.contextSnippet,
    imageDataUrl: opts.imageDataUrl,
    citationsJson: "[]",
    partsJson: "[]",
    metaJson: "{}",
    attachmentsJson: opts.attachmentsJson,
    parentMessageId: opts.parentMessageId,
    branchIndex: opts.branchIndex,
    isActiveBranch: 1,
    createdAt: opts.now,
  };
}

function prepareEditedTurn(
  parsed: ChatRequestInput,
  parsedImage: ParsedImageDataUrl | null,
  existingRows: ActiveMessageRow[],
  allSessionRows: SessionMessageRow[],
  now: number
) {
  const { targetIdx, targetRow, branchParentId, nextBranchIdx } =
    resolveEditBranchPosition(
      existingRows,
      allSessionRows,
      parsed.editMessageId!,
      parsed.locale
    );
  existingRows.splice(targetIdx);

  const userMsgId = createId("msg");
  const inheritedAttachments = safeJsonParse<
    NonNullable<ChatRequestInput["attachments"]>
  >(targetRow.attachmentsJson, []);
  const effectiveAttachments =
    parsed.attachments && parsed.attachments.length > 0
      ? parsed.attachments
      : inheritedAttachments;
  const nextUserRow = buildPendingUserRow({
    userMsgId,
    sessionId: parsed.sessionId,
    message: parsed.message,
    contextSnippet: parsed.selectedText?.slice(0, 500) || null,
    imageDataUrl: parsedImage
      ? parsed.imageDataUrl || null
      : targetRow.imageDataUrl ?? null,
    attachmentsJson: JSON.stringify(effectiveAttachments),
    parentMessageId: branchParentId,
    branchIndex: nextBranchIdx,
    now,
  });
  existingRows.push({ ...nextUserRow, siblingIds: [userMsgId] });

  return {
    pendingUserRow: nextUserRow as PendingUserInsert,
    effectiveAttachments,
    deactivateSiblingsParentId: branchParentId,
    previousActiveSiblingId: targetRow.id,
    assistantParentId: userMsgId,
  };
}

function prepareRegeneratedTurn(
  parsed: ChatRequestInput,
  existingRows: ActiveMessageRow[],
  allSessionRows: SessionMessageRow[],
  emptyAssistantIdsToDelete: string[]
) {
  if (parsed.regenerateMessageId) {
    const targetIdx = existingRows.findIndex(
      (m) => m.id === parsed.regenerateMessageId && m.role === "assistant"
    );
    if (targetIdx < 0) {
      throw new ApiError(409, translations[parsed.locale].chatMissingPrompt);
    }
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
  const assistantParentId = prevUser.id;
  const siblingAssistants = allSessionRows.filter(
    (r) => r.role === "assistant" && r.parentMessageId === assistantParentId
  );
  const assistantBranchIndex =
    siblingAssistants.reduce((acc, s) => Math.max(acc, s.branchIndex), -1) + 1;

  let effectiveAttachments = parsed.attachments;
  if (!parsed.attachments || parsed.attachments.length === 0) {
    const storedAttachments = safeJsonParse<
      NonNullable<ChatRequestInput["attachments"]>
    >(prevUser.attachmentsJson, []);
    if (storedAttachments.length > 0) {
      effectiveAttachments = storedAttachments;
    }
  }
  return {
    assistantParentId,
    deactivateAssistantSiblingsParentId: assistantParentId,
    assistantBranchIndex,
    effectiveAttachments,
  };
}

function prepareNewUserTurn(
  parsed: ChatRequestInput,
  parsedImage: ParsedImageDataUrl | null,
  existingRows: ActiveMessageRow[],
  sessionRow: typeof schema.chatSessions.$inferSelect,
  now: number
) {
  const userMsgId = createId("msg");
  const parentId =
    existingRows.length > 0
      ? existingRows[existingRows.length - 1].id
      : null;
  const userContextSnippet =
    parsed.selectedText?.slice(0, 500) ||
    (parsedImage
      ? parsed.locale === "vi"
        ? "[Ảnh đính kèm]"
        : "[Attached image]"
      : null);
  const pendingUserRow = buildPendingUserRow({
    userMsgId,
    sessionId: parsed.sessionId,
    message: parsed.message,
    contextSnippet: userContextSnippet,
    imageDataUrl: parsedImage ? parsed.imageDataUrl || null : null,
    attachmentsJson: JSON.stringify(parsed.attachments ?? []),
    parentMessageId: parentId,
    branchIndex: 0,
    now,
  });
  existingRows.push({ ...pendingUserRow, siblingIds: [userMsgId] });

  const shouldAutoTitle =
    existingRows.length === 1 &&
    (!sessionRow.title.trim() ||
      DEFAULT_SESSION_TITLES.has(sessionRow.title.trim()));

  return {
    pendingUserRow: pendingUserRow as PendingUserInsert,
    assistantParentId: userMsgId,
    shouldAutoTitle,
    resolvedSessionTitle: shouldAutoTitle
      ? truncateChatTitle(parsed.message)
      : sessionRow.title || "",
  };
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
  let pendingUserRow: PendingUserInsert | null = null;
  let shouldAutoTitle = false;
  let deactivateSiblingsParentId: string | null | undefined = undefined;
  let deactivateAssistantSiblingsParentId: string | null = null;
  let assistantBranchIndex = 0;
  let previousActiveSiblingId: string | null = null;
  let assistantParentId: string | null = null;
  let effectiveAttachments = parsed.attachments;

  // Drop a previous failed/tool-only assistant with no usable result before
  // appending a new turn, so it can never become a blank ancestor.
  const emptyAssistantIdsToDelete =
    !parsed.editMessageId && !parsed.regenerate
      ? trimTrailingEmptyAssistants(existingRows)
      : [];

  if (parsed.editMessageId) {
    const edited = prepareEditedTurn(parsed, parsedImage, existingRows, allSessionRows, now);
    pendingUserRow = edited.pendingUserRow;
    effectiveAttachments = edited.effectiveAttachments;
    deactivateSiblingsParentId = edited.deactivateSiblingsParentId;
    previousActiveSiblingId = edited.previousActiveSiblingId;
    assistantParentId = edited.assistantParentId;
  } else if (parsed.regenerate) {
    const regen = prepareRegeneratedTurn(
      parsed,
      existingRows,
      allSessionRows,
      emptyAssistantIdsToDelete
    );
    assistantParentId = regen.assistantParentId;
    deactivateAssistantSiblingsParentId = regen.deactivateAssistantSiblingsParentId;
    assistantBranchIndex = regen.assistantBranchIndex;
    effectiveAttachments = regen.effectiveAttachments;
  } else {
    const fresh = prepareNewUserTurn(parsed, parsedImage, existingRows, sessionRow, now);
    pendingUserRow = fresh.pendingUserRow;
    assistantParentId = fresh.assistantParentId;
    shouldAutoTitle = fresh.shouldAutoTitle;
    resolvedSessionTitle = fresh.resolvedSessionTitle;
  }

  return {
    existingRows, effectiveAttachments, deactivateAssistantSiblingsParentId,
    assistantParentId, assistantBranchIndex, emptyAssistantIdsToDelete, now, pendingUserRow,
    deactivateSiblingsParentId, shouldAutoTitle, resolvedSessionTitle,
    previousActiveSiblingId,
  };
}
