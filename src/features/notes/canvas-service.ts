import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import type { JsonCanvasData, NoteCanvasItem } from "@/contracts";
import type { CreateCanvasInput, UpdateCanvasInput } from "./schemas";

const EMPTY_CANVAS: JsonCanvasData = { nodes: [], edges: [] };

function serializeCanvas(
  row: typeof schema.noteCanvases.$inferSelect
): NoteCanvasItem {
  const parsed = safeJsonParse<JsonCanvasData>(row.dataJson, EMPTY_CANVAS);
  const data: JsonCanvasData = {
    nodes: Array.isArray(parsed.nodes) ? parsed.nodes : [],
    edges: Array.isArray(parsed.edges) ? parsed.edges : [],
  };
  if (Array.isArray(parsed.pwLayers)) data.pwLayers = parsed.pwLayers;
  if (Array.isArray(parsed.pwPages)) data.pwPages = parsed.pwPages;
  if (typeof parsed.pwActivePageId === "string") {
    data.pwActivePageId = parsed.pwActivePageId;
  }
  if (parsed.pwPageMeta && typeof parsed.pwPageMeta.id === "string") {
    data.pwPageMeta = parsed.pwPageMeta;
  }
  if (parsed.pwDiagram && typeof parsed.pwDiagram === "object") {
    data.pwDiagram = parsed.pwDiagram;
  }
  if (Array.isArray(parsed.pwGuides)) data.pwGuides = parsed.pwGuides;
  if (Array.isArray(parsed.pwHiddenTags)) data.pwHiddenTags = parsed.pwHiddenTags;
  if (typeof parsed.pwAdaptiveColors === "boolean") {
    data.pwAdaptiveColors = parsed.pwAdaptiveColors;
  }

  return {
    id: row.id,
    title: row.title,
    folderId: row.folderId ?? null,
    data,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function listNoteCanvases(): NoteCanvasItem[] {
  const db = getDb();
  const rows = db
    .select()
    .from(schema.noteCanvases)
    .where(isNull(schema.noteCanvases.deletedAt))
    .orderBy(desc(schema.noteCanvases.updatedAt))
    .all();
  return rows.map(serializeCanvas);
}

export function getNoteCanvasById(id: string): NoteCanvasItem {
  const db = getDb();
  const row = db
    .select()
    .from(schema.noteCanvases)
    .where(and(eq(schema.noteCanvases.id, id), isNull(schema.noteCanvases.deletedAt)))
    .get();
  if (!row) {
    throw new ApiError(404, "Canvas not found");
  }
  return serializeCanvas(row);
}

export function createNoteCanvas(input: CreateCanvasInput): NoteCanvasItem {
  const db = getDb();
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
  const record = {
    id: createId("ncnv"),
    title: input.title.trim(),
    folderId: input.folderId ?? null,
    dataJson: JSON.stringify(input.data ?? EMPTY_CANVAS),
    deletedAt: null,
    deletedOriginalFolderId: null,
    deletedBatchId: null,
    createdAt: now,
    updatedAt: now,
  };

  db.insert(schema.noteCanvases).values(record).run();
  return serializeCanvas(record);
}

export function updateNoteCanvas(
  id: string,
  input: UpdateCanvasInput
): NoteCanvasItem {
  const db = getDb();
  const existing = db
    .select()
    .from(schema.noteCanvases)
    .where(eq(schema.noteCanvases.id, id))
    .get();
  if (!existing) {
    throw new ApiError(404, "Canvas not found");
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

  const updates: Partial<typeof schema.noteCanvases.$inferInsert> = {
    updatedAt: Date.now(),
  };
  if (input.title !== undefined) updates.title = input.title.trim();
  if (input.folderId !== undefined) updates.folderId = input.folderId;
  if (input.data !== undefined) updates.dataJson = JSON.stringify(input.data);

  db.update(schema.noteCanvases)
    .set(updates)
    .where(eq(schema.noteCanvases.id, id))
    .run();

  const updated = db
    .select()
    .from(schema.noteCanvases)
    .where(eq(schema.noteCanvases.id, id))
    .get();
  return serializeCanvas(updated!);
}

export function deleteNoteCanvas(
  id: string,
  options?: { permanent?: boolean; batchId?: string | null }
): void {
  const db = getDb();
  if (options?.permanent) {
    db.delete(schema.noteCanvases).where(eq(schema.noteCanvases.id, id)).run();
    return;
  }
  const existing = db
    .select({ id: schema.noteCanvases.id, folderId: schema.noteCanvases.folderId })
    .from(schema.noteCanvases)
    .where(eq(schema.noteCanvases.id, id))
    .get();
  if (!existing) return;

  const now = Date.now();
  db.update(schema.noteCanvases)
    .set({
      deletedAt: now,
      deletedOriginalFolderId: existing.folderId,
      deletedBatchId: options?.batchId ?? null,
      updatedAt: now,
    })
    .where(eq(schema.noteCanvases.id, id))
    .run();
}
