import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, getNoteAssetsDir, schema } from "@/db";
import { exportFlashcardsToAnkiApkg } from "@/lib/learning/anki-apkg";
import {
  exportFlashcardsToAnkiTsv,
  exportStudyNotesToMarkdown,
} from "@/lib/learning/exporter";
import { serializeNoteRow } from "@/lib/learning/note-templates";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import { buildAttachmentContentDisposition } from "@/lib/content-disposition";

function makeSafeDownloadName(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 50);
  return cleaned || fallback;
}

export const GET = withApiHandler(async (req: Request) => {
  const { searchParams } = new URL(req.url);
  const documentId = searchParams.get("documentId");
  const format = searchParams.get("format") || "markdown";
  const db = getDb();

  if (format === "apkg") {
    const doc = documentId
      ? db
          .select()
          .from(schema.documents)
          .where(eq(schema.documents.id, documentId))
          .get()
      : null;
    if (documentId && !doc) {
      throw new ApiError(404, "Document not found");
    }

    const cards = documentId
      ? db
          .select()
          .from(schema.flashcards)
          .where(eq(schema.flashcards.documentId, documentId))
          .all()
      : db.select().from(schema.flashcards).all();

    const deckName = doc?.title || "PageWise Flashcards";
    const apkgBuffer = await exportFlashcardsToAnkiApkg({
      deckName,
      flashcards: cards,
      assetsDir: getNoteAssetsDir(),
    });
    const safeFile = makeSafeDownloadName(
      doc?.title || "pagewise_flashcards",
      "pagewise_flashcards"
    );

    return new NextResponse(new Uint8Array(apkgBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/apkg",
        "Content-Disposition": buildAttachmentContentDisposition(
          `${safeFile}_anki.apkg`,
          "pagewise_flashcards_anki.apkg"
        ),
      },
    });
  }

  if (format === "anki") {
    const doc = documentId
      ? db
          .select()
          .from(schema.documents)
          .where(eq(schema.documents.id, documentId))
          .get()
      : null;
    if (documentId && !doc) {
      throw new ApiError(404, "Document not found");
    }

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
    const safeFile = makeSafeDownloadName(
      doc?.title || "pagewise_flashcards",
      "pagewise_flashcards"
    );

    return new NextResponse(tsv, {
      status: 200,
      headers: {
        "Content-Type": "text/tab-separated-values; charset=utf-8",
        "Content-Disposition": buildAttachmentContentDisposition(
          `${safeFile}_anki.tsv`,
          "pagewise_flashcards_anki.tsv"
        ),
      },
    });
  }

  const includeParam = searchParams.get("include") || "all";
  const include =
    includeParam === "notes" || includeParam === "highlights"
      ? includeParam
      : "all";
  const includeFrontmatter = searchParams.get("frontmatter") !== "0";
  const noteId = searchParams.get("noteId");

  // Single-note export works for BOTH standalone Vault notes and document-linked notes
  if (noteId) {
    const singleRow = db
      .select()
      .from(schema.notes)
      .where(eq(schema.notes.id, noteId))
      .get();

    if (!singleRow || (documentId && singleRow.documentId !== documentId)) {
      throw new ApiError(404, "Note not found");
    }

    const linkedDoc = singleRow.documentId
      ? db
          .select()
          .from(schema.documents)
          .where(eq(schema.documents.id, singleRow.documentId))
          .get() ?? null
      : null;

    const serialized = serializeNoteRow(singleRow, linkedDoc?.title || "");
    const title = serialized.title || linkedDoc?.title || "PageWise Note";
    const md = exportStudyNotesToMarkdown({
      title,
      author: linkedDoc?.author,
      sourceUrl: linkedDoc?.sourceUrl,
      notes: [serialized],
      highlights: [],
      include: "notes",
      includeFrontmatter,
    });

    const safeFile = makeSafeDownloadName(title, "pagewise_note");
    return new NextResponse(md, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": buildAttachmentContentDisposition(
          `${safeFile}_note.md`,
          "pagewise_note.md"
        ),
      },
    });
  }

  if (!documentId) {
    throw new ApiError(400, "documentId or noteId is required for Markdown export");
  }

  const doc = db
    .select()
    .from(schema.documents)
    .where(eq(schema.documents.id, documentId))
    .get();
  if (!doc) {
    throw new ApiError(404, "Document not found");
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

  const safeFile = makeSafeDownloadName(doc.title, "pagewise_notes");
  return new NextResponse(md, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": buildAttachmentContentDisposition(
        `${safeFile}_notes.md`,
        "pagewise_notes.md"
      ),
    },
  });
});
