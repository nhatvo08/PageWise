import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import type { FolderDeleteImpact, VaultTrashItemKind } from "@/contracts";
import { rebuildAllNoteLinks } from "./link-index-service";
import { permanentlyDeleteNoteAttachment } from "./attachment-service";

export function collectDescendantFolderIds(rootFolderId: string): string[] {
  const db = getDb();
  const activeFolders = db
    .select({
      id: schema.noteFolders.id,
      parentId: schema.noteFolders.parentId,
    })
    .from(schema.noteFolders)
    .where(isNull(schema.noteFolders.deletedAt))
    .all();

  const childrenByParent = new Map<string, string[]>();
  for (const f of activeFolders) {
    if (!f.parentId) continue;
    const list = childrenByParent.get(f.parentId) || [];
    list.push(f.id);
    childrenByParent.set(f.parentId, list);
  }

  const visited = new Set<string>();
  const queue = [rootFolderId];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (visited.has(cur)) continue;
    visited.add(cur);
    for (const childId of childrenByParent.get(cur) || []) {
      if (!visited.has(childId)) queue.push(childId);
    }
  }
  return Array.from(visited);
}

export function getFolderDeleteImpact(folderId: string): FolderDeleteImpact {
  const db = getDb();
  const folder = db
    .select({ id: schema.noteFolders.id, name: schema.noteFolders.name })
    .from(schema.noteFolders)
    .where(and(eq(schema.noteFolders.id, folderId), isNull(schema.noteFolders.deletedAt)))
    .get();
  if (!folder) throw new ApiError(404, "Folder not found");

  const treeIds = collectDescendantFolderIds(folderId);
  const subfolderCount = Math.max(0, treeIds.length - 1);

  const noteCount = db
    .select({ id: schema.notes.id })
    .from(schema.notes)
    .where(and(inArray(schema.notes.folderId, treeIds), isNull(schema.notes.deletedAt)))
    .all().length;

  const canvasCount = db
    .select({ id: schema.noteCanvases.id })
    .from(schema.noteCanvases)
    .where(
      and(inArray(schema.noteCanvases.folderId, treeIds), isNull(schema.noteCanvases.deletedAt))
    )
    .all().length;

  return {
    folderId: folder.id,
    folderName: folder.name,
    subfolderCount,
    noteCount,
    canvasCount,
    totalItems: subfolderCount + noteCount + canvasCount,
  };
}

export function runVaultBulkAction(input: {
  action: "delete" | "permanent_delete" | "move";
  noteIds?: string[];
  folderIds?: string[];
  canvasIds?: string[];
  targetFolderId?: string | null;
}): { affectedCount: number; batchId?: string } {
  const db = getDb();
  const sqlite = getSqlite();
  const noteIds = Array.from(new Set(input.noteIds || []));
  const folderIds = Array.from(new Set(input.folderIds || []));
  const canvasIds = Array.from(new Set(input.canvasIds || []));
  const now = Date.now();
  let affectedCount = 0;

  if (input.action === "move") {
    const targetFolderId = input.targetFolderId ?? null;
    if (targetFolderId) {
      const target = db
        .select({ id: schema.noteFolders.id })
        .from(schema.noteFolders)
        .where(and(eq(schema.noteFolders.id, targetFolderId), isNull(schema.noteFolders.deletedAt)))
        .get();
      if (!target) throw new ApiError(404, "Target folder not found");
    }
    sqlite.transaction(() => {
      if (noteIds.length > 0) {
        affectedCount += db
          .update(schema.notes)
          .set({ folderId: targetFolderId, updatedAt: now })
          .where(and(inArray(schema.notes.id, noteIds), isNull(schema.notes.deletedAt)))
          .run().changes;
      }
      if (canvasIds.length > 0) {
        affectedCount += db
          .update(schema.noteCanvases)
          .set({ folderId: targetFolderId, updatedAt: now })
          .where(and(inArray(schema.noteCanvases.id, canvasIds), isNull(schema.noteCanvases.deletedAt)))
          .run().changes;
      }
    })();
    return { affectedCount };
  }

  if (input.action === "permanent_delete") {
    sqlite.transaction(() => {
      if (noteIds.length > 0) {
        affectedCount += db.delete(schema.notes).where(inArray(schema.notes.id, noteIds)).run().changes;
      }
      if (canvasIds.length > 0) {
        affectedCount += db
          .delete(schema.noteCanvases)
          .where(inArray(schema.noteCanvases.id, canvasIds))
          .run().changes;
      }
      if (folderIds.length > 0) {
        affectedCount += db
          .delete(schema.noteFolders)
          .where(inArray(schema.noteFolders.id, folderIds))
          .run().changes;
      }
    })();
    if (noteIds.length > 0) rebuildAllNoteLinks();
    return { affectedCount };
  }

  const batchId = createId("trash");
  sqlite.transaction(() => {
    const expandedFolderIds = new Set<string>();
    for (const fid of folderIds) {
      for (const desc of collectDescendantFolderIds(fid)) expandedFolderIds.add(desc);
    }
    const allFolderIds = Array.from(expandedFolderIds);

    if (allFolderIds.length > 0) {
      for (const f of db
        .select({ id: schema.noteFolders.id, parentId: schema.noteFolders.parentId })
        .from(schema.noteFolders)
        .where(and(inArray(schema.noteFolders.id, allFolderIds), isNull(schema.noteFolders.deletedAt)))
        .all()) {
        db.update(schema.noteFolders)
          .set({ deletedAt: now, deletedOriginalParentId: f.parentId, deletedBatchId: batchId, updatedAt: now })
          .where(eq(schema.noteFolders.id, f.id))
          .run();
        affectedCount += 1;
      }
      for (const n of db
        .select({ id: schema.notes.id, folderId: schema.notes.folderId })
        .from(schema.notes)
        .where(and(inArray(schema.notes.folderId, allFolderIds), isNull(schema.notes.deletedAt)))
        .all()) {
        db.update(schema.notes)
          .set({ deletedAt: now, deletedOriginalFolderId: n.folderId, deletedBatchId: batchId, updatedAt: now })
          .where(eq(schema.notes.id, n.id))
          .run();
        affectedCount += 1;
      }
      for (const c of db
        .select({ id: schema.noteCanvases.id, folderId: schema.noteCanvases.folderId })
        .from(schema.noteCanvases)
        .where(and(inArray(schema.noteCanvases.folderId, allFolderIds), isNull(schema.noteCanvases.deletedAt)))
        .all()) {
        db.update(schema.noteCanvases)
          .set({ deletedAt: now, deletedOriginalFolderId: c.folderId, deletedBatchId: batchId, updatedAt: now })
          .where(eq(schema.noteCanvases.id, c.id))
          .run();
        affectedCount += 1;
      }
    }

    if (noteIds.length > 0) {
      for (const n of db
        .select({ id: schema.notes.id, folderId: schema.notes.folderId })
        .from(schema.notes)
        .where(and(inArray(schema.notes.id, noteIds), isNull(schema.notes.deletedAt)))
        .all()) {
        db.update(schema.notes)
          .set({ deletedAt: now, deletedOriginalFolderId: n.folderId, deletedBatchId: batchId, updatedAt: now })
          .where(eq(schema.notes.id, n.id))
          .run();
        affectedCount += 1;
      }
    }

    if (canvasIds.length > 0) {
      for (const c of db
        .select({ id: schema.noteCanvases.id, folderId: schema.noteCanvases.folderId })
        .from(schema.noteCanvases)
        .where(and(inArray(schema.noteCanvases.id, canvasIds), isNull(schema.noteCanvases.deletedAt)))
        .all()) {
        db.update(schema.noteCanvases)
          .set({ deletedAt: now, deletedOriginalFolderId: c.folderId, deletedBatchId: batchId, updatedAt: now })
          .where(eq(schema.noteCanvases.id, c.id))
          .run();
        affectedCount += 1;
      }
    }
  })();

  if (affectedCount > 0) rebuildAllNoteLinks();
  return { affectedCount, batchId };
}

export function deleteFolderCascade(
  folderId: string,
  permanent: boolean
): { batchId?: string } {
  const db = getDb();
  const sqlite = getSqlite();
  const treeIds = collectDescendantFolderIds(folderId);
  if (permanent) {
    sqlite.transaction(() => {
      db.delete(schema.notes).where(inArray(schema.notes.folderId, treeIds)).run();
      db.delete(schema.noteCanvases).where(inArray(schema.noteCanvases.folderId, treeIds)).run();
      db.delete(schema.noteFolders).where(inArray(schema.noteFolders.id, treeIds)).run();
    })();
    rebuildAllNoteLinks();
    return {};
  }

  const now = Date.now();
  const batchId = createId("trash");
  sqlite.transaction(() => {
    for (const f of db
      .select({ id: schema.noteFolders.id, parentId: schema.noteFolders.parentId })
      .from(schema.noteFolders)
      .where(and(inArray(schema.noteFolders.id, treeIds), isNull(schema.noteFolders.deletedAt)))
      .all()) {
      db.update(schema.noteFolders)
        .set({ deletedAt: now, deletedOriginalParentId: f.parentId, deletedBatchId: batchId, updatedAt: now })
        .where(eq(schema.noteFolders.id, f.id))
        .run();
    }
    for (const n of db
      .select({ id: schema.notes.id, folderId: schema.notes.folderId })
      .from(schema.notes)
      .where(and(inArray(schema.notes.folderId, treeIds), isNull(schema.notes.deletedAt)))
      .all()) {
      db.update(schema.notes)
        .set({ deletedAt: now, deletedOriginalFolderId: n.folderId, deletedBatchId: batchId, updatedAt: now })
        .where(eq(schema.notes.id, n.id))
        .run();
    }
    for (const c of db
      .select({ id: schema.noteCanvases.id, folderId: schema.noteCanvases.folderId })
      .from(schema.noteCanvases)
      .where(and(inArray(schema.noteCanvases.folderId, treeIds), isNull(schema.noteCanvases.deletedAt)))
      .all()) {
      db.update(schema.noteCanvases)
        .set({ deletedAt: now, deletedOriginalFolderId: c.folderId, deletedBatchId: batchId, updatedAt: now })
        .where(eq(schema.noteCanvases.id, c.id))
        .run();
    }
  })();
  rebuildAllNoteLinks();
  return { batchId };
}

export function permanentlyDeleteTrashItem(kind: VaultTrashItemKind, id: string): void {
  const db = getDb();
  if (kind === "note") {
    db.delete(schema.notes).where(eq(schema.notes.id, id)).run();
    rebuildAllNoteLinks();
  } else if (kind === "folder") {
    db.delete(schema.noteFolders).where(eq(schema.noteFolders.id, id)).run();
  } else if (kind === "canvas") {
    db.delete(schema.noteCanvases).where(eq(schema.noteCanvases.id, id)).run();
  } else if (kind === "attachment") {
    permanentlyDeleteNoteAttachment(id);
  }
}

export function emptyTrash(): { deletedCount: number } {
  const db = getDb();
  const trashedAttachments = db
    .select({ id: schema.noteAttachments.id })
    .from(schema.noteAttachments)
    .where(isNotNull(schema.noteAttachments.deletedAt))
    .all();
  for (const att of trashedAttachments) permanentlyDeleteNoteAttachment(att.id);

  const delNotes = db.delete(schema.notes).where(isNotNull(schema.notes.deletedAt)).run().changes;
  const delCanvases = db.delete(schema.noteCanvases).where(isNotNull(schema.noteCanvases.deletedAt)).run().changes;
  const delFolders = db.delete(schema.noteFolders).where(isNotNull(schema.noteFolders.deletedAt)).run().changes;

  return { deletedCount: trashedAttachments.length + delNotes + delCanvases + delFolders };
}
