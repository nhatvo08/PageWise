import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";

const createHighlightSchema = z.object({
  documentId: z.string().min(1),
  color: z
    .enum(["yellow", "green", "blue", "pink", "purple"])
    .optional()
    .default("yellow"),
  selectedText: z.string().min(1).max(5000),
  note: z.string().max(10000).optional().default(""),
  unitIndex: z.number().int().min(1).optional().default(1),
  unitLabel: z.string().max(100).optional().default(""),
  locatorJson: z.string().optional().default("{}"),
});

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const documentId = searchParams.get("documentId");
  if (!documentId) {
    return NextResponse.json(
      { error: "documentId is required" },
      { status: 400 }
    );
  }

  const db = getDb();
  const rows = db
    .select()
    .from(schema.highlights)
    .where(eq(schema.highlights.documentId, documentId))
    .orderBy(desc(schema.highlights.createdAt))
    .all();

  return NextResponse.json({ highlights: rows });
});

import { ApiError, withApiHandler } from "@/shared/api/route-handler";

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = createHighlightSchema.parse(body);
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
  const id = createId("hl");

  const record = {
    id,
    documentId: parsed.documentId,
    color: parsed.color,
    selectedText: parsed.selectedText.trim(),
    note: parsed.note,
    unitIndex: parsed.unitIndex,
    unitLabel: parsed.unitLabel || `Mục ${parsed.unitIndex}`,
    locatorJson: parsed.locatorJson,
    createdAt: now,
    updatedAt: now,
  };

  db.insert(schema.highlights).values(record).run();
  return NextResponse.json({ highlight: record }, { status: 201 });
});
