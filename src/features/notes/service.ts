import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId } from "@/lib/utils";
import { serializeNoteRow } from "@/lib/learning/note-templates";
import { ApiError } from "@/shared/api/route-handler";
import type {
  HighlightColor,
  HighlightItem,
  NoteCanvasItem,
  NoteFolderItem,
  NoteItem,
} from "@/contracts";
import type { CreateNoteInput, UpdateNoteInput } from "./schemas";
import { mergeNoteTags } from "@/lib/notes/wikilink-parser";
import {
  getLinkCountsByNote,
  rebuildAllNoteLinks,
  syncNoteLinksForNote,
  updateIncomingLinksOnRenameDetailed,
} from "./link-index-service";
import { listNoteFolders } from "./folder-service";
import { listNoteCanvases } from "./canvas-service";
import { assertNoteRelationsExist, buildNoteUpdatePatch } from "./serviceHelpers";
import { captureNoteRevisionIfChanged } from "@/features/memory/server";

export { runNoteAiAction } from "./note-ai-service";

export interface ListNotesFilter {
  documentId?: string | null;
  folderId?: string | null;
  standaloneOnly?: boolean;
  q?: string;
  category?: string;
  tag?: string;
  pinnedOnly?: boolean;
  includeHighlights?: boolean;
  includeVaultMeta?: boolean;
}

function foldVietnamese(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase();
}

function searchNoteIdsViaFts(query: string): Set<string> | null {
  const tokens = query
    .trim()
    .split(/\s+/)
    .map((t) => t.replace(/["'*()^:]/g, "").trim())
    .filter(Boolean);
  if (tokens.length === 0) return null;

  const matchExpr = tokens.map((t) => `"${t}"*`).join(" AND ");
  try {
    const sqlite = getSqlite();
    const rows = sqlite
      .prepare(
        `SELECT n.id FROM notes_fts f JOIN notes n ON n.rowid = f.rowid WHERE n.deleted_at IS NULL AND notes_fts MATCH ? LIMIT 200`
      )
      .all(matchExpr) as Array<{ id: string }>;
    return new Set(rows.map((r) => r.id));
  } catch {
    return null;
  }
}

function mergeTags(explicitTags: string[], content: string): string[] {
  return mergeNoteTags(explicitTags, content);
}

export function listNotesAndHighlights(filter: ListNotesFilter): {
  notes: NoteItem[];
  highlights?: HighlightItem[];
  documents?: Array<{ id: string; title: string }>;
  folders?: NoteFolderItem[];
  canvases?: NoteCanvasItem[];
} {
  const q = (filter.q || "").trim();
  const qLower = q.toLowerCase();
  const category = filter.category || "all";
  const tag = (filter.tag || "").trim().toLowerCase();

  const db = getDb();
  const docs = db
    .select({ id: schema.documents.id, title: schema.documents.title })
    .from(schema.documents)
    .all();
  const docTitleMap = new Map(docs.map((d) => [d.id, d.title]));
  const linkCounts = getLinkCountsByNote();

  const rawNotes = filter.documentId
    ? db
        .select()
        .from(schema.notes)
        .where(
          and(
            eq(schema.notes.documentId, filter.documentId),
            isNull(schema.notes.deletedAt)
          )
        )
        .orderBy(desc(schema.notes.isPinned), desc(schema.notes.updatedAt))
        .all()
    : db
        .select()
        .from(schema.notes)
        .where(isNull(schema.notes.deletedAt))
        .orderBy(desc(schema.notes.isPinned), desc(schema.notes.updatedAt))
        .all();

  let notes = rawNotes.map((r) =>
    serializeNoteRow(
      r,
      r.documentId ? docTitleMap.get(r.documentId) || "" : "",
      {
        backlinkCount: linkCounts.backlinks.get(r.id) || 0,
        outgoingLinkCount: linkCounts.outgoing.get(r.id) || 0,
      }
    )
  );

  if (filter.standaloneOnly) {
    notes = notes.filter((n) => n.documentId === null);
  }
  if (filter.folderId !== undefined && filter.folderId !== null) {
    if (filter.folderId === "__root__") {
      notes = notes.filter((n) => n.folderId === null);
    } else if (filter.folderId !== "all") {
      notes = notes.filter((n) => n.folderId === filter.folderId);
    }
  }
  if (category && category !== "all") {
    notes = notes.filter((n) => n.category === category);
  }
  if (tag) {
    notes = notes.filter((n) =>
      n.tags.some((t) => {
        const lower = t.toLowerCase();
        return lower === tag || lower.startsWith(`${tag}/`);
      })
    );
  }
  if (filter.pinnedOnly) {
    notes = notes.filter((n) => n.isPinned);
  }
  if (q) {
    const ftsIds = searchNoteIdsViaFts(q);
    const qTokens = foldVietnamese(q).split(/\s+/).filter(Boolean);
    notes = notes.filter((n) => {
      if (ftsIds && ftsIds.has(n.id)) return true;
      if (qTokens.length === 0) return true;
      const haystack = foldVietnamese(
        `${n.title} ${n.content} ${n.tags.join(" ")} ${n.aliases.join(" ")} ${n.documentTitle || ""}`
      );
      return qTokens.every((tok) => haystack.includes(tok));
    });
  }

  const vaultMeta = filter.includeVaultMeta
    ? {
        folders: listNoteFolders(),
        canvases: listNoteCanvases(),
        documents: docs,
      }
    : {};

  if (!filter.includeHighlights) {
    return { notes, ...vaultMeta };
  }

  const rawHighlights = filter.documentId
    ? db
        .select()
        .from(schema.highlights)
        .where(eq(schema.highlights.documentId, filter.documentId))
        .orderBy(desc(schema.highlights.createdAt))
        .all()
    : db
        .select()
        .from(schema.highlights)
        .orderBy(desc(schema.highlights.createdAt))
        .all();

  let highlights: HighlightItem[] = rawHighlights.map((h) => ({
    ...h,
    color: h.color as HighlightColor,
    documentTitle: docTitleMap.get(h.documentId) || "",
  }));

  if (qLower) {
    const qTokens = foldVietnamese(q).split(/\s+/).filter(Boolean);
    highlights = highlights.filter((h) => {
      const hay = foldVietnamese(
        `${h.selectedText} ${h.note} ${h.documentTitle || ""}`
      );
      return qTokens.every((tok) => hay.includes(tok));
    });
  }

  return { notes, highlights, documents: docs, ...vaultMeta };
}

export function createNote(input: CreateNoteInput): NoteItem {
  const db = getDb();
  let docTitle = "";

  if (input.documentId) {
    const doc = db
      .select({ id: schema.documents.id, title: schema.documents.title })
      .from(schema.documents)
      .where(eq(schema.documents.id, input.documentId))
      .get();

    if (!doc) {
      throw new ApiError(404, "Document not found");
    }
    docTitle = doc.title;
  }

  if (input.folderId) {
    const folder = db
      .select({ id: schema.noteFolders.id })
      .from(schema.noteFolders)
      .where(eq(schema.noteFolders.id, input.folderId))
      .get();
    if (!folder) {
      throw new ApiError(404, "Folder not found");
    }
  }

  const now = Date.now();
  const id = createId("note");
  const uniqueTags = mergeTags(input.tags, input.content);
  const uniqueAliases = Array.from(
    new Set((input.aliases || []).map((a) => a.trim()).filter(Boolean))
  );

  const record = {
    id,
    documentId: input.documentId ?? null,
    folderId: input.folderId ?? null,
    title: input.title.trim(),
    content: input.content,
    category: input.category,
    tagsJson: JSON.stringify(uniqueTags),
    aliasesJson: JSON.stringify(uniqueAliases),
    propertiesJson: JSON.stringify(input.properties || {}),
    dailyDate: input.dailyDate ?? null,
    unitIndex: input.documentId ? input.unitIndex : null,
    unitLabel:
      input.documentId && input.unitIndex !== null
        ? input.unitLabel || `Unit ${input.unitIndex}`
        : "",
    isPinned: input.isPinned ? 1 : 0,
    sourceType: input.sourceType,
    createdAt: now,
    updatedAt: now,
  };

  db.insert(schema.notes).values(record).run();
  syncNoteLinksForNote(id);

  const counts = getLinkCountsByNote();
  return serializeNoteRow(record, docTitle, {
    backlinkCount: counts.backlinks.get(id) || 0,
    outgoingLinkCount: counts.outgoing.get(id) || 0,
  });
}

export function getNoteById(id: string): NoteItem {
  const db = getDb();
  const row = db
    .select()
    .from(schema.notes)
    .where(and(eq(schema.notes.id, id), isNull(schema.notes.deletedAt)))
    .get();
  if (!row) {
    throw new ApiError(404, "Note not found");
  }
  const docTitle = row.documentId
    ? db
        .select({ title: schema.documents.title })
        .from(schema.documents)
        .where(eq(schema.documents.id, row.documentId))
        .get()?.title || ""
    : "";
  const counts = getLinkCountsByNote();
  return serializeNoteRow(row, docTitle, {
    backlinkCount: counts.backlinks.get(id) || 0,
    outgoingLinkCount: counts.outgoing.get(id) || 0,
  });
}

export function updateNoteWithDetails(
  id: string,
  input: UpdateNoteInput
): { note: NoteItem; updatedLinkedNotes: NoteItem[] } {
  const db = getDb();
  const existing = db
    .select()
    .from(schema.notes)
    .where(and(eq(schema.notes.id, id), isNull(schema.notes.deletedAt)))
    .get();

  if (!existing) {
    throw new ApiError(404, "Note not found");
  }

  assertNoteRelationsExist(db, input);
  const updates = buildNoteUpdatePatch(existing, input);

  if (input.content !== undefined || input.title !== undefined) {
    captureNoteRevisionIfChanged({
      noteId: id,
      previousTitle: existing.title,
      previousContent: existing.content,
      nextTitle: input.title !== undefined ? input.title.trim() : existing.title,
      nextContent: input.content !== undefined ? input.content : existing.content,
      triggerType: "manual_edit",
    });
  }

  db.update(schema.notes).set(updates).where(eq(schema.notes.id, id)).run();

  // If title changed and caller wants automatic wikilink refactoring
  let updatedLinkedNoteIds: string[] = [];
  const prevTitle = existing.title.trim();
  const nextTitle = input.title?.trim() ?? "";
  if (
    input.title !== undefined &&
    input.updateIncomingLinks !== false &&
    prevTitle &&
    nextTitle &&
    prevTitle !== nextTitle
  ) {
    const res = updateIncomingLinksOnRenameDetailed(id, prevTitle, nextTitle);
    updatedLinkedNoteIds = res.updatedNoteIds;
  }

  if (
    input.content !== undefined ||
    input.title !== undefined ||
    input.aliases !== undefined ||
    input.documentId !== undefined
  ) {
    syncNoteLinksForNote(id);
  }

  const note = getNoteById(id);
  const updatedLinkedNotes = updatedLinkedNoteIds
    .filter((linkedId) => linkedId !== id)
    .map((linkedId) => getNoteById(linkedId));

  return { note, updatedLinkedNotes };
}

export function updateNote(id: string, input: UpdateNoteInput): NoteItem {
  return updateNoteWithDetails(id, input).note;
}

export function deleteNote(
  id: string,
  options?: { permanent?: boolean; batchId?: string | null }
): void {
  const db = getDb();
  const existing = db
    .select({
      id: schema.notes.id,
      folderId: schema.notes.folderId,
      deletedAt: schema.notes.deletedAt,
    })
    .from(schema.notes)
    .where(eq(schema.notes.id, id))
    .get();
  if (!existing) return;

  if (options?.permanent || existing.deletedAt !== null) {
    db.delete(schema.notes).where(eq(schema.notes.id, id)).run();
    rebuildAllNoteLinks();
    return;
  }

  const now = Date.now();
  db.update(schema.notes)
    .set({
      deletedAt: now,
      deletedOriginalFolderId: existing.folderId,
      deletedBatchId: options?.batchId ?? null,
      updatedAt: now,
    })
    .where(eq(schema.notes.id, id))
    .run();
  rebuildAllNoteLinks();
}
