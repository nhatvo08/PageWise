import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import fs from "fs";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";
import type { RenderedSection, TocItem } from "@/lib/adapters/types";

const patchDocSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  author: z.string().max(200).optional(),
  currentUnit: z.number().int().min(1).optional(),
  readingProgress: z.number().min(0).max(100).optional(),
  folder: z.string().max(100).optional(),
  tags: z.array(z.string()).optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const db = getDb();
  const doc = db
    .select()
    .from(schema.documents)
    .where(eq(schema.documents.id, id))
    .get();

  if (!doc) {
    return NextResponse.json({ error: "Document not found" }, { status: 404 });
  }

  db.update(schema.documents)
    .set({ lastOpenedAt: Date.now() })
    .where(eq(schema.documents.id, id))
    .run();

  const rawSections = safeJsonParse<RenderedSection[]>(doc.renderedJson, []);
  // Strip plainText (already indexed in document_chunks) to cut JSON payload size in half
  const slimSections = rawSections.map((s) => ({
    unitIndex: s.unitIndex,
    unitLabel: s.unitLabel,
    heading: s.heading,
    content: s.content,
    notes: s.notes,
    plainText: "",
  }));

  return NextResponse.json({
    document: {
      id: doc.id,
      title: doc.title,
      author: doc.author,
      fileType: doc.fileType,
      fileName: doc.fileName,
      fileSize: doc.fileSize,
      sourceUrl: doc.sourceUrl,
      totalUnits: doc.totalUnits,
      currentUnit: doc.currentUnit,
      readingProgress: doc.readingProgress,
      toc: safeJsonParse<TocItem[]>(doc.tocJson, []),
      sections: slimSections,
      tags: safeJsonParse<string[]>(doc.tagsJson, []),
      folder: doc.folder,
      createdAt: doc.createdAt,
      lastOpenedAt: doc.lastOpenedAt,
    },
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchDocSchema.parse(body);
    const db = getDb();

    const doc = db
      .select()
      .from(schema.documents)
      .where(eq(schema.documents.id, id))
      .get();
    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    const updateValues: Partial<typeof schema.documents.$inferInsert> = {
      lastOpenedAt: Date.now(),
    };
    if (parsed.title !== undefined) updateValues.title = parsed.title.trim();
    if (parsed.author !== undefined) updateValues.author = parsed.author.trim();
    if (parsed.currentUnit !== undefined) {
      updateValues.currentUnit = Math.min(
        Math.max(1, parsed.currentUnit),
        Math.max(1, doc.totalUnits)
      );
      if (parsed.readingProgress === undefined) {
        updateValues.readingProgress = Math.round(
          (updateValues.currentUnit / Math.max(1, doc.totalUnits)) * 100
        );
      }
    }
    if (parsed.readingProgress !== undefined) {
      updateValues.readingProgress = parsed.readingProgress;
    }
    if (parsed.folder !== undefined) updateValues.folder = parsed.folder.trim();
    if (parsed.tags !== undefined) {
      updateValues.tagsJson = JSON.stringify(parsed.tags);
    }

    db.update(schema.documents)
      .set(updateValues)
      .where(eq(schema.documents.id, id))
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
  const doc = db
    .select()
    .from(schema.documents)
    .where(eq(schema.documents.id, id))
    .get();

  if (!doc) {
    return NextResponse.json({ error: "Document not found" }, { status: 404 });
  }

  db.delete(schema.documents).where(eq(schema.documents.id, id)).run();

  if (doc.filePath && fs.existsSync(doc.filePath)) {
    try {
      fs.unlinkSync(doc.filePath);
    } catch {
      // ignore fs cleanup error
    }
  }

  return NextResponse.json({ ok: true });
}
