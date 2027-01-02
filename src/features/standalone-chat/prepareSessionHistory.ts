import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import { translations } from "@/lib/i18n/translations";
import { ApiError } from "@/shared/api/route-handler";
import {
  DEFAULT_CHAT_SESSION_TITLES, hasVisibleAssistantResult, repairLegacyMessageParents,
  resolveActiveMessageChain, resolveEditBranchPosition, truncateChatTitle,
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

type ActiveMessageChain = ReturnType<typeof resolveActiveMessageChain>;
type ChatMessageInsert = typeof schema.chatMessages.$inferInsert;
type AttachmentsInput = NonNullable<StandaloneStreamRequestInput["attachments"]>;

interface TurnResolution {
  pendingUserRow: ChatMessageInsert | null;
  deactivateSiblingsParentId: string | null | undefined;
  deactivateAssistantSiblingsParentId: string | null;
  assistantBranchIndex: number;
  assistantParentId: string | null;
  assistantIsActive: number;
  effectiveAttachments: StandaloneStreamRequestInput["attachments"];
  previousActiveUserSiblingId: string | null;
  resolvedSessionTitle?: string;
}

function trimTrailingEmptyAssistant(
  existingRows: ActiveMessageChain,
  parsed: StandaloneStreamRequestInput,
  emptyAssistantIdsToDelete: string[]
) {
  // Remove a trailing failed/tool-only assistant before appending a fresh turn.
  if (parsed.existingUserMessageId || parsed.editMessageId || parsed.regenerate) {
    return;
  }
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

function appendPendingUserMessage(
  existingRows: ActiveMessageChain,
  params: {
    sessionId: string;
    content: string;
    imageDataUrl: string | null;
    attachments: AttachmentsInput;
    parentMessageId: string | null;
    branchIndex: number;
    createdAt: number;
  }
): ChatMessageInsert {
  const userMsgId = createId("msg");
  const pendingUserRow: ChatMessageInsert = {
    id: userMsgId,
    sessionId: params.sessionId,
    role: "user",
    content: params.content,
    contextSnippet: null,
    imageDataUrl: params.imageDataUrl,
    citationsJson: "[]",
    partsJson: "[]",
    metaJson: "{}",
    attachmentsJson: JSON.stringify(params.attachments),
    parentMessageId: params.parentMessageId,
    branchIndex: params.branchIndex,
    isActiveBranch: 1,
    createdAt: params.createdAt,
  };
  existingRows.push({
    ...pendingUserRow,
    contextSnippet: null,
    imageDataUrl: pendingUserRow.imageDataUrl ?? null,
    citationsJson: "[]",
    partsJson: "[]",
    metaJson: "{}",
    attachmentsJson: pendingUserRow.attachmentsJson ?? "[]",
    parentMessageId: params.parentMessageId,
    branchIndex: params.branchIndex,
    isActiveBranch: 1,
    siblingIds: [userMsgId],
  });
  return pendingUserRow;
}

function resolveCompareTurn(
  existingRows: ActiveMessageChain,
  parsed: StandaloneStreamRequestInput
): Partial<TurnResolution> {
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
  return {
    assistantParentId: parsed.existingUserMessageId,
    assistantBranchIndex: parsed.compareSlot === "B" ? 1 : 0,
    assistantIsActive: parsed.compareSlot === "B" ? 0 : 1,
  };
}

function resolveEditTurn(params: {
  existingRows: ActiveMessageChain;
  allSessionRows: typeof schema.chatMessages.$inferSelect[];
  parsed: StandaloneStreamRequestInput;
  parsedImage: ParsedImageDataUrl | null;
  now: number;
}): Partial<TurnResolution> {
  const { existingRows, allSessionRows, parsed, parsedImage, now } = params;
  const { targetIdx, targetRow, branchParentId, nextBranchIdx } =
    resolveEditBranchPosition(
      existingRows,
      allSessionRows,
      parsed.editMessageId!,
      parsed.locale
    );
  existingRows.splice(targetIdx);

  const inheritedAttachments = safeJsonParse<AttachmentsInput>(
    targetRow.attachmentsJson,
    []
  );
  const attachmentsForTurn =
    parsed.attachments && parsed.attachments.length > 0
      ? parsed.attachments
      : inheritedAttachments;
  const pendingUserRow = appendPendingUserMessage(existingRows, {
    sessionId: parsed.sessionId,
    content: parsed.message,
    imageDataUrl: parsedImage
      ? parsed.imageDataUrl || null
      : targetRow.imageDataUrl ?? null,
    attachments: attachmentsForTurn,
    parentMessageId: branchParentId,
    branchIndex: nextBranchIdx,
    createdAt: now,
  });

  return {
    deactivateSiblingsParentId: branchParentId,
    previousActiveUserSiblingId: targetRow.id,
    effectiveAttachments: attachmentsForTurn,
    pendingUserRow,
    assistantParentId: pendingUserRow.id,
  };
}

function resolveRegenerateTurn(params: {
  existingRows: ActiveMessageChain;
  allSessionRows: typeof schema.chatMessages.$inferSelect[];
  parsed: StandaloneStreamRequestInput;
  emptyAssistantIdsToDelete: string[];
}): Partial<TurnResolution> {
  const { existingRows, allSessionRows, parsed, emptyAssistantIdsToDelete } = params;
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
  const assistantParentId = prevUser.id;
  const assistantSiblings = assistantParentId
    ? allSessionRows.filter(
        (r) => r.role === "assistant" && r.parentMessageId === assistantParentId
      )
    : [];
  const assistantBranchIndex =
    assistantSiblings.reduce((acc, s) => Math.max(acc, s.branchIndex), -1) + 1;

  let effectiveAttachments = parsed.attachments;
  if (!parsed.attachments || parsed.attachments.length === 0) {
    const storedAttachments = safeJsonParse<AttachmentsInput>(
      prevUser.attachmentsJson,
      []
    );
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

function resolveFreshUserTurn(params: {
  existingRows: ActiveMessageChain;
  parsed: StandaloneStreamRequestInput;
  parsedImage: ParsedImageDataUrl | null;
  now: number;
  defaults: SyncedChatDefaults;
  sessionRow: typeof schema.chatSessions.$inferSelect;
}): Partial<TurnResolution> {
  const { existingRows, parsed, parsedImage, now, defaults, sessionRow } = params;
  const parentId =
    existingRows.length > 0 ? existingRows[existingRows.length - 1].id : null;
  const pendingUserRow = appendPendingUserMessage(existingRows, {
    sessionId: parsed.sessionId,
    content: parsed.message,
    imageDataUrl: parsedImage ? parsed.imageDataUrl || null : null,
    attachments: parsed.attachments ?? [],
    parentMessageId: parentId,
    branchIndex: 0,
    createdAt: now,
  });

  const shouldAutoTitle =
    defaults.chatAutoTitle &&
    existingRows.length === 1 &&
    (!sessionRow.title.trim() || DEFAULT_TITLES.has(sessionRow.title.trim()));

  return {
    pendingUserRow,
    assistantParentId: pendingUserRow.id,
    resolvedSessionTitle: shouldAutoTitle
      ? truncateChatTitle(parsed.message.replace(/\s+/g, " ").trim())
      : undefined,
  };
}

export function prepareSessionHistory({
  parsed,
  db,
  sessionRow,
  parsedImage,
  defaults,
}: PrepareSessionHistoryArgs) {
  repairLegacyMessageParents(parsed.sessionId);
  const allSessionRows = db
    .select()
    .from(schema.chatMessages)
    .where(eq(schema.chatMessages.sessionId, parsed.sessionId))
    .orderBy(asc(schema.chatMessages.createdAt))
    .all();

  const existingRows = resolveActiveMessageChain(allSessionRows).map((r) => ({ ...r }));
  const emptyAssistantIdsToDelete: string[] = [];
  trimTrailingEmptyAssistant(existingRows, parsed, emptyAssistantIdsToDelete);

  const now = Date.now();
  let patch: Partial<TurnResolution>;
  if (parsed.existingUserMessageId && parsed.compareGroupId) {
    patch = resolveCompareTurn(existingRows, parsed);
  } else if (parsed.editMessageId) {
    patch = resolveEditTurn({ existingRows, allSessionRows, parsed, parsedImage, now });
  } else if (parsed.regenerate) {
    patch = resolveRegenerateTurn({
      existingRows,
      allSessionRows,
      parsed,
      emptyAssistantIdsToDelete,
    });
  } else {
    patch = resolveFreshUserTurn({
      existingRows,
      parsed,
      parsedImage,
      now,
      defaults,
      sessionRow,
    });
  }

  return {
    existingRows,
    effectiveAttachments: patch.effectiveAttachments ?? parsed.attachments,
    resolvedSessionTitle: patch.resolvedSessionTitle ?? (sessionRow.title || ""),
    emptyAssistantIdsToDelete,
    deactivateSiblingsParentId: patch.deactivateSiblingsParentId,
    pendingUserRow: patch.pendingUserRow ?? null,
    deactivateAssistantSiblingsParentId:
      patch.deactivateAssistantSiblingsParentId ?? null,
    assistantParentId: patch.assistantParentId ?? null,
    assistantBranchIndex: patch.assistantBranchIndex ?? 0,
    assistantIsActive: patch.assistantIsActive ?? 1,
    previousActiveUserSiblingId: patch.previousActiveUserSiblingId ?? null,
  };
}
