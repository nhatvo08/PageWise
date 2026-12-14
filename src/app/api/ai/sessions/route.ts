import { NextResponse } from "next/server";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";

const createSessionSchema = z.object({
  documentId: z.string().min(1),
  title: z.string().trim().min(1).max(200).optional().default("Cuộc trò chuyện mới"),
  mode: z
    .enum(["standard", "socratic", "intuitive", "exam"])
    .optional()
    .default("standard"),
});

const updateSessionSchema = z.object({
  sessionId: z.string().min(1),
  title: z.string().trim().min(1).max(200),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const documentId = searchParams.get("documentId");
  const sessionId = searchParams.get("sessionId");
  const db = getDb();

  if (sessionId) {
    const msgs = db
      .select()
      .from(schema.chatMessages)
      .where(eq(schema.chatMessages.sessionId, sessionId))
      .orderBy(asc(schema.chatMessages.createdAt))
      .all();

    return NextResponse.json({
      messages: msgs.map((m) => ({
        ...m,
        citations: safeJsonParse<
          Array<{ unitIndex: number; unitLabel: string; snippet: string }>
        >(m.citationsJson, []),
      })),
    });
  }

  if (!documentId) {
    return NextResponse.json(
      { error: "documentId or sessionId required" },
      { status: 400 }
    );
  }

  const sessions = db
    .select()
    .from(schema.chatSessions)
    .where(eq(schema.chatSessions.documentId, documentId))
    .orderBy(desc(schema.chatSessions.updatedAt))
    .all();

  return NextResponse.json({ sessions });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = createSessionSchema.parse(body);
    const db = getDb();
    const now = Date.now();
    const id = createId("chat");

    const session = {
      id,
      documentId: parsed.documentId,
      title: parsed.title,
      mode: parsed.mode,
      createdAt: now,
      updatedAt: now,
    };

    db.insert(schema.chatSessions).values(session).run();
    return NextResponse.json({ session }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid payload";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const parsed = updateSessionSchema.parse(body);
    const db = getDb();

    const existing = db
      .select()
      .from(schema.chatSessions)
      .where(eq(schema.chatSessions.id, parsed.sessionId))
      .get();

    if (!existing) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    const now = Date.now();
    db.update(schema.chatSessions)
      .set({
        title: parsed.title,
        updatedAt: now,
      })
      .where(eq(schema.chatSessions.id, parsed.sessionId))
      .run();

    const updated = db
      .select()
      .from(schema.chatSessions)
      .where(eq(schema.chatSessions.id, parsed.sessionId))
      .get();

    return NextResponse.json({ session: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid payload";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const sessionId = searchParams.get("sessionId");
  if (!sessionId) {
    return NextResponse.json({ error: "sessionId required" }, { status: 400 });
  }
  const db = getDb();
  db.delete(schema.chatSessions)
    .where(eq(schema.chatSessions.id, sessionId))
    .run();
  return NextResponse.json({ ok: true });
}
