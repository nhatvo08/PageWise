import { and, asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import { createId } from "@/lib/utils";
import type { BookmarkItem } from "@/contracts";
import type { CreateBookmarkInput, UpdateBookmarkInput } from "./schemas";

export function listBookmarksByDocument(documentId: string): BookmarkItem[] {
  const db = getDb();
  return db
    .select()
    .from(schema.bookmarks)
    .where(eq(schema.bookmarks.documentId, documentId))
    .orderBy(asc(schema.bookmarks.unitIndex), desc(schema.bookmarks.createdAt))
    .all();
}

export function createBookmark(input: CreateBookmarkInput): BookmarkItem {
  const db = getDb();
  const doc = db
    .select({ id: schema.documents.id })
    .from(schema.documents)
    .where(eq(schema.documents.id, input.documentId))
    .get();

  if (!doc) {
    throw new ApiError(404, "Document not found");
  }

  // Keep one bookmark per (documentId, unitIndex): return updated existing if present
  const existing = db
    .select()
    .from(schema.bookmarks)
    .where(
      and(
        eq(schema.bookmarks.documentId, input.documentId),
        eq(schema.bookmarks.unitIndex, input.unitIndex)
      )
    )
    .get();

  const now = Date.now();
  const cleanTitle = input.title.trim();
  const cleanNote = input.note.trim();
  const cleanLabel = input.unitLabel.trim() || `Mục ${input.unitIndex}`;

  if (existing) {
    const nextTitle = cleanTitle || existing.title || cleanLabel;
    const nextNote = input.note !== "" ? cleanNote : existing.note;
    db.update(schema.bookmarks)
      .set({
        unitLabel: cleanLabel,
        title: nextTitle,
        note: nextNote,
        updatedAt: now,
      })
      .where(eq(schema.bookmarks.id, existing.id))
      .run();

    return {
      ...existing,
      unitLabel: cleanLabel,
      title: nextTitle,
      note: nextNote,
      updatedAt: now,
    };
  }

  const record: BookmarkItem = {
    id: createId("bm"),
    documentId: input.documentId,
    unitIndex: input.unitIndex,
    unitLabel: cleanLabel,
    title: cleanTitle || cleanLabel,
    note: cleanNote,
    createdAt: now,
    updatedAt: now,
  };

  db.insert(schema.bookmarks).values(record).run();
  return record;
}

export function updateBookmark(
  id: string,
  input: UpdateBookmarkInput
): BookmarkItem {
  const db = getDb();
  const existing = db
    .select()
    .from(schema.bookmarks)
    .where(eq(schema.bookmarks.id, id))
    .get();

  if (!existing) {
    throw new ApiError(404, "Bookmark not found");
  }

  const now = Date.now();
  const nextTitle =
    input.title !== undefined
      ? input.title.trim() || existing.unitLabel
      : existing.title;
  const nextNote = input.note !== undefined ? input.note.trim() : existing.note;

  db.update(schema.bookmarks)
    .set({
      title: nextTitle,
      note: nextNote,
      updatedAt: now,
    })
    .where(eq(schema.bookmarks.id, id))
    .run();

  return {
    ...existing,
    title: nextTitle,
    note: nextNote,
    updatedAt: now,
  };
}

export function deleteBookmark(id: string): boolean {
  const db = getDb();
  const res = db
    .delete(schema.bookmarks)
    .where(eq(schema.bookmarks.id, id))
    .run();
  return res.changes > 0;
}
