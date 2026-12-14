import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import { serializeNoteRow } from "@/lib/learning/note-templates";
import type { HighlightColor } from "@/components/viewer/types";

const createNoteSchema = z.object({
  documentId: z.string().min(1),
  title: z.string().max(300).optional().default(""),
  content: z.string().max(100000).optional().default(""),
  category: z
    .enum(["general", "key_idea", "question", "review"])
    .optional()
    .default("general"),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional().default([]),
  unitIndex: z.number().int().min(1).nullable().optional().default(null),
  unitLabel: z.string().max(120).optional().default(""),
  isPinned: z.boolean().optional().default(false),
  sourceType: z
    .enum(["manual", "ai_chat", "summary", "merged_highlights"])
    .optional()
    .default("manual"),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const documentId = searchParams.get("documentId");
  const q = (searchParams.get("q") || "").trim().toLowerCase();
  const category = searchParams.get("category") || "all";
  const tag = (searchParams.get("tag") || "").trim().toLowerCase();
  const pinnedOnly = searchParams.get("pinnedOnly") === "true";
  const includeHighlights = searchParams.get("includeHighlights") === "true";

  const db = getDb();
  const docs = db
    .select({ id: schema.documents.id, title: schema.documents.title })
    .from(schema.documents)
    .all();
  const docTitleMap = new Map(docs.map((d) => [d.id, d.title]));

  const rawNotes = documentId
    ? db
        .select()
        .from(schema.notes)
        .where(eq(schema.notes.documentId, documentId))
        .orderBy(desc(schema.notes.isPinned), desc(schema.notes.updatedAt))
        .all()
    : db
        .select()
        .from(schema.notes)
        .orderBy(desc(schema.notes.isPinned), desc(schema.notes.updatedAt))
        .all();

  let notes = rawNotes.map((r) =>
    serializeNoteRow(r, docTitleMap.get(r.documentId) || "")
  );

  if (category && category !== "all") {
    notes = notes.filter((n) => n.category === category);
  }
  if (tag) {
    notes = notes.filter((n) => n.tags.some((t) => t.toLowerCase() === tag));
  }
  if (pinnedOnly) {
    notes = notes.filter((n) => n.isPinned);
  }
  if (q) {
    notes = notes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q)) ||
        (n.documentTitle || "").toLowerCase().includes(q)
    );
  }

  if (!includeHighlights) {
    return NextResponse.json({ notes });
  }

  const rawHighlights = documentId
    ? db
        .select()
        .from(schema.highlights)
        .where(eq(schema.highlights.documentId, documentId))
        .orderBy(desc(schema.highlights.createdAt))
        .all()
    : db
        .select()
        .from(schema.highlights)
        .orderBy(desc(schema.highlights.createdAt))
        .all();

  let highlights = rawHighlights.map((h) => ({
    ...h,
    color: h.color as HighlightColor,
    documentTitle: docTitleMap.get(h.documentId) || "",
  }));

  if (q) {
    highlights = highlights.filter(
      (h) =>
        h.selectedText.toLowerCase().includes(q) ||
        h.note.toLowerCase().includes(q) ||
        h.documentTitle.toLowerCase().includes(q)
    );
  }

  return NextResponse.json({
    notes,
    highlights,
    documents: docs,
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = createNoteSchema.parse(body);

    const db = getDb();
    const doc = db
      .select({ id: schema.documents.id, title: schema.documents.title })
      .from(schema.documents)
      .where(eq(schema.documents.id, parsed.documentId))
      .get();

    if (!doc) {
      return NextResponse.json(
        { error: "Document not found" },
        { status: 404 }
      );
    }

    const now = Date.now();
    const id = createId("note");
    const uniqueTags = Array.from(
      new Set(parsed.tags.map((t) => t.trim()).filter(Boolean))
    );

    const record = {
      id,
      documentId: parsed.documentId,
      title: parsed.title.trim(),
      content: parsed.content,
      category: parsed.category,
      tagsJson: JSON.stringify(uniqueTags),
      unitIndex: parsed.unitIndex,
      unitLabel:
        parsed.unitIndex !== null
          ? parsed.unitLabel || `Mục ${parsed.unitIndex}`
          : "",
      isPinned: parsed.isPinned ? 1 : 0,
      sourceType: parsed.sourceType,
      createdAt: now,
      updatedAt: now,
    };

    db.insert(schema.notes).values(record).run();

    return NextResponse.json(
      { note: serializeNoteRow(record, doc.title) },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid note payload";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
