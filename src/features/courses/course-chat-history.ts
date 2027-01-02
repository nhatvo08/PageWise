import type { ModelMessage, UserContent } from "ai";
import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import {
  buildAttachmentModelParts,
  compactConversationHistory,
  truncateChatTitle,
  type ChatAttachmentItem,
} from "@/features/chat/server";
import { ApiError } from "@/shared/api/route-handler";
import { translations } from "@/lib/i18n/translations";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import type { ResolvedProviderConfig } from "@/lib/ai/provider-factory";
import { parseAndValidateImageDataUrl, type ParsedImageDataUrl } from "@/lib/ai/vision-utils";
import { createId, safeJsonParse } from "@/lib/utils";
import {
  repairLegacyCourseMessageParents,
  resolveActiveCourseMessageChain,
} from "./chat-session-service";
import type { CourseChatRequestInput } from "./schemas";

export interface PreparedCourseTurn {
  userMessageId?: string;
  assistantId: string;
  resolvedSessionTitle: string;
  effectiveMessage: string;
  effectiveImage: ParsedImageDataUrl | null;
  effectiveAttachments: ChatAttachmentItem[];
  effectiveHistory: Array<{ role: "user" | "assistant"; content: string }>;
  historyMessages: ModelMessage[];
  rollingSummaryBlock: string;
  commitUserTurn: () => void;
  cleanupFailedUser: () => void;
  prepareAssistantBranch: () => {
    parentMessageId: string | null;
    branchIndex: number;
    deactivateSiblings: () => void;
  };
}

type CourseMessageRow = typeof schema.courseChatMessages.$inferSelect;
type CourseSessionRow = typeof schema.courseChatSessions.$inferSelect;

async function buildStatelessCourseTurn(
  assistantId: string,
  parsed: CourseChatRequestInput,
  parsedImage: ParsedImageDataUrl | null,
  attachments: ChatAttachmentItem[],
  caps: ModelCapabilities
): Promise<PreparedCourseTurn> {
  const baseHistory: ModelMessage[] = parsed.history.slice(-14).map((m) => ({
    role: m.role,
    content: m.content.slice(0, 6000),
  }));
  const userContent = await buildUserModelContent(
    parsed.message,
    parsedImage,
    attachments,
    caps,
    parsed.locale
  );
  return {
    assistantId,
    resolvedSessionTitle: "",
    effectiveMessage: parsed.message,
    effectiveImage: parsedImage,
    effectiveAttachments: attachments,
    effectiveHistory: parsed.history.slice(-14),
    historyMessages: [...baseHistory, { role: "user", content: userContent }],
    rollingSummaryBlock: "",
    commitUserTurn: () => {},
    cleanupFailedUser: () => {},
    prepareAssistantBranch: () => ({
      parentMessageId: null,
      branchIndex: 0,
      deactivateSiblings: () => {},
    }),
  };
}

function resolveCourseTurnBranching(
  allRows: CourseMessageRow[],
  activeChain: CourseMessageRow[],
  parsed: CourseChatRequestInput,
  parsedImage: ParsedImageDataUrl | null,
  attachments: ChatAttachmentItem[]
) {
  let historyRows = activeChain;
  let userParentId: string | null = activeChain.length > 0 ? activeChain[activeChain.length - 1].id : null;
  let userBranchIndex = 0;
  let deactivateUserSiblingsParentId: string | null | undefined;
  let previousActiveUserSiblingId: string | null = null;
  let assistantParentId: string | null = null;
  let assistantBranchIndex = 0;
  let deactivateAssistantSiblingsParentId: string | null | undefined;

  let pendingUserId: string | undefined;
  let userMessageText = parsed.message;
  let effectiveImage = parsedImage;
  let effectiveImageDataUrl: string | null = parsed.imageDataUrl ?? null;
  let effectiveAttachments = attachments;

  if (parsed.regenerate && parsed.editMessageId) throw new ApiError(400, "Conflicting turn options");
  if (parsed.regenerate) {
    const lastUser = [...activeChain].reverse().find((r) => r.role === "user");
    if (!lastUser) throw new ApiError(409, translations[parsed.locale].chatMissingPrompt);
    const lastUserIdx = activeChain.findIndex((r) => r.id === lastUser.id);
    historyRows = activeChain.slice(0, lastUserIdx);
    userMessageText = lastUser.content;
    assistantParentId = lastUser.id;
    assistantBranchIndex = allRows.filter((r) => r.parentMessageId === lastUser.id).length;
    deactivateAssistantSiblingsParentId = lastUser.id;
    if (!effectiveImage && lastUser.imageDataUrl) {
      effectiveImageDataUrl = lastUser.imageDataUrl;
      try {
        effectiveImage = parseAndValidateImageDataUrl(lastUser.imageDataUrl, parsed.locale);
      } catch {
        effectiveImage = null;
      }
    }
    if (effectiveAttachments.length === 0) {
      effectiveAttachments = safeJsonParse<ChatAttachmentItem[]>(lastUser.attachmentsJson, []);
    }
  } else if (parsed.editMessageId) {
    const edited = activeChain.find((r) => r.id === parsed.editMessageId && r.role === "user");
    if (!edited) throw new ApiError(409, translations[parsed.locale].chatMissingPrompt);
    userParentId = edited.parentMessageId ?? null;
    const siblings = allRows.filter((r) => (r.parentMessageId ?? null) === userParentId);
    userBranchIndex = siblings.length;
    deactivateUserSiblingsParentId = userParentId;
    previousActiveUserSiblingId = siblings.find((s) => s.isActiveBranch !== 0)?.id ?? null;
    const editIdx = activeChain.findIndex((r) => r.id === edited.id);
    historyRows = activeChain.slice(0, editIdx);
    if (!effectiveImage && edited.imageDataUrl) {
      effectiveImageDataUrl = edited.imageDataUrl;
      effectiveImage = parseAndValidateImageDataUrl(edited.imageDataUrl, parsed.locale);
    }
    if (!effectiveAttachments.length) {
      effectiveAttachments = safeJsonParse<ChatAttachmentItem[]>(edited.attachmentsJson, []);
    }
    pendingUserId = createId("ccm");
    assistantParentId = pendingUserId;
  } else {
    pendingUserId = createId("ccm");
    assistantParentId = pendingUserId;
  }

  return {
    historyRows,
    userParentId,
    userBranchIndex,
    deactivateUserSiblingsParentId,
    previousActiveUserSiblingId,
    assistantParentId,
    assistantBranchIndex,
    deactivateAssistantSiblingsParentId,
    pendingUserId,
    userMessageText,
    effectiveImage,
    effectiveImageDataUrl,
    effectiveAttachments,
  };
}

async function compactCourseSessionHistory(
  sessionRow: CourseSessionRow,
  historyRows: CourseMessageRow[],
  providerCfg: ResolvedProviderConfig,
  locale: "vi" | "en"
) {
  const db = getDb();
  const rawHistory: ModelMessage[] = historyRows.map((m) => ({
    role: m.role as "user" | "assistant",
    content: m.content,
  }));
  const maxHistoryTokens = Math.min(
    24_000,
    Math.max(4_000, Math.floor((providerCfg.options?.contextWindow ?? 64_000) * 0.25))
  );
  const compacted = await compactConversationHistory({
    messages: rawHistory,
    maxHistoryTokens,
    existingSummary: sessionRow.rollingSummary || undefined,
    locale,
  });

  if (compacted.didCompact && compacted.compactedSummary) {
    try {
      db.update(schema.courseChatSessions)
        .set({ rollingSummary: compacted.compactedSummary })
        .where(eq(schema.courseChatSessions.id, sessionRow.id))
        .run();
    } catch {
      // non-fatal
    }
  }

  return {
    compactedMessages: compacted.messages,
    rollingSummaryBlock: compacted.compactedSummary
      ? `\n\nCONVERSATION SUMMARY:\n${compacted.compactedSummary}`
      : "",
  };
}

function deactivateCourseBranchSiblings(sessionId: string, parentId: string | null | undefined) {
  if (parentId === undefined) return;
  const db = getDb();
  db.update(schema.courseChatMessages)
    .set({ isActiveBranch: 0 })
    .where(
      and(
        eq(schema.courseChatMessages.sessionId, sessionId),
        parentId === null
          ? isNull(schema.courseChatMessages.parentMessageId)
          : eq(schema.courseChatMessages.parentMessageId, parentId)
      )
    )
    .run();
}

export async function prepareCourseChatTurn(opts: {
  courseId: string;
  parsed: CourseChatRequestInput;
  providerCfg: ResolvedProviderConfig;
  caps: ModelCapabilities;
  parsedImage: ParsedImageDataUrl | null;
}): Promise<PreparedCourseTurn> {
  const { courseId, parsed, providerCfg, caps, parsedImage } = opts;
  const db = getDb();
  const sqlite = getSqlite();
  const assistantId = createId("ccm");

  const sessionRow = parsed.sessionId
    ? db
        .select()
        .from(schema.courseChatSessions)
        .where(
          and(
            eq(schema.courseChatSessions.id, parsed.sessionId),
            eq(schema.courseChatSessions.courseId, courseId)
          )
        )
        .get()
    : null;

  const attachments: ChatAttachmentItem[] = parsed.attachments ?? [];
  if (!sessionRow) {
    return buildStatelessCourseTurn(assistantId, parsed, parsedImage, attachments, caps);
  }

  repairLegacyCourseMessageParents(sessionRow.id);
  const allRows = db
    .select()
    .from(schema.courseChatMessages)
    .where(eq(schema.courseChatMessages.sessionId, sessionRow.id))
    .orderBy(asc(schema.courseChatMessages.createdAt))
    .all();

  const activeChain = resolveActiveCourseMessageChain(allRows);
  const branch = resolveCourseTurnBranching(allRows, activeChain, parsed, parsedImage, attachments);

  let resolvedSessionTitle = sessionRow.title;
  const shouldAutoTitle =
    !parsed.regenerate &&
    activeChain.length === 0 &&
    (sessionRow.title === "New Chat" || sessionRow.title === "Cuộc trò chuyện mới");
  if (shouldAutoTitle) {
    const cleaned = branch.userMessageText.replace(/\s+/g, " ").trim();
    resolvedSessionTitle = cleaned.length > 60 ? `${truncateChatTitle(cleaned, 57)}...` : cleaned;
  }

  const { compactedMessages, rollingSummaryBlock } = await compactCourseSessionHistory(
    sessionRow,
    branch.historyRows,
    providerCfg,
    parsed.locale
  );

  const userContent = await buildUserModelContent(
    branch.userMessageText,
    branch.effectiveImage,
    branch.effectiveAttachments,
    caps,
    parsed.locale
  );

  let committedUser = false;
  const commitUserTurn = () => {
    if (parsed.regenerate || !branch.pendingUserId) return;
    const now = Date.now();
    sqlite.transaction(() => {
      deactivateCourseBranchSiblings(sessionRow.id, branch.deactivateUserSiblingsParentId);
      db.insert(schema.courseChatMessages)
        .values({
          id: branch.pendingUserId!,
          sessionId: sessionRow.id,
          role: "user",
          content: branch.userMessageText,
          citationsJson: "[]",
          followupsJson: "[]",
          partsJson: "[]",
          metaJson: "{}",
          attachmentsJson: JSON.stringify(branch.effectiveAttachments),
          imageDataUrl: branch.effectiveImageDataUrl,
          parentMessageId: branch.userParentId,
          branchIndex: branch.userBranchIndex,
          isActiveBranch: 1,
          createdAt: now,
        })
        .run();

      const patch: Partial<typeof schema.courseChatSessions.$inferInsert> = {
        mode: parsed.mode,
        updatedAt: now,
      };
      if (shouldAutoTitle) {
        db.update(schema.courseChatSessions).set({ title: resolvedSessionTitle })
          .where(and(eq(schema.courseChatSessions.id, sessionRow.id), eq(schema.courseChatSessions.title, sessionRow.title))).run();
      }
      if (parsed.providerId) patch.providerId = parsed.providerId;
      db.update(schema.courseChatSessions)
        .set(patch)
        .where(eq(schema.courseChatSessions.id, sessionRow.id))
        .run();
    })();
    committedUser = true;
  };

  const cleanupFailedUser = () => {
    if (!committedUser || !branch.pendingUserId) return;
    try {
      db.delete(schema.courseChatMessages)
        .where(eq(schema.courseChatMessages.id, branch.pendingUserId))
        .run();
      if (shouldAutoTitle) {
        db.update(schema.courseChatSessions).set({ title: sessionRow.title })
          .where(and(eq(schema.courseChatSessions.id, sessionRow.id), eq(schema.courseChatSessions.title, resolvedSessionTitle))).run();
      }
      if (branch.previousActiveUserSiblingId) {
        db.update(schema.courseChatMessages)
          .set({ isActiveBranch: 1 })
          .where(eq(schema.courseChatMessages.id, branch.previousActiveUserSiblingId))
          .run();
      }
    } catch {
      // ignore cleanup error
    }
  };

  return {
    userMessageId: branch.pendingUserId,
    assistantId,
    resolvedSessionTitle,
    effectiveMessage: branch.userMessageText,
    effectiveImage: branch.effectiveImage,
    effectiveAttachments: branch.effectiveAttachments,
    effectiveHistory: branch.historyRows.slice(-14).map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content.slice(0, 6000),
    })),
    historyMessages: [...compactedMessages, { role: "user", content: userContent }],
    rollingSummaryBlock,
    commitUserTurn,
    cleanupFailedUser,
    prepareAssistantBranch: () => ({
      parentMessageId: branch.assistantParentId,
      branchIndex: branch.assistantBranchIndex,
      deactivateSiblings: () =>
        deactivateCourseBranchSiblings(sessionRow.id, branch.deactivateAssistantSiblingsParentId),
    }),
  };
}

async function buildUserModelContent(
  text: string,
  parsedImage: ParsedImageDataUrl | null,
  attachments: ChatAttachmentItem[],
  caps: ModelCapabilities,
  locale: "vi" | "en"
): Promise<UserContent> {
  if (!parsedImage && attachments.length === 0) {
    return text;
  }
  const attachmentParts =
    attachments.length > 0 ? await buildAttachmentModelParts(attachments, caps, locale) : [];

  const contentParts: Exclude<UserContent, string> = [];
  if (parsedImage) {
    contentParts.push({
      type: "image",
      image: parsedImage.buffer,
      mediaType: parsedImage.mediaType,
    });
  }
  for (const p of attachmentParts) {
    contentParts.push(p);
  }
  contentParts.push({ type: "text", text });
  return contentParts;
}
