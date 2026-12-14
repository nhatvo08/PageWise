import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  exportFlashcardsToAnkiTsv,
  exportStudyNotesToMarkdown,
} from "@/lib/learning/exporter";
import { serializeNoteRow } from "@/lib/learning/note-templates";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const documentId = searchParams.get("documentId");
  const format = searchParams.get("format") || "markdown";
  const db = getDb();

  if (format === "anki") {
    const doc = documentId
      ? db
          .select()
          .from(schema.documents)
          .where(eq(schema.documents.id, documentId))
          .get()
      : null;

    const cards = documentId
      ? db
          .select()
          .from(schema.flashcards)
          .where(eq(schema.flashcards.documentId, documentId))
          .all()
      : db.select().from(schema.flashcards).all();

    const tsv = exportFlashcardsToAnkiTsv({
      deckTag: doc?.title || "all_books",
      flashcards: cards,
    });
    const safeFile = (doc?.title || "pagewise_flashcards")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .slice(0, 50);

    return new NextResponse(tsv, {
      status: 200,
      headers: {
        "Content-Type": "text/tab-separated-values; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeFile}_anki.tsv"`,
      },
    });
  }

  if (!documentId) {
    return NextResponse.json(
      { error: "documentId is required for Markdown export" },
      { status: 400 }
    );
  }

  const doc = db
    .select()
    .from(schema.documents)
    .where(eq(schema.documents.id, documentId))
    .get();
  if (!doc) {
    return NextResponse.json({ error: "Document not found" }, { status: 404 });
  }

  const includeParam = searchParams.get("include") || "all";
  const include =
    includeParam === "notes" || includeParam === "highlights"
      ? includeParam
      : "all";
  const includeFrontmatter = searchParams.get("frontmatter") !== "0";
  const noteId = searchParams.get("noteId");

  if (noteId) {
    const singleRow = db
      .select()
      .from(schema.notes)
      .where(
        and(
          eq(schema.notes.id, noteId),
          eq(schema.notes.documentId, documentId)
        )
      )
      .get();

    if (!singleRow) {
      return NextResponse.json({ error: "Note not found" }, { status: 404 });
    }

    const serialized = serializeNoteRow(singleRow);
    const md = exportStudyNotesToMarkdown({
      title: serialized.title || doc.title,
      author: doc.author,
      sourceUrl: doc.sourceUrl,
      notes: [serialized],
      highlights: [],
      include: "notes",
      includeFrontmatter,
    });

    const safeFile = (serialized.title || doc.title)
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .slice(0, 50);

    return new NextResponse(md, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeFile}_note.md"`,
      },
    });
  }

  const hls =
    include === "notes"
      ? []
      : db
          .select()
          .from(schema.highlights)
          .where(eq(schema.highlights.documentId, documentId))
          .all();

  const noteRows =
    include === "highlights"
      ? []
      : db
          .select()
          .from(schema.notes)
          .where(eq(schema.notes.documentId, documentId))
          .all();

  const md = exportStudyNotesToMarkdown({
    title: doc.title,
    author: doc.author,
    sourceUrl: doc.sourceUrl,
    notes: noteRows.map((r) => serializeNoteRow(r)),
    highlights: hls,
    include,
    includeFrontmatter,
  });

  const safeFile = doc.title.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 50);
  return new NextResponse(md, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${safeFile}_notes.md"`,
    },
  });
}
