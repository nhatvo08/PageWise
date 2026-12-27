import { eq } from "drizzle-orm";
import { getDb, getNoteAssetsDir, schema } from "@/db";
import { buildAttachmentContentDisposition } from "@/lib/content-disposition";
import { exportFlashcardsToAnkiApkg } from "@/lib/learning/anki-apkg";
import {
  exportFlashcardsToAnkiTsv,
  exportStudyNotesToMarkdown,
} from "@/lib/learning/exporter";
import { serializeNoteRow } from "@/lib/learning/note-templates";
import { ApiError } from "@/shared/api/route-handler";

function makeSafeDownloadName(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 50);
  return cleaned || fallback;
}

export interface ExportDownloadPayload {
  body: BodyInit;
  contentType: string;
  contentDisposition: string;
}

function loadDocumentAndCards(documentId: string | null) {
  const db = getDb();
  const doc = documentId
    ? db.select().from(schema.documents).where(eq(schema.documents.id, documentId)).get()
    : null;
  if (documentId && !doc) throw new ApiError(404, "Document not found");

  const cards = documentId
    ? db.select().from(schema.flashcards).where(eq(schema.flashcards.documentId, documentId)).all()
    : db.select().from(schema.flashcards).all();
  return { doc, cards };
}

async function exportFlashcardsPayload(
  format: "apkg" | "anki",
  documentId: string | null
): Promise<ExportDownloadPayload> {
  const { doc, cards } = loadDocumentAndCards(documentId);
  const safeFile = makeSafeDownloadName(
    doc?.title || "pagewise_flashcards",
    "pagewise_flashcards"
  );

  if (format === "apkg") {
    const apkgBuffer = await exportFlashcardsToAnkiApkg({
      deckName: doc?.title || "PageWise Flashcards",
      flashcards: cards,
      assetsDir: getNoteAssetsDir(),
    });
    return {
      body: new Uint8Array(apkgBuffer),
      contentType: "application/apkg",
      contentDisposition: buildAttachmentContentDisposition(
        `${safeFile}_anki.apkg`,
        "pagewise_flashcards_anki.apkg"
      ),
    };
  }

  const tsv = exportFlashcardsToAnkiTsv({
    deckTag: doc?.title || "all_books",
    flashcards: cards,
  });
  return {
    body: tsv,
    contentType: "text/tab-separated-values; charset=utf-8",
    contentDisposition: buildAttachmentContentDisposition(
      `${safeFile}_anki.tsv`,
      "pagewise_flashcards_anki.tsv"
    ),
  };
}

function exportSingleNotePayload(
  noteId: string,
  documentId: string | null,
  includeFrontmatter: boolean
): ExportDownloadPayload {
  const db = getDb();
  const singleRow = db.select().from(schema.notes).where(eq(schema.notes.id, noteId)).get();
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
  return {
    body: md,
    contentType: "text/markdown; charset=utf-8",
    contentDisposition: buildAttachmentContentDisposition(
      `${safeFile}_note.md`,
      "pagewise_note.md"
    ),
  };
}

export async function buildExportDownload(
  searchParams: URLSearchParams
): Promise<ExportDownloadPayload> {
  const documentId = searchParams.get("documentId");
  const format = searchParams.get("format") || "markdown";

  if (format === "apkg" || format === "anki") {
    return exportFlashcardsPayload(format, documentId);
  }

  const includeParam = searchParams.get("include") || "all";
  const include =
    includeParam === "notes" || includeParam === "highlights" ? includeParam : "all";
  const includeFrontmatter = searchParams.get("frontmatter") !== "0";
  const noteId = searchParams.get("noteId");

  if (noteId) return exportSingleNotePayload(noteId, documentId, includeFrontmatter);
  if (!documentId) {
    throw new ApiError(400, "documentId or noteId is required for Markdown export");
  }

  const db = getDb();
  const doc = db.select().from(schema.documents).where(eq(schema.documents.id, documentId)).get();
  if (!doc) throw new ApiError(404, "Document not found");

  const hls =
    include === "notes"
      ? []
      : db.select().from(schema.highlights).where(eq(schema.highlights.documentId, documentId)).all();
  const noteRows =
    include === "highlights"
      ? []
      : db.select().from(schema.notes).where(eq(schema.notes.documentId, documentId)).all();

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
  return {
    body: md,
    contentType: "text/markdown; charset=utf-8",
    contentDisposition: buildAttachmentContentDisposition(
      `${safeFile}_notes.md`,
      "pagewise_notes.md"
    ),
  };
}
