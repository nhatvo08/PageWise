import { asc, desc, eq, and } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import type { TutorMode } from "@/contracts";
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

  const msgRows = db
    .select()
    .from(schema.courseChatMessages)
    .where(eq(schema.courseChatMessages.sessionId, sessionId))
    .orderBy(asc(schema.courseChatMessages.createdAt))
    .all();

  const messages: CourseChatMessage[] = msgRows.map((m) => ({
    id: m.id,
    role: m.role as "user" | "assistant",
    content: m.content,
    citations: safeParseJson<CrossDocCitation[]>(m.citationsJson, []),
    followups: safeParseJson<string[]>(m.followupsJson, []),
    createdAt: m.createdAt,
  }));

  return {
    id: row.id,
    courseId: row.courseId,
    title: row.title,
    mode: (row.mode || "standard") as TutorMode,
    selectedDocIds: row.selectedDocIdsJson
      ? safeParseJson<string[] | null>(row.selectedDocIdsJson, null)
      : null,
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
  db.delete(schema.courseChatSessions)
    .where(eq(schema.courseChatSessions.id, sessionId))
    .run();
  return { ok: true };
}

export function saveCourseChatMessage(opts: {
  courseId: string;
  sessionId: string;
  role: "user" | "assistant";
  content: string;
  citations?: CrossDocCitation[];
  followups?: string[];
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
  const id = createId("ccm");
  db.insert(schema.courseChatMessages)
    .values({
      id,
      sessionId: opts.sessionId,
      role: opts.role,
      content: opts.content,
      citationsJson: JSON.stringify(opts.citations ?? []),
      followupsJson: JSON.stringify(opts.followups ?? []),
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
