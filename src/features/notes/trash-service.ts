import { and, desc, eq, isNotNull, isNull, lte } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { parseKnowledgeWorkspaceSettings, resolveSetting } from "@/features/settings/server";
import { ApiError } from "@/shared/api/route-handler";
import type {
  NoteAttachmentKind,
  VaultTrashItem,
  VaultTrashItemKind,
} from "@/contracts";
import { rebuildAllNoteLinks } from "./link-index-service";
import { permanentlyDeleteNoteAttachment } from "./attachment-service";

export {
  collectDescendantFolderIds,
  emptyTrash,
  getFolderDeleteImpact,
  permanentlyDeleteTrashItem,
  runVaultBulkAction,
} from "./trash-bulk-service";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function getRetentionDays(): number {
  const { vaultTrashRetentionDays } = parseKnowledgeWorkspaceSettings(
    resolveSetting("knowledgeWorkspaceSettings").value
  );
  return vaultTrashRetentionDays;
}

function buildAllFolderPathMap(): Map<string, string> {
  const db = getDb();
  const rows = db
    .select({
      id: schema.noteFolders.id,
      name: schema.noteFolders.name,
      parentId: schema.noteFolders.parentId,
      deletedOriginalParentId: schema.noteFolders.deletedOriginalParentId,
    })
    .from(schema.noteFolders)
    .all();

  const byId = new Map(rows.map((r) => [r.id, r]));
  const cache = new Map<string, string>();
  const resolve = (id: string, stack = new Set<string>()): string => {
    const hit = cache.get(id);
    if (hit !== undefined) return hit;
    if (stack.has(id)) return "";
    stack.add(id);
    const f = byId.get(id);
    if (!f) return "";
    const parentRef = f.parentId ?? f.deletedOriginalParentId;
    const parent = parentRef ? resolve(parentRef, stack) : "";
    const full = parent ? `${parent} / ${f.name}` : f.name;
    cache.set(id, full);
    return full;
  };
  for (const r of rows) resolve(r.id);
  return cache;
}

function computeDaysRemaining(deletedAt: number, retentionDays: number): number | null {
  if (retentionDays <= 0) return null;
  const expiresAt = deletedAt + retentionDays * MS_PER_DAY;
  return Math.max(0, Math.ceil((expiresAt - Date.now()) / MS_PER_DAY));
}

export function purgeExpiredTrash(retentionDaysOverride?: number): { purgedCount: number } {
  const retentionDays = retentionDaysOverride ?? getRetentionDays();
  if (retentionDays <= 0) return { purgedCount: 0 };

  const cutoff = Date.now() - retentionDays * MS_PER_DAY;
  const db = getDb();

  const expiredAttachments = db
    .select({ id: schema.noteAttachments.id })
    .from(schema.noteAttachments)
    .where(and(isNotNull(schema.noteAttachments.deletedAt), lte(schema.noteAttachments.deletedAt, cutoff)))
    .all();
  for (const att of expiredAttachments) permanentlyDeleteNoteAttachment(att.id);

  const delNotes = db
    .delete(schema.notes)
    .where(and(isNotNull(schema.notes.deletedAt), lte(schema.notes.deletedAt, cutoff)))
    .run().changes;
  const delCanvases = db
    .delete(schema.noteCanvases)
    .where(and(isNotNull(schema.noteCanvases.deletedAt), lte(schema.noteCanvases.deletedAt, cutoff)))
    .run().changes;
  const delFolders = db
    .delete(schema.noteFolders)
    .where(and(isNotNull(schema.noteFolders.deletedAt), lte(schema.noteFolders.deletedAt, cutoff)))
    .run().changes;

  return { purgedCount: expiredAttachments.length + delNotes + delCanvases + delFolders };
}

export function listTrashItems(filter?: {
  kind?: VaultTrashItemKind | "all";
  q?: string;
}): {
  items: VaultTrashItem[];
  counts: { all: number; note: number; folder: number; canvas: number; attachment: number };
  retentionDays: number;
} {
  const retentionDays = getRetentionDays();
  purgeExpiredTrash(retentionDays);

  const db = getDb();
  const pathMap = buildAllFolderPathMap();
  const items: VaultTrashItem[] = [];

  const trashedNotes = db
    .select()
    .from(schema.notes)
    .where(isNotNull(schema.notes.deletedAt))
    .orderBy(desc(schema.notes.deletedAt))
    .all();
  const trashedFolders = db
    .select()
    .from(schema.noteFolders)
    .where(isNotNull(schema.noteFolders.deletedAt))
    .orderBy(desc(schema.noteFolders.deletedAt))
    .all();
  const trashedCanvases = db
    .select()
    .from(schema.noteCanvases)
    .where(isNotNull(schema.noteCanvases.deletedAt))
    .orderBy(desc(schema.noteCanvases.deletedAt))
    .all();
  const trashedAttachments = db
    .select()
    .from(schema.noteAttachments)
    .where(isNotNull(schema.noteAttachments.deletedAt))
    .orderBy(desc(schema.noteAttachments.deletedAt))
    .all();

  for (const n of trashedNotes) {
    const folderRef = n.deletedOriginalFolderId ?? n.folderId;
    items.push({
      kind: "note",
      id: n.id,
      title: n.title.trim() || "Untitled",
      subtitle: n.category,
      originalPath: folderRef ? pathMap.get(folderRef) || "/" : "/",
      deletedAt: n.deletedAt!,
      deletedBatchId: n.deletedBatchId ?? null,
      daysRemaining: computeDaysRemaining(n.deletedAt!, retentionDays),
      sizeBytes: Buffer.byteLength(n.content, "utf8"),
      previewText: n.content.slice(0, 600),
    });
  }

  for (const f of trashedFolders) {
    const parentRef = f.deletedOriginalParentId ?? f.parentId;
    const origPath = parentRef ? pathMap.get(parentRef) || "/" : "/";
    const batchCount = f.deletedBatchId
      ? trashedNotes.filter((n) => n.deletedBatchId === f.deletedBatchId).length +
        trashedCanvases.filter((c) => c.deletedBatchId === f.deletedBatchId).length +
        trashedFolders.filter((sf) => sf.id !== f.id && sf.deletedBatchId === f.deletedBatchId).length
      : 0;
    items.push({
      kind: "folder",
      id: f.id,
      title: f.name,
      subtitle: origPath,
      originalPath: origPath,
      deletedAt: f.deletedAt!,
      deletedBatchId: f.deletedBatchId ?? null,
      daysRemaining: computeDaysRemaining(f.deletedAt!, retentionDays),
      itemCount: batchCount,
    });
  }

  for (const c of trashedCanvases) {
    const folderRef = c.deletedOriginalFolderId ?? c.folderId;
    items.push({
      kind: "canvas",
      id: c.id,
      title: c.title,
      subtitle: "Canvas",
      originalPath: folderRef ? pathMap.get(folderRef) || "/" : "/",
      deletedAt: c.deletedAt!,
      deletedBatchId: c.deletedBatchId ?? null,
      daysRemaining: computeDaysRemaining(c.deletedAt!, retentionDays),
      sizeBytes: Buffer.byteLength(c.dataJson, "utf8"),
    });
  }

  for (const a of trashedAttachments) {
    items.push({
      kind: "attachment",
      id: a.id,
      title: a.fileName,
      subtitle: a.fileKind.toUpperCase(),
      originalPath: "/_assets",
      deletedAt: a.deletedAt!,
      deletedBatchId: a.deletedBatchId ?? null,
      daysRemaining: computeDaysRemaining(a.deletedAt!, retentionDays),
      sizeBytes: a.fileSize,
      fileKind: a.fileKind as NoteAttachmentKind,
      previewText: a.extractedText ? a.extractedText.slice(0, 400) : undefined,
    });
  }

  items.sort((a, b) => b.deletedAt - a.deletedAt);
  const counts = {
    all: items.length,
    note: trashedNotes.length,
    folder: trashedFolders.length,
    canvas: trashedCanvases.length,
    attachment: trashedAttachments.length,
  };

  let filtered = items;
  if (filter?.kind && filter.kind !== "all") {
    filtered = filtered.filter((i) => i.kind === filter.kind);
  }
  const q = (filter?.q || "").trim().toLowerCase();
  if (q) {
    filtered = filtered.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        i.originalPath.toLowerCase().includes(q) ||
        (i.previewText || "").toLowerCase().includes(q)
    );
  }

  return { items: filtered, counts, retentionDays };
}

function resolveRestoredFolderId(candidateId: string | null): string | null {
  if (!candidateId) return null;
  const db = getDb();
  const active = db
    .select({ id: schema.noteFolders.id })
    .from(schema.noteFolders)
    .where(and(eq(schema.noteFolders.id, candidateId), isNull(schema.noteFolders.deletedAt)))
    .get();
  return active ? active.id : null;
}

function resolveUniqueActiveFolderName(
  baseName: string,
  parentId: string | null,
  excludeId: string
): string {
  const db = getDb();
  const siblings = db
    .select({ id: schema.noteFolders.id, name: schema.noteFolders.name, parentId: schema.noteFolders.parentId })
    .from(schema.noteFolders)
    .where(isNull(schema.noteFolders.deletedAt))
    .all()
    .filter((f) => (f.parentId ?? null) === (parentId ?? null) && f.id !== excludeId);

  const taken = new Set(siblings.map((f) => f.name.trim().toLowerCase()));
  const clean = baseName.trim() || "Folder";
  if (!taken.has(clean.toLowerCase())) return clean;
  let suffix = 2;
  while (taken.has(`${clean} (${suffix})`.toLowerCase())) suffix++;
  return `${clean} (${suffix})`;
}

export function restoreTrashItem(
  kind: VaultTrashItemKind,
  id: string,
  opts?: { restoreSubtree?: boolean }
): { restoredCount: number } {
  const db = getDb();
  const sqlite = getSqlite();
  const now = Date.now();
  let restoredCount = 0;
  let restoredAnyNote = false;

  sqlite.transaction(() => {
    if (kind === "note") {
      const row = db
        .select()
        .from(schema.notes)
        .where(and(eq(schema.notes.id, id), isNotNull(schema.notes.deletedAt)))
        .get();
      if (!row) throw new ApiError(404, "Trashed note not found");
      db.update(schema.notes)
        .set({
          deletedAt: null,
          deletedBatchId: null,
          deletedOriginalFolderId: null,
          folderId: resolveRestoredFolderId(row.deletedOriginalFolderId ?? row.folderId),
          updatedAt: now,
        })
        .where(eq(schema.notes.id, id))
        .run();
      restoredCount = 1;
      restoredAnyNote = true;
      return;
    }

    if (kind === "canvas") {
      const row = db
        .select()
        .from(schema.noteCanvases)
        .where(and(eq(schema.noteCanvases.id, id), isNotNull(schema.noteCanvases.deletedAt)))
        .get();
      if (!row) throw new ApiError(404, "Trashed canvas not found");
      db.update(schema.noteCanvases)
        .set({
          deletedAt: null,
          deletedBatchId: null,
          deletedOriginalFolderId: null,
          folderId: resolveRestoredFolderId(row.deletedOriginalFolderId ?? row.folderId),
          updatedAt: now,
        })
        .where(eq(schema.noteCanvases.id, id))
        .run();
      restoredCount = 1;
      return;
    }

    if (kind === "attachment") {
      const row = db
        .select({ id: schema.noteAttachments.id })
        .from(schema.noteAttachments)
        .where(and(eq(schema.noteAttachments.id, id), isNotNull(schema.noteAttachments.deletedAt)))
        .get();
      if (!row) throw new ApiError(404, "Trashed attachment not found");
      db.update(schema.noteAttachments)
        .set({ deletedAt: null, deletedBatchId: null, updatedAt: now })
        .where(eq(schema.noteAttachments.id, id))
        .run();
      restoredCount = 1;
      return;
    }

    const rootFolder = db
      .select()
      .from(schema.noteFolders)
      .where(and(eq(schema.noteFolders.id, id), isNotNull(schema.noteFolders.deletedAt)))
      .get();
    if (!rootFolder) throw new ApiError(404, "Trashed folder not found");

    const restoreSubtree = opts?.restoreSubtree !== false && Boolean(rootFolder.deletedBatchId);
    const parentId = resolveRestoredFolderId(rootFolder.deletedOriginalParentId ?? rootFolder.parentId);
    const safeName = resolveUniqueActiveFolderName(rootFolder.name, parentId, rootFolder.id);
    db.update(schema.noteFolders)
      .set({
        name: safeName,
        parentId,
        deletedAt: null,
        deletedBatchId: null,
        deletedOriginalParentId: null,
        updatedAt: now,
      })
      .where(eq(schema.noteFolders.id, rootFolder.id))
      .run();
    restoredCount += 1;

    if (restoreSubtree && rootFolder.deletedBatchId) {
      const batchId = rootFolder.deletedBatchId;
      for (const sf of db
        .select()
        .from(schema.noteFolders)
        .where(and(eq(schema.noteFolders.deletedBatchId, batchId), isNotNull(schema.noteFolders.deletedAt)))
        .all()) {
        db.update(schema.noteFolders)
          .set({
            parentId: sf.deletedOriginalParentId ?? sf.parentId,
            deletedAt: null,
            deletedBatchId: null,
            deletedOriginalParentId: null,
            updatedAt: now,
          })
          .where(eq(schema.noteFolders.id, sf.id))
          .run();
        restoredCount += 1;
      }
      for (const n of db
        .select()
        .from(schema.notes)
        .where(and(eq(schema.notes.deletedBatchId, batchId), isNotNull(schema.notes.deletedAt)))
        .all()) {
        db.update(schema.notes)
          .set({
            folderId: resolveRestoredFolderId(n.deletedOriginalFolderId ?? n.folderId),
            deletedAt: null,
            deletedBatchId: null,
            deletedOriginalFolderId: null,
            updatedAt: now,
          })
          .where(eq(schema.notes.id, n.id))
          .run();
        restoredCount += 1;
        restoredAnyNote = true;
      }
      for (const c of db
        .select()
        .from(schema.noteCanvases)
        .where(and(eq(schema.noteCanvases.deletedBatchId, batchId), isNotNull(schema.noteCanvases.deletedAt)))
        .all()) {
        db.update(schema.noteCanvases)
          .set({
            folderId: resolveRestoredFolderId(c.deletedOriginalFolderId ?? c.folderId),
            deletedAt: null,
            deletedBatchId: null,
            deletedOriginalFolderId: null,
            updatedAt: now,
          })
          .where(eq(schema.noteCanvases.id, c.id))
          .run();
        restoredCount += 1;
      }
    }
  })();

  if (restoredAnyNote) rebuildAllNoteLinks();
  return { restoredCount };
}

export function restoreAllTrash(): { restoredCount: number } {
  const db = getDb();
  const sqlite = getSqlite();
  const now = Date.now();
  let restoredCount = 0;

  sqlite.transaction(() => {
    for (const f of db.select().from(schema.noteFolders).where(isNotNull(schema.noteFolders.deletedAt)).all()) {
      db.update(schema.noteFolders)
        .set({ deletedAt: null, deletedBatchId: null, deletedOriginalParentId: null, updatedAt: now })
        .where(eq(schema.noteFolders.id, f.id))
        .run();
      restoredCount += 1;
    }
    for (const n of db.select().from(schema.notes).where(isNotNull(schema.notes.deletedAt)).all()) {
      db.update(schema.notes)
        .set({
          folderId: resolveRestoredFolderId(n.deletedOriginalFolderId ?? n.folderId),
          deletedAt: null,
          deletedBatchId: null,
          deletedOriginalFolderId: null,
          updatedAt: now,
        })
        .where(eq(schema.notes.id, n.id))
        .run();
      restoredCount += 1;
    }
    for (const c of db.select().from(schema.noteCanvases).where(isNotNull(schema.noteCanvases.deletedAt)).all()) {
      db.update(schema.noteCanvases)
        .set({
          folderId: resolveRestoredFolderId(c.deletedOriginalFolderId ?? c.folderId),
          deletedAt: null,
          deletedBatchId: null,
          deletedOriginalFolderId: null,
          updatedAt: now,
        })
        .where(eq(schema.noteCanvases.id, c.id))
        .run();
      restoredCount += 1;
    }
    restoredCount += db
      .update(schema.noteAttachments)
      .set({ deletedAt: null, deletedBatchId: null, updatedAt: now })
      .where(isNotNull(schema.noteAttachments.deletedAt))
      .run().changes;
  })();

  rebuildAllNoteLinks();
  return { restoredCount };
}
