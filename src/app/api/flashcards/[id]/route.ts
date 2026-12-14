import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  scheduleFlashcardReview,
  previewNextIntervals,
} from "@/lib/learning/fsrs";

const patchCardSchema = z.object({
  front: z.string().min(1).max(2000).optional(),
  back: z.string().min(1).max(4000).optional(),
  rating: z.enum(["again", "hard", "good", "easy"]).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchCardSchema.parse(body);
    const db = getDb();

    const existing = db
      .select()
      .from(schema.flashcards)
      .where(eq(schema.flashcards.id, id))
      .get();
    if (!existing) {
      return NextResponse.json({ error: "Flashcard not found" }, { status: 404 });
    }

    const updates: Partial<typeof schema.flashcards.$inferInsert> = {};
    if (parsed.front !== undefined) updates.front = parsed.front.trim();
    if (parsed.back !== undefined) updates.back = parsed.back.trim();

    if (parsed.rating) {
      const nextFsrs = scheduleFlashcardReview(existing, parsed.rating);
      Object.assign(updates, nextFsrs);
    }

    db.update(schema.flashcards)
      .set(updates)
      .where(eq(schema.flashcards.id, id))
      .run();

    const updated = db
      .select()
      .from(schema.flashcards)
      .where(eq(schema.flashcards.id, id))
      .get();

    return NextResponse.json({
      flashcard: updated
        ? { ...updated, nextIntervals: previewNextIntervals(updated) }
        : null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Update failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  db.delete(schema.flashcards).where(eq(schema.flashcards.id, id)).run();
  return NextResponse.json({ ok: true });
}
