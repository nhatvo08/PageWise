import crypto from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import type { NoteRevisionItem } from "./schemas";

const MAX_REVISIONS_PER_NOTE = 80;
const AUTO_SNAPSHOT_COOLDOWN_MS = 10_000;

function hashNoteSnapshot(title: string, content: string): string {
  return crypto
    .createHash("sha256")
    .update(`${title}\n---\n${content}`, "utf8")
    .digest("hex");
}

function summarizeLineDelta(prevContent: string, nextContent: string): string {
  const prevLines = prevContent ? prevContent.split(/\r?\n/) : [];
  const nextLines = nextContent ? nextContent.split(/\r?\n/) : [];
  const prevSet = new Set(prevLines);
  const nextSet = new Set(nextLines);
  let added = 0;
  let removed = 0;
  for (const line of nextLines) {
    if (!prevSet.has(line)) added += 1;
  }
  for (const line of prevLines) {
    if (!nextSet.has(line)) removed += 1;
  }
  return `+${added} / -${removed} lines`;
}

/**
 * Captures a version snapshot of a note's prior state before it is overwritten.
 * Deduplicates identical hashes and applies a short cooldown on automatic edits
 * so rapid typing does not flood SQLite while manual/AI snapshots are always kept.
 */
export function captureNoteRevisionIfChanged(opts: {
  noteId: string;
  previousTitle: string;
  previousContent: string;
  nextTitle?: string;
  nextContent?: string;
  triggerType: "manual_edit" | "before_ai_edit" | "manual_snapshot" | "restore";
  changeSummary?: string;
  now?: number;
}): NoteRevisionItem | null {
  const db = getDb();
  const now = opts.now ?? Date.now();

  if (
    opts.triggerType === "manual_edit" &&
    opts.previousTitle === (opts.nextTitle ?? opts.previousTitle) &&
    opts.previousContent === (opts.nextContent ?? opts.previousContent)
  ) {
    return null;
  }

  const contentHash = hashNoteSnapshot(opts.previousTitle, opts.previousContent);
  const latest = db
    .select()
    .from(schema.noteRevisions)
    .where(eq(schema.noteRevisions.noteId, opts.noteId))
    .orderBy(desc(schema.noteRevisions.createdAt))
    .limit(1)
    .get();

  if (latest) {
    if (
      latest.contentHash === contentHash &&
      opts.triggerType !== "manual_snapshot" &&
      opts.triggerType !== "restore"
    ) {
      return null;
    }
    if (
      opts.triggerType === "manual_edit" &&
      now - latest.createdAt < AUTO_SNAPSHOT_COOLDOWN_MS
    ) {
      return null;
    }
  }

  const summary =
    opts.changeSummary?.trim() ||
    (opts.nextContent !== undefined
      ? summarizeLineDelta(opts.previousContent, opts.nextContent)
      : opts.triggerType);

  const id = createId("nrev");
  const record: NoteRevisionItem = {
    id,
    noteId: opts.noteId,
    title: opts.previousTitle,
    content: opts.previousContent,
    contentHash,
    triggerType: opts.triggerType,
    changeSummary: summary,
    createdAt: now,
  };
  db.insert(schema.noteRevisions).values(record).run();

  // Prune oldest automatic revisions beyond cap
  const all = db
    .select({ id: schema.noteRevisions.id })
    .from(schema.noteRevisions)
    .where(eq(schema.noteRevisions.noteId, opts.noteId))
    .orderBy(desc(schema.noteRevisions.createdAt))
    .all();
  if (all.length > MAX_REVISIONS_PER_NOTE) {
    for (const stale of all.slice(MAX_REVISIONS_PER_NOTE)) {
      db.delete(schema.noteRevisions)
        .where(eq(schema.noteRevisions.id, stale.id))
        .run();
    }
  }

  return record;
}

export function createManualNoteSnapshot(
  noteId: string,
  changeSummary = ""
): NoteRevisionItem {
  const db = getDb();
  const note = db
    .select()
    .from(schema.notes)
    .where(eq(schema.notes.id, noteId))
    .get();
  if (!note) throw new ApiError(404, "Note not found");

  const snap = captureNoteRevisionIfChanged({
    noteId,
    previousTitle: note.title,
    previousContent: note.content,
    triggerType: "manual_snapshot",
    changeSummary: changeSummary || "Manual checkpoint",
  });
  if (!snap) throw new ApiError(500, "Could not create note snapshot");
  return snap;
}

export function listNoteRevisions(noteId: string, limit = 30): NoteRevisionItem[] {
  const db = getDb();
  return db
    .select()
    .from(schema.noteRevisions)
    .where(eq(schema.noteRevisions.noteId, noteId))
    .orderBy(desc(schema.noteRevisions.createdAt))
    .limit(limit)
    .all();
}

/**
 * Restores a note to a prior revision after safely snapshotting the current
 * content first so no work is ever irreversibly lost.
 */
export function restoreNoteRevision(
  noteId: string,
  revisionId: string
): { noteId: string; title: string; content: string; restoredFromId: string } {
  const db = getDb();
  const note = db
    .select()
    .from(schema.notes)
    .where(eq(schema.notes.id, noteId))
    .get();
  if (!note) throw new ApiError(404, "Note not found");

  const revision = db
    .select()
    .from(schema.noteRevisions)
    .where(eq(schema.noteRevisions.id, revisionId))
    .get();
  if (!revision || revision.noteId !== noteId) {
    throw new ApiError(404, "Note revision not found");
  }

  const now = Date.now();
  captureNoteRevisionIfChanged({
    noteId,
    previousTitle: note.title,
    previousContent: note.content,
    nextTitle: revision.title,
    nextContent: revision.content,
    triggerType: "restore",
    changeSummary: `Before restoring ${revisionId}`,
    now,
  });

  db.update(schema.notes)
    .set({
      title: revision.title,
      content: revision.content,
      updatedAt: now + 1,
    })
    .where(eq(schema.notes.id, noteId))
    .run();

  return {
    noteId,
    title: revision.title,
    content: revision.content,
    restoredFromId: revision.id,
  };
}
