import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { createId, getTodayKey } from "@/lib/utils";

const logSchema = z.object({
  documentId: z.string().min(1),
  deltaSeconds: z.number().int().min(1).max(300),
  unitsRead: z.number().int().min(0).max(50).optional().default(0),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = logSchema.parse(body);
    const db = getDb();
    const dateKey = getTodayKey();
    const now = Date.now();

    const existing = db
      .select()
      .from(schema.readingLogs)
      .where(
        and(
          eq(schema.readingLogs.dateKey, dateKey),
          eq(schema.readingLogs.documentId, parsed.documentId)
        )
      )
      .get();

    if (existing) {
      db.update(schema.readingLogs)
        .set({
          durationSeconds: existing.durationSeconds + parsed.deltaSeconds,
          unitsRead: existing.unitsRead + parsed.unitsRead,
          updatedAt: now,
        })
        .where(eq(schema.readingLogs.id, existing.id))
        .run();
    } else {
      db.insert(schema.readingLogs)
        .values({
          id: createId("rlog"),
          dateKey,
          documentId: parsed.documentId,
          durationSeconds: parsed.deltaSeconds,
          unitsRead: parsed.unitsRead,
          updatedAt: now,
        })
        .run();
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to record log";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
