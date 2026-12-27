import { eq } from "drizzle-orm";
import { type getDb, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import { extractInlineTags, mergeNoteTags } from "@/lib/notes/wikilink-parser";
import type { UpdateNoteInput } from "./schemas";

type NotesDb = ReturnType<typeof getDb>;
type NoteRow = typeof schema.notes.$inferSelect;
type NoteUpdatePatch = Partial<typeof schema.notes.$inferInsert>;

export function assertNoteRelationsExist(db: NotesDb, input: UpdateNoteInput): void {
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
}

function computeUpdatedTagsJson(
  existing: NoteRow,
  input: UpdateNoteInput,
  nextContent: string
): string | undefined {
  if (input.tags !== undefined) {
    return JSON.stringify(mergeNoteTags(input.tags, nextContent));
  }
  if (input.content !== undefined) {
    const prevInlineLower = new Set(
      extractInlineTags(existing.content).map((t) => t.toLowerCase())
    );
    const existingExplicit = safeJsonParse<string[]>(existing.tagsJson, []).filter(
      (t) => !prevInlineLower.has(t.toLowerCase())
    );
    return JSON.stringify(mergeNoteTags(existingExplicit, nextContent));
  }
  return undefined;
}

function applyUpdatedUnitFields(
  updates: NoteUpdatePatch,
  existing: NoteRow,
  input: UpdateNoteInput,
  effectiveDocId: string | null,
  documentChanged: boolean
): void {
  if (effectiveDocId === null) {
    updates.unitIndex = null;
    updates.unitLabel = "";
    return;
  }
  if (input.unitIndex !== undefined) {
    updates.unitIndex = input.unitIndex;
    if (input.unitIndex === null) {
      updates.unitLabel = "";
    } else if (input.unitLabel !== undefined) {
      updates.unitLabel = input.unitLabel || `Unit ${input.unitIndex}`;
    } else if (!existing.unitLabel || documentChanged) {
      updates.unitLabel = `Unit ${input.unitIndex}`;
    }
    return;
  }
  if (documentChanged) {
    // Switching to another document clears stale unitIndex/unitLabel from the previous document
    updates.unitIndex = null;
    updates.unitLabel = "";
    return;
  }
  if (input.unitLabel !== undefined) {
    updates.unitLabel = input.unitLabel;
  }
}

export function buildNoteUpdatePatch(
  existing: NoteRow,
  input: UpdateNoteInput
): NoteUpdatePatch {
  const updates: NoteUpdatePatch = {
    // A pending AI edit must see a different version even for same-millisecond changes.
    updatedAt: Math.max(Date.now(), existing.updatedAt + 1),
  };

  const effectiveDocId =
    input.documentId !== undefined ? input.documentId : existing.documentId;
  const documentChanged =
    input.documentId !== undefined && input.documentId !== existing.documentId;

  if (input.documentId !== undefined) updates.documentId = input.documentId;
  if (input.folderId !== undefined) updates.folderId = input.folderId;
  if (input.title !== undefined) updates.title = input.title.trim();
  if (input.content !== undefined) updates.content = input.content;
  if (input.category !== undefined) updates.category = input.category;

  const tagsJson = computeUpdatedTagsJson(existing, input, input.content ?? existing.content);
  if (tagsJson !== undefined) updates.tagsJson = tagsJson;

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

  applyUpdatedUnitFields(updates, existing, input, effectiveDocId, documentChanged);

  if (input.isPinned !== undefined) {
    updates.isPinned = input.isPinned ? 1 : 0;
  }
  return updates;
}
