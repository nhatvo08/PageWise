import { asc, desc, eq, and, isNull } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { assertChatSessionIdle, stopSessionChatRuns } from "@/features/chat/server";
import type { TutorMode } from "@/contracts";
import type {
  ChatAttachmentItem,
  ChatMessageMeta,
  ChatMessagePart,
  ChatRuntimeOptions,
} from "@/features/chat/server";
import { createId } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import type {
  CourseChatMessage,
  CourseChatSessionDetail,
  CourseChatSessionSummary,
  CreateCourseChatSessionInput,
  CrossDocCitation,
  UpdateCourseChatSessionInput,
} from "./schemas";

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function ensureCourseExists(courseId: string): void {
  const db = getDb();
  const row = db
    .select({ id: schema.courses.id })
    .from(schema.courses)
    .where(eq(schema.courses.id, courseId))
    .get();
  if (!row) {
    throw new ApiError(404, "Course not found");
  }
}

type CourseMsgRow = typeof schema.courseChatMessages.$inferSelect;

/**
 * Resolves the currently active linear branch from a session's message tree,
 * staying 100% compatible with legacy flat messages where parentMessageId is null.
 */
export function resolveActiveCourseMessageChain(rows: CourseMsgRow[]): CourseMsgRow[] {
  if (rows.length === 0) return [];
  const hasAnyParent = rows.some((r) => r.parentMessageId !== null);
  if (!hasAnyParent) {
    const active = rows.filter((r) => r.isActiveBranch !== 0);
    return active.length > 0 ? active : rows;
  }

  const childrenByParent = new Map<string | null, CourseMsgRow[]>();
  for (const row of rows) {
    const key = row.parentMessageId ?? null;
    const list = childrenByParent.get(key) ?? [];
    list.push(row);
    childrenByParent.set(key, list);
  }

  const chain: CourseMsgRow[] = [];
  const visited = new Set<string>();
  let currentParent: string | null = null;
  while (true) {
    const candidates: CourseMsgRow[] = childrenByParent.get(currentParent) ?? [];
    if (candidates.length === 0) break;
    const chosen: CourseMsgRow | undefined =
      candidates.find((c: CourseMsgRow) => c.isActiveBranch !== 0 && !visited.has(c.id)) ??
      candidates.find((c: CourseMsgRow) => !visited.has(c.id));
    if (!chosen) break;
    visited.add(chosen.id);
    chain.push(chosen);
    currentParent = chosen.id;
  }
  return chain;
}

export function repairLegacyCourseMessageParents(sessionId: string): void {
  const db = getDb();
  const rows = db
    .select()
    .from(schema.courseChatMessages)
    .where(eq(schema.courseChatMessages.sessionId, sessionId))
    .orderBy(asc(schema.courseChatMessages.createdAt))
    .all();
  if (rows.length <= 1) return;
  const allNull = rows.every((r) => r.parentMessageId === null);
  if (!allNull) return;
  const sqlite = getSqlite();
  sqlite.transaction(() => {
    for (let i = 1; i < rows.length; i++) {
      db.update(schema.courseChatMessages)
        .set({ parentMessageId: rows[i - 1].id, isActiveBranch: 1, branchIndex: 0 })
        .where(eq(schema.courseChatMessages.id, rows[i].id))
        .run();
    }
  })();
}

export function listCourseChatSessions(
  courseId: string
): CourseChatSessionSummary[] {
  ensureCourseExists(courseId);
  const db = getDb();
  const sqlite = getSqlite();

  const rows = db
    .select()
    .from(schema.courseChatSessions)
    .where(eq(schema.courseChatSessions.courseId, courseId))
    .orderBy(desc(schema.courseChatSessions.updatedAt))
    .all();

  if (rows.length === 0) return [];

  const counts = sqlite
    .prepare(
      `SELECT session_id AS sid, COUNT(*) AS cnt
       FROM course_chat_messages
       WHERE session_id IN (${rows.map(() => "?").join(", ")})
       GROUP BY session_id`
    )
    .all(...rows.map((r) => r.id)) as Array<{ sid: string; cnt: number }>;

  const countMap = new Map(counts.map((c) => [c.sid, c.cnt]));

  return rows.map((r) => ({
    id: r.id,
    courseId: r.courseId,
    title: r.title,
    mode: (r.mode || "standard") as TutorMode,
    selectedDocIds: r.selectedDocIdsJson
      ? safeParseJson<string[] | null>(r.selectedDocIdsJson, null)
      : null,
    providerId: r.providerId ?? null,
    settings: safeParseJson<ChatRuntimeOptions>(r.settingsJson, {}),
    messageCount: countMap.get(r.id) || 0,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  }));
}

export function getCourseChatSession(
  courseId: string,
  sessionId: string
): CourseChatSessionDetail {
  const db = getDb();
  const row = db
    .select()
    .from(schema.courseChatSessions)
    .where(
      and(
        eq(schema.courseChatSessions.id, sessionId),
        eq(schema.courseChatSessions.courseId, courseId)
      )
    )
    .get();

  if (!row) {
    throw new ApiError(404, "Chat session not found");
  }

  const allRows = db
    .select()
    .from(schema.courseChatMessages)
    .where(eq(schema.courseChatMessages.sessionId, sessionId))
    .orderBy(asc(schema.courseChatMessages.createdAt))
    .all();

  const siblingsByParent = new Map<string | null, string[]>();
  const hasAnyParent = allRows.some((r) => r.parentMessageId !== null);
  if (hasAnyParent) {
    for (const r of allRows) {
      const key = r.parentMessageId ?? null;
      const list = siblingsByParent.get(key) ?? [];
      list.push(r.id);
      siblingsByParent.set(key, list);
    }
  }

  const activeChain = resolveActiveCourseMessageChain(allRows);
  const messages: CourseChatMessage[] = activeChain.map((m) => {
    const siblings = hasAnyParent ? siblingsByParent.get(m.parentMessageId ?? null) : undefined;
    return {
      id: m.id,
      role: m.role as "user" | "assistant",
      content: m.content,
      citations: safeParseJson<CrossDocCitation[]>(m.citationsJson, []),
      followups: safeParseJson<string[]>(m.followupsJson, []),
      parts: safeParseJson<ChatMessagePart[]>(m.partsJson, []),
      meta: safeParseJson<ChatMessageMeta>(m.metaJson, {}),
      attachments: safeParseJson<ChatAttachmentItem[]>(m.attachmentsJson, []),
      imageDataUrl: m.imageDataUrl ?? null,
      parentMessageId: m.parentMessageId ?? null,
      branchIndex: m.branchIndex ?? 0,
      siblingIds: siblings && siblings.length > 1 ? siblings : undefined,
      createdAt: m.createdAt,
    };
  });

  return {
    id: row.id,
    courseId: row.courseId,
    title: row.title,
    mode: (row.mode || "standard") as TutorMode,
    selectedDocIds: row.selectedDocIdsJson
      ? safeParseJson<string[] | null>(row.selectedDocIdsJson, null)
      : null,
    providerId: row.providerId ?? null,
    settings: safeParseJson<ChatRuntimeOptions>(row.settingsJson, {}),
    messageCount: messages.length,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    messages,
  };
}

export function createCourseChatSession(
  courseId: string,
  parsed: CreateCourseChatSessionInput
): CourseChatSessionDetail {
  ensureCourseExists(courseId);
  const db = getDb();
  const now = Date.now();
  const id = createId("ccs");
  const title = parsed.title.trim() || "New Chat";

  db.insert(schema.courseChatSessions)
    .values({
      id,
      courseId,
      title,
      mode: parsed.mode,
      selectedDocIdsJson:
        parsed.selectedDocIds !== undefined && parsed.selectedDocIds !== null
          ? JSON.stringify(parsed.selectedDocIds)
          : null,
      providerId: parsed.providerId ?? null,
      settingsJson: JSON.stringify(parsed.settings ?? {}),
      createdAt: now,
      updatedAt: now,
    })
    .run();

  return getCourseChatSession(courseId, id);
}

export function updateCourseChatSession(
  courseId: string,
  sessionId: string,
  parsed: UpdateCourseChatSessionInput
): CourseChatSessionDetail {
  const db = getDb();
  const existing = db
    .select()
    .from(schema.courseChatSessions)
    .where(
      and(
        eq(schema.courseChatSessions.id, sessionId),
        eq(schema.courseChatSessions.courseId, courseId)
      )
    )
    .get();
  if (!existing) {
    throw new ApiError(404, "Chat session not found");
  }

  const updates: Partial<typeof schema.courseChatSessions.$inferInsert> = {
    updatedAt: Date.now(),
  };
  if (parsed.title !== undefined) updates.title = parsed.title.trim();
  if (parsed.mode !== undefined) updates.mode = parsed.mode;
  if (parsed.selectedDocIds !== undefined) {
    updates.selectedDocIdsJson =
      parsed.selectedDocIds === null
        ? null
        : JSON.stringify(parsed.selectedDocIds);
  }
  if (parsed.providerId !== undefined) {
    updates.providerId = parsed.providerId;
  }
  if (parsed.settings !== undefined) {
    const prev = safeParseJson<ChatRuntimeOptions>(existing.settingsJson, {});
    updates.settingsJson = JSON.stringify({ ...prev, ...parsed.settings });
  }

  db.update(schema.courseChatSessions)
    .set(updates)
    .where(eq(schema.courseChatSessions.id, sessionId))
    .run();

  return getCourseChatSession(courseId, sessionId);
}

export function deleteCourseChatSession(courseId: string, sessionId: string) {
  const db = getDb();
  const existing = db
    .select({ id: schema.courseChatSessions.id })
    .from(schema.courseChatSessions)
    .where(
      and(
        eq(schema.courseChatSessions.id, sessionId),
        eq(schema.courseChatSessions.courseId, courseId)
      )
    )
    .get();
  if (!existing) {
    throw new ApiError(404, "Chat session not found");
  }
  stopSessionChatRuns(sessionId);
  db.delete(schema.courseChatSessions)
    .where(eq(schema.courseChatSessions.id, sessionId))
    .run();
  return { ok: true };
}

export function switchCourseActiveBranch(
  courseId: string,
  sessionId: string,
  targetMessageId: string
): CourseChatSessionDetail {
  const db = getDb();
  const session = db
    .select({ id: schema.courseChatSessions.id })
    .from(schema.courseChatSessions)
    .where(
      and(
        eq(schema.courseChatSessions.id, sessionId),
        eq(schema.courseChatSessions.courseId, courseId)
      )
    )
    .get();
  if (!session) throw new ApiError(404, "Chat session not found");

  assertChatSessionIdle(sessionId);
  repairLegacyCourseMessageParents(sessionId);

  const target = db
    .select()
    .from(schema.courseChatMessages)
    .where(
      and(
        eq(schema.courseChatMessages.id, targetMessageId),
        eq(schema.courseChatMessages.sessionId, sessionId)
      )
    )
    .get();
  if (!target) throw new ApiError(404, "Message not found");

  getSqlite().transaction(() => {
    if (target.parentMessageId === null) {
      db.update(schema.courseChatMessages)
        .set({ isActiveBranch: 0 })
        .where(
          and(
            eq(schema.courseChatMessages.sessionId, sessionId),
            isNull(schema.courseChatMessages.parentMessageId)
          )
        )
        .run();
    } else {
      db.update(schema.courseChatMessages)
        .set({ isActiveBranch: 0 })
        .where(
          and(
            eq(schema.courseChatMessages.sessionId, sessionId),
            eq(schema.courseChatMessages.parentMessageId, target.parentMessageId)
          )
        )
        .run();
    }
    db.update(schema.courseChatMessages)
      .set({ isActiveBranch: 1 })
      .where(eq(schema.courseChatMessages.id, target.id))
      .run();
  })();

  return getCourseChatSession(courseId, sessionId);
}

export function saveCourseChatMessage(opts: {
  id?: string;
  courseId: string;
  sessionId: string;
  role: "user" | "assistant";
  content: string;
  citations?: CrossDocCitation[];
  followups?: string[];
  parts?: ChatMessagePart[];
  meta?: ChatMessageMeta;
  attachments?: ChatAttachmentItem[];
  imageDataUrl?: string | null;
  parentMessageId?: string | null;
  branchIndex?: number;
  isActiveBranch?: number;
  autoTitleFromUserText?: string;
}): string {
  const db = getDb();
  const session = db
    .select()
    .from(schema.courseChatSessions)
    .where(
      and(
        eq(schema.courseChatSessions.id, opts.sessionId),
        eq(schema.courseChatSessions.courseId, opts.courseId)
      )
    )
    .get();
  if (!session) {
    throw new ApiError(404, "Chat session not found");
  }

  const now = Date.now();
  const id = opts.id || createId("ccm");

  let parentMessageId = opts.parentMessageId;
  if (parentMessageId === undefined) {
    const existing = db
      .select()
      .from(schema.courseChatMessages)
      .where(eq(schema.courseChatMessages.sessionId, opts.sessionId))
      .orderBy(asc(schema.courseChatMessages.createdAt))
      .all();
    const chain = resolveActiveCourseMessageChain(existing);
    parentMessageId = chain.length > 0 ? chain[chain.length - 1].id : null;
  }

  db.insert(schema.courseChatMessages)
    .values({
      id,
      sessionId: opts.sessionId,
      role: opts.role,
      content: opts.content,
      citationsJson: JSON.stringify(opts.citations ?? []),
      followupsJson: JSON.stringify(opts.followups ?? []),
      partsJson: JSON.stringify(opts.parts ?? []),
      metaJson: JSON.stringify(opts.meta ?? {}),
      attachmentsJson: JSON.stringify(opts.attachments ?? []),
      imageDataUrl: opts.imageDataUrl ?? null,
      parentMessageId: parentMessageId ?? null,
      branchIndex: opts.branchIndex ?? 0,
      isActiveBranch: opts.isActiveBranch ?? 1,
      createdAt: now,
    })
    .run();

  const sessionUpdates: Partial<typeof schema.courseChatSessions.$inferInsert> =
    { updatedAt: now };

  if (
    opts.autoTitleFromUserText &&
    (session.title === "New Chat" || session.title === "Cuộc trò chuyện mới")
  ) {
    const cleaned = opts.autoTitleFromUserText.replace(/\s+/g, " ").trim();
    sessionUpdates.title =
      cleaned.length > 60 ? `${cleaned.slice(0, 57)}...` : cleaned;
  }

  db.update(schema.courseChatSessions)
    .set(sessionUpdates)
    .where(eq(schema.courseChatSessions.id, opts.sessionId))
    .run();

  return id;
}
