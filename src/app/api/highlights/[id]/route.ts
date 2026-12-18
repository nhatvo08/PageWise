import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";

const patchSchema = z.object({
  color: z.enum(["yellow", "green", "blue", "pink", "purple"]).optional(),
  note: z.string().max(10000).optional(),
});

export const PATCH = withApiHandler(
  async (req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchSchema.parse(body);
    const db = getDb();

    const existing = db
      .select({ id: schema.highlights.id })
      .from(schema.highlights)
      .where(eq(schema.highlights.id, id))
      .get();
    if (!existing) {
      throw new ApiError(404, "Highlight not found");
    }

    const updateValues: Partial<typeof schema.highlights.$inferInsert> = {
      updatedAt: Date.now(),
    };
    if (parsed.color !== undefined) updateValues.color = parsed.color;
    if (parsed.note !== undefined) updateValues.note = parsed.note;

    db.update(schema.highlights)
      .set(updateValues)
      .where(eq(schema.highlights.id, id))
      .run();

    const updated = db
      .select()
      .from(schema.highlights)
      .where(eq(schema.highlights.id, id))
      .get();

    return NextResponse.json({ ok: true, highlight: updated ?? null });
  }
);

export const DELETE = withApiHandler(
  async (_req: Request, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    const db = getDb();
    db.delete(schema.highlights).where(eq(schema.highlights.id, id)).run();
    return NextResponse.json({ ok: true });
  }
);
