import { NextResponse } from "next/server";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";

import {
  chatRuntimeOptionsSchema,
  cleanupAttachmentsForDeletedSession,
  cleanupWorkspaceFilesForDeletedSession,
  getActiveChatRunsForSession,
  getRunningChatSessionIds,
  repairLegacyMessageParents,
  resolveActiveMessageChain,
  stopSessionChatRuns,
  switchActiveBranch,
} from "@/features/chat/server";

const createSessionSchema = z.object({
  documentId: z.string().min(1),
  title: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .optional()
    .default("Cuộc trò chuyện mới"),
  mode: z
    .enum(["general", "standard", "socratic", "intuitive", "exam"])
    .optional()
    .default("standard"),
  customSystemPrompt: z.string().max(4000).optional().default(""),
  settings: chatRuntimeOptionsSchema.optional(),
});

const updateSessionSchema = z
  .object({
    sessionId: z.string().min(1),
    title: z.string().trim().min(1).max(200).optional(),
    mode: z
      .enum(["general", "standard", "socratic", "intuitive", "exam"])
      .optional(),
    isPinned: z.boolean().optional(),
    customSystemPrompt: z.string().max(4000).optional(),
    settings: chatRuntimeOptionsSchema.optional(),
    activeBranchMessageId: z.string().min(1).optional(),
  })
  .refine(
    (v) =>
      v.title !== undefined ||
      v.mode !== undefined ||
      v.isPinned !== undefined ||
      v.customSystemPrompt !== undefined ||
      v.settings !== undefined ||
      v.activeBranchMessageId !== undefined,
    {
      message: "At least one updatable field must be provided",
    }
  );

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const documentId = searchParams.get("documentId");
  const sessionId = searchParams.get("sessionId");
  const db = getDb();

  if (sessionId) {
    repairLegacyMessageParents(sessionId);
    const rawMsgs = db
      .select()
      .from(schema.chatMessages)
      .where(eq(schema.chatMessages.sessionId, sessionId))
      .orderBy(asc(schema.chatMessages.createdAt))
      .all();

    const msgs = resolveActiveMessageChain(rawMsgs);

    return NextResponse.json({
      messages: msgs.map((m) => ({
        ...m,
        citations: safeJsonParse<
          Array<{
            unitIndex: number;
            unitLabel: string;
            heading?: string;
            snippet: string;
          }>
        >(m.citationsJson, []),
        parts: safeJsonParse(m.partsJson, []),
        meta: safeJsonParse(m.metaJson, {}),
        attachments: safeJsonParse(m.attachmentsJson, []),
      })),
      activeRuns: getActiveChatRunsForSession(sessionId),
    });
  }

  if (!documentId) {
    throw new ApiError(400, "documentId or sessionId required");
  }

  const sessions = db
    .select()
    .from(schema.chatSessions)
    .where(eq(schema.chatSessions.documentId, documentId))
    .orderBy(desc(schema.chatSessions.isPinned), desc(schema.chatSessions.updatedAt))
    .all();

  const runningSet = new Set(getRunningChatSessionIds());
  return NextResponse.json({
    sessions: sessions.map((s) => ({
      ...s,
      isPinned: Boolean(s.isPinned),
      settings: safeJsonParse(s.settingsJson, {}),
    })),
    runningSessionIds: sessions
      .map((s) => s.id)
      .filter((id) => runningSet.has(id)),
  });
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = createSessionSchema.parse(body);
  const db = getDb();

  const doc = db
    .select({ id: schema.documents.id })
    .from(schema.documents)
    .where(eq(schema.documents.id, parsed.documentId))
    .get();
  if (!doc) {
    throw new ApiError(404, "Document not found");
  }

  const now = Date.now();
  const id = createId("chat");

  const session = {
    id,
    documentId: parsed.documentId,
    title: parsed.title,
    mode: parsed.mode,
    customSystemPrompt: parsed.customSystemPrompt ?? "",
    settingsJson: JSON.stringify(parsed.settings ?? {}),
    createdAt: now,
    updatedAt: now,
  };

  db.insert(schema.chatSessions).values(session).run();
  return NextResponse.json(
    {
      session: {
        ...session,
        settings: parsed.settings ?? {},
      },
    },
    { status: 201 }
  );
});

export const PATCH = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = updateSessionSchema.parse(body);
  const db = getDb();

  const existing = db
    .select()
    .from(schema.chatSessions)
    .where(eq(schema.chatSessions.id, parsed.sessionId))
    .get();

  if (!existing) {
    throw new ApiError(404, "Session not found");
  }

  const updateValues: Partial<typeof schema.chatSessions.$inferInsert> = {};
  if (parsed.title !== undefined) updateValues.title = parsed.title;
  if (parsed.mode !== undefined) updateValues.mode = parsed.mode;
  if (parsed.isPinned !== undefined) {
    updateValues.isPinned = parsed.isPinned ? 1 : 0;
  }
  if (parsed.customSystemPrompt !== undefined) {
    updateValues.customSystemPrompt = parsed.customSystemPrompt;
  }
  if (parsed.settings !== undefined) {
    const prevSettings = safeJsonParse<Record<string, unknown>>(
      existing.settingsJson,
      {}
    );
    updateValues.settingsJson = JSON.stringify({
      ...prevSettings,
      ...parsed.settings,
    });
  }

  let updatedSession = existing;
  if (Object.keys(updateValues).length > 0) {
    updateValues.updatedAt = Date.now();
    db.update(schema.chatSessions)
      .set(updateValues)
      .where(eq(schema.chatSessions.id, parsed.sessionId))
      .run();
    updatedSession =
      db
        .select()
        .from(schema.chatSessions)
        .where(eq(schema.chatSessions.id, parsed.sessionId))
        .get() ?? existing;
  }

  if (parsed.activeBranchMessageId) {
    const chain = switchActiveBranch(
      parsed.sessionId,
      parsed.activeBranchMessageId
    );
    return NextResponse.json({
      session: {
        ...updatedSession,
        settings: safeJsonParse(updatedSession.settingsJson, {}),
      },
      messages: chain.map((m) => ({
        ...m,
        citations: safeJsonParse(m.citationsJson, []),
        parts: safeJsonParse(m.partsJson, []),
        meta: safeJsonParse(m.metaJson, {}),
        attachments: safeJsonParse(m.attachmentsJson, []),
      })),
    });
  }

  return NextResponse.json({
    session: {
      ...updatedSession,
      isPinned: Boolean(updatedSession.isPinned),
      settings: safeJsonParse(updatedSession.settingsJson, {}),
    },
  });
});

export const DELETE = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const sessionId = searchParams.get("sessionId");
  if (!sessionId) {
    throw new ApiError(400, "sessionId required");
  }
  const db = getDb();
  const existing = db
    .select({ id: schema.chatSessions.id })
    .from(schema.chatSessions)
    .where(eq(schema.chatSessions.id, sessionId))
    .get();
  if (!existing) {
    throw new ApiError(404, "Session not found");
  }
  stopSessionChatRuns(sessionId);
  cleanupAttachmentsForDeletedSession(sessionId);
  cleanupWorkspaceFilesForDeletedSession(sessionId);
  db.delete(schema.chatSessions)
    .where(eq(schema.chatSessions.id, sessionId))
    .run();
  return NextResponse.json({ ok: true });
});
