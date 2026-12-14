import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";

const patchSchema = z.object({
  color: z.enum(["yellow", "green", "blue", "pink", "purple"]).optional(),
  note: z.string().max(10000).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchSchema.parse(body);
    const db = getDb();

    const updateValues: Partial<typeof schema.highlights.$inferInsert> = {
      updatedAt: Date.now(),
    };
    if (parsed.color !== undefined) updateValues.color = parsed.color;
    if (parsed.note !== undefined) updateValues.note = parsed.note;

    db.update(schema.highlights)
      .set(updateValues)
      .where(eq(schema.highlights.id, id))
      .run();

    return NextResponse.json({ ok: true });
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
  db.delete(schema.highlights).where(eq(schema.highlights.id, id)).run();
  return NextResponse.json({ ok: true });
}
