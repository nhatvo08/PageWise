import { asc, eq } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { resolveActiveMessageChain } from "@/features/chat/server";
import { createId, safeJsonParse } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import { z } from "zod";

export const forkToStandaloneSchema = z.object({
  sourceKind: z.enum(["document", "course"]),
  sourceSessionId: z.string().trim().min(1).max(120),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export type ForkToStandaloneInput = z.infer<typeof forkToStandaloneSchema>;

export interface ForkToStandaloneResult {
  sessionId: string;
  title: string;
  copiedMessages: number;
}

type CourseMsgRow = typeof schema.courseChatMessages.$inferSelect;

function resolveCourseLinearChain(rows: CourseMsgRow[]): CourseMsgRow[] {
  if (rows.length === 0) return [];
  const hasAnyParent = rows.some((r) => r.parentMessageId !== null);
  if (!hasAnyParent) {
    const active = rows.filter((r) => r.isActiveBranch !== 0);
    return active.length > 0 ? active : rows;
  }
  const byParent = new Map<string | null, CourseMsgRow[]>();
  for (const row of rows) {
    const key = row.parentMessageId ?? null;
    const list = byParent.get(key) ?? [];
    list.push(row);
    byParent.set(key, list);
  }
  const chain: CourseMsgRow[] = [];
  const seen = new Set<string>();
  let parent: string | null = null;
  while (true) {
    const candidates: CourseMsgRow[] = byParent.get(parent) ?? [];
    const next: CourseMsgRow | undefined =
      candidates.find((c) => c.isActiveBranch !== 0 && !seen.has(c.id)) ??
      candidates.find((c) => !seen.has(c.id));
    if (!next) break;
    seen.add(next.id);
    chain.push(next);
    parent = next.id;
  }
  return chain;
}

function persistForkedStandaloneSession(params: {
  newSessionId: string;
  now: number;
  providerId: string | null;
  title: string;
  mode: string;
  customSystemPrompt: string;
  nextSettings: Record<string, unknown>;
  rollingSummary: string;
  messages: Array<{
    role: string;
    content: string;
    contextSnippet: string | null;
    imageDataUrl: string | null;
    citationsJson: string;
    partsJson: string;
    metaJson: string;
    attachmentsJson: string;
  }>;
}): ForkToStandaloneResult {
  const db = getDb();
  const sqlite = getSqlite();
  sqlite.transaction(() => {
    db.insert(schema.chatSessions)
      .values({
        id: params.newSessionId,
        documentId: null,
        kind: "standalone",
        projectId: null,
        assistantId: "general",
        providerId: params.providerId,
        isPinned: 0,
        title: params.title,
        mode: params.mode || "standard",
        customSystemPrompt: params.customSystemPrompt,
        settingsJson: JSON.stringify(params.nextSettings),
        rollingSummary: params.rollingSummary,
        summaryThroughMessageId: null,
        createdAt: params.now,
        updatedAt: params.now,
      })
      .run();

    let prevId: string | null = null;
    params.messages.forEach((msg, idx) => {
      const clonedId = createId("msg");
      db.insert(schema.chatMessages)
        .values({
          id: clonedId,
          sessionId: params.newSessionId,
          role: msg.role,
          content: msg.content,
          contextSnippet: msg.contextSnippet,
          imageDataUrl: msg.imageDataUrl,
          citationsJson: msg.citationsJson,
          partsJson: msg.partsJson,
          metaJson: msg.metaJson,
          attachmentsJson: msg.attachmentsJson,
          parentMessageId: prevId,
          branchIndex: 0,
          isActiveBranch: 1,
          createdAt: params.now + idx,
        })
        .run();
      prevId = clonedId;
    });
  })();

  return {
    sessionId: params.newSessionId,
    title: params.title,
    copiedMessages: params.messages.length,
  };
}

export function forkSessionToStandalone(
  rawInput: ForkToStandaloneInput
): ForkToStandaloneResult {
  const input = forkToStandaloneSchema.parse(rawInput);
  const db = getDb();
  const now = Date.now();
  const newSessionId = createId("chat");

  if (input.sourceKind === "document") {
    const srcSession = db
      .select()
      .from(schema.chatSessions)
      .where(eq(schema.chatSessions.id, input.sourceSessionId))
      .get();
    if (!srcSession) throw new ApiError(404, "Source chat session not found");

    const doc = srcSession.documentId
      ? db
          .select({ id: schema.documents.id, title: schema.documents.title })
          .from(schema.documents)
          .where(eq(schema.documents.id, srcSession.documentId))
          .get()
      : null;

    const activeChain = resolveActiveMessageChain(
      db
        .select()
        .from(schema.chatMessages)
        .where(eq(schema.chatMessages.sessionId, srcSession.id))
        .orderBy(asc(schema.chatMessages.createdAt))
        .all()
    );
    const srcSettings = safeJsonParse<Record<string, unknown>>(srcSession.settingsJson, {});
    const title =
      srcSession.title && srcSession.title.trim()
        ? `${srcSession.title.slice(0, 100)}`
        : doc?.title || (input.locale === "vi" ? "Tiếp tục từ Tài liệu" : "Continued from Document");

    return persistForkedStandaloneSession({
      newSessionId,
      now,
      providerId: srcSession.providerId ?? null,
      title,
      mode: srcSession.mode || "standard",
      customSystemPrompt: srcSession.customSystemPrompt || "",
      nextSettings: {
        ...srcSettings,
        workspaceTools: true,
        workspaceRefs: doc ? [{ kind: "document", id: doc.id, title: doc.title }] : [],
        forkedFrom: {
          kind: "document",
          sessionId: srcSession.id,
          documentId: doc?.id ?? null,
          title: doc?.title ?? srcSession.title,
        },
      },
      rollingSummary: srcSession.rollingSummary || "",
      messages: activeChain,
    });
  }

  const srcCourseSession = db
    .select()
    .from(schema.courseChatSessions)
    .where(eq(schema.courseChatSessions.id, input.sourceSessionId))
    .get();
  if (!srcCourseSession) throw new ApiError(404, "Source course chat session not found");

  const course = db
    .select({ id: schema.courses.id, title: schema.courses.title })
    .from(schema.courses)
    .where(eq(schema.courses.id, srcCourseSession.courseId))
    .get();
  const activeChain = resolveCourseLinearChain(
    db
      .select()
      .from(schema.courseChatMessages)
      .where(eq(schema.courseChatMessages.sessionId, srcCourseSession.id))
      .orderBy(asc(schema.courseChatMessages.createdAt))
      .all()
  );
  const srcSettings = safeJsonParse<Record<string, unknown>>(srcCourseSession.settingsJson, {});
  const title =
    srcCourseSession.title && srcCourseSession.title.trim()
      ? srcCourseSession.title.slice(0, 100)
      : course?.title || (input.locale === "vi" ? "Tiếp tục từ Khóa học" : "Continued from Course");

  return persistForkedStandaloneSession({
    newSessionId,
    now,
    providerId: srcCourseSession.providerId ?? null,
    title,
    mode: srcCourseSession.mode || "standard",
    customSystemPrompt: "",
    nextSettings: {
      ...srcSettings,
      workspaceTools: true,
      workspaceRefs: course ? [{ kind: "course", id: course.id, title: course.title }] : [],
      forkedFrom: {
        kind: "course",
        sessionId: srcCourseSession.id,
        courseId: course?.id ?? null,
        title: course?.title ?? srcCourseSession.title,
      },
    },
    rollingSummary: srcCourseSession.rollingSummary || "",
    messages: activeChain.map((msg) => ({
      role: msg.role,
      content: msg.content,
      contextSnippet: null,
      imageDataUrl: msg.imageDataUrl,
      citationsJson: msg.citationsJson,
      partsJson: msg.partsJson,
      metaJson: msg.metaJson,
      attachmentsJson: "[]",
    })),
  });
}
