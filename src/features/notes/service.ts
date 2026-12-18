import { desc, eq } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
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
import { extractInlineTags } from "./wikilink-parser";
import {
  getLinkCountsByNote,
  syncNoteLinksForNote,
  updateIncomingLinksOnRenameDetailed,
} from "./link-index-service";
import { listNoteFolders } from "./folder-service";
import { listNoteCanvases } from "./canvas-service";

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
        `SELECT n.id FROM notes_fts f JOIN notes n ON n.rowid = f.rowid WHERE notes_fts MATCH ? LIMIT 200`
      )
      .all(matchExpr) as Array<{ id: string }>;
    return new Set(rows.map((r) => r.id));
  } catch {
    return null;
  }
}

function mergeTags(explicitTags: string[], content: string): string[] {
  const inlineTags = extractInlineTags(content);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [...explicitTags, ...inlineTags]) {
    const clean = raw.trim().replace(/^#/, "");
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
    if (out.length >= 50) break;
  }
  return out;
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
        .where(eq(schema.notes.documentId, filter.documentId))
        .orderBy(desc(schema.notes.isPinned), desc(schema.notes.updatedAt))
        .all()
    : db
        .select()
        .from(schema.notes)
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
    .where(eq(schema.notes.id, id))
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
    .where(eq(schema.notes.id, id))
    .get();

  if (!existing) {
    throw new ApiError(404, "Note not found");
  }

  if (input.documentId !== undefined && input.documentId !== null) {
    const doc = db
      .select({ id: schema.documents.id })
      .from(schema.documents)
      .where(eq(schema.documents.id, input.documentId))
      .get();
    if (!doc) {
      throw new ApiError(404, "Document not found");
    }
  }

  if (input.folderId !== undefined && input.folderId !== null) {
    const folder = db
      .select({ id: schema.noteFolders.id })
      .from(schema.noteFolders)
      .where(eq(schema.noteFolders.id, input.folderId))
      .get();
    if (!folder) {
      throw new ApiError(404, "Folder not found");
    }
  }

  const updates: Partial<typeof schema.notes.$inferInsert> = {
    // A pending AI edit must see a different version even for same-millisecond changes.
    updatedAt: Math.max(Date.now(), existing.updatedAt + 1),
  };

  const effectiveDocId =
    input.documentId !== undefined ? input.documentId : existing.documentId;
  const documentChanged =
    input.documentId !== undefined && input.documentId !== existing.documentId;

  if (input.documentId !== undefined) {
    updates.documentId = input.documentId;
  }
  if (input.folderId !== undefined) updates.folderId = input.folderId;
  if (input.title !== undefined) updates.title = input.title.trim();
  if (input.content !== undefined) updates.content = input.content;
  if (input.category !== undefined) updates.category = input.category;

  const nextContent = input.content ?? existing.content;
  if (input.tags !== undefined) {
    updates.tagsJson = JSON.stringify(mergeTags(input.tags, nextContent));
  } else if (input.content !== undefined) {
    const prevInlineLower = new Set(
      extractInlineTags(existing.content).map((t) => t.toLowerCase())
    );
    const existingExplicit = safeJsonParse<string[]>(existing.tagsJson, []).filter(
      (t) => !prevInlineLower.has(t.toLowerCase())
    );
    updates.tagsJson = JSON.stringify(mergeTags(existingExplicit, nextContent));
  }

  if (input.aliases !== undefined) {
    const uniqueAliases = Array.from(
      new Set(input.aliases.map((a) => a.trim()).filter(Boolean))
    );
    updates.aliasesJson = JSON.stringify(uniqueAliases);
  }
  if (input.properties !== undefined) {
    updates.propertiesJson = JSON.stringify(input.properties);
  }
  if (input.dailyDate !== undefined) {
    updates.dailyDate = input.dailyDate;
  }

  if (effectiveDocId === null) {
    updates.unitIndex = null;
    updates.unitLabel = "";
  } else if (input.unitIndex !== undefined) {
    updates.unitIndex = input.unitIndex;
    if (input.unitIndex === null) {
      updates.unitLabel = "";
    } else if (input.unitLabel !== undefined) {
      updates.unitLabel = input.unitLabel || `Unit ${input.unitIndex}`;
    } else if (!existing.unitLabel || documentChanged) {
      updates.unitLabel = `Unit ${input.unitIndex}`;
    }
  } else if (documentChanged) {
    // Switching to another document clears stale unitIndex/unitLabel from the previous document
    updates.unitIndex = null;
    updates.unitLabel = "";
  } else if (input.unitLabel !== undefined) {
    updates.unitLabel = input.unitLabel;
  }
  if (input.isPinned !== undefined) {
    updates.isPinned = input.isPinned ? 1 : 0;
  }

  db.update(schema.notes).set(updates).where(eq(schema.notes.id, id)).run();

  // If title changed and caller wants automatic wikilink refactoring
  let updatedLinkedNoteIds: string[] = [];
  if (
    input.title !== undefined &&
    input.updateIncomingLinks !== false &&
    existing.title.trim() &&
    input.title.trim() &&
    existing.title.trim() !== input.title.trim()
  ) {
    const res = updateIncomingLinksOnRenameDetailed(
      id,
      existing.title.trim(),
      input.title.trim()
    );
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

export function deleteNote(id: string): void {
  const db = getDb();
  db.delete(schema.notes).where(eq(schema.notes.id, id)).run();
}
