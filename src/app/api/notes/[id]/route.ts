import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { serializeNoteRow } from "@/lib/learning/note-templates";

const updateNoteSchema = z.object({
  title: z.string().max(300).optional(),
  content: z.string().max(100000).optional(),
  category: z.enum(["general", "key_idea", "question", "review"]).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  unitIndex: z.number().int().min(1).nullable().optional(),
  unitLabel: z.string().max(120).optional(),
  isPinned: z.boolean().optional(),
});

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const db = getDb();
  const row = db.select().from(schema.notes).where(eq(schema.notes.id, id)).get();
  if (!row) {
    return NextResponse.json({ error: "Note not found" }, { status: 404 });
  }
  return NextResponse.json({ note: serializeNoteRow(row) });
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();
    const parsed = updateNoteSchema.parse(body);

    const db = getDb();
    const existing = db
      .select()
      .from(schema.notes)
      .where(eq(schema.notes.id, id))
      .get();

    if (!existing) {
      return NextResponse.json({ error: "Note not found" }, { status: 404 });
    }

    const updates: Partial<typeof schema.notes.$inferInsert> = {
      updatedAt: Date.now(),
    };

    if (parsed.title !== undefined) updates.title = parsed.title.trim();
    if (parsed.content !== undefined) updates.content = parsed.content;
    if (parsed.category !== undefined) updates.category = parsed.category;
    if (parsed.tags !== undefined) {
      const uniqueTags = Array.from(
        new Set(parsed.tags.map((t) => t.trim()).filter(Boolean))
      );
      updates.tagsJson = JSON.stringify(uniqueTags);
    }
    if (parsed.unitIndex !== undefined) {
      updates.unitIndex = parsed.unitIndex;
      if (parsed.unitIndex === null) {
        updates.unitLabel = "";
      } else if (parsed.unitLabel !== undefined) {
        updates.unitLabel = parsed.unitLabel || `Mục ${parsed.unitIndex}`;
      } else if (!existing.unitLabel) {
        updates.unitLabel = `Mục ${parsed.unitIndex}`;
      }
    } else if (parsed.unitLabel !== undefined) {
      updates.unitLabel = parsed.unitLabel;
    }
    if (parsed.isPinned !== undefined) {
      updates.isPinned = parsed.isPinned ? 1 : 0;
    }

    db.update(schema.notes)
      .set(updates)
      .where(eq(schema.notes.id, id))
      .run();

    const updated = db
      .select()
      .from(schema.notes)
      .where(eq(schema.notes.id, id))
      .get();

    return NextResponse.json({
      note: updated ? serializeNoteRow(updated) : null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update note";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const db = getDb();
  db.delete(schema.notes).where(eq(schema.notes.id, id)).run();
  return NextResponse.json({ ok: true });
}
