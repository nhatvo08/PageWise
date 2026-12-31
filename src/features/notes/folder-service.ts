import { parseKnowledgeWorkspaceSettings, resolveSetting } from "@/features/settings/server";
import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import { serializeNoteRow } from "@/lib/learning/note-templates";
import type { NoteFolderItem, NoteItem } from "@/contracts";
import type {
  CreateFolderInput,
  DailyNoteInput,
  UpdateFolderInput,
} from "./schemas";
import {
  getLinkCountsByNote,
  syncNoteLinksForNote,
} from "./link-index-service";
import { deleteFolderCascade } from "./trash-bulk-service";

function serializeFolder(
  row: typeof schema.noteFolders.$inferSelect
): NoteFolderItem {
  return {
    id: row.id,
    name: row.name,
    parentId: row.parentId ?? null,
    icon: row.icon,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function listNoteFolders(): NoteFolderItem[] {
  const db = getDb();
  const rows = db
    .select()
    .from(schema.noteFolders)
    .where(isNull(schema.noteFolders.deletedAt))
    .orderBy(asc(schema.noteFolders.sortOrder), asc(schema.noteFolders.name))
    .all();
  return rows.map(serializeFolder);
}

function assertUniqueSiblingFolderName(
  name: string,
  parentId: string | null,
  excludeId?: string
): void {
  const db = getDb();
  const targetLower = name.trim().toLowerCase();
  const siblings = db
    .select({
      id: schema.noteFolders.id,
      name: schema.noteFolders.name,
      parentId: schema.noteFolders.parentId,
    })
    .from(schema.noteFolders)
    .where(isNull(schema.noteFolders.deletedAt))
    .all()
    .filter((f) => (f.parentId ?? null) === (parentId ?? null) && f.id !== excludeId);

  if (siblings.some((f) => f.name.trim().toLowerCase() === targetLower)) {
    throw new ApiError(409, "A folder with this name already exists here");
  }
}

export function createNoteFolder(input: CreateFolderInput): NoteFolderItem {
  const db = getDb();
  const parentId = input.parentId ?? null;
  if (parentId) {
    const parent = db
      .select({ id: schema.noteFolders.id })
      .from(schema.noteFolders)
      .where(eq(schema.noteFolders.id, parentId))
      .get();
    if (!parent) {
      throw new ApiError(404, "Parent folder not found");
    }
  }

  assertUniqueSiblingFolderName(input.name, parentId);

  const now = Date.now();
  const record = {
    id: createId("nfld"),
    name: input.name.trim(),
    parentId,
    icon: input.icon || "",
    sortOrder: input.sortOrder ?? 0,
    deletedAt: null,
    deletedOriginalParentId: null,
    deletedBatchId: null,
    createdAt: now,
    updatedAt: now,
  };

  db.insert(schema.noteFolders).values(record).run();
  return serializeFolder(record);
}

function wouldCreateFolderCycle(
  folderId: string,
  targetParentId: string | null
): boolean {
  if (!targetParentId) return false;
  if (targetParentId === folderId) return true;

  const db = getDb();
  const all = db
    .select({ id: schema.noteFolders.id, parentId: schema.noteFolders.parentId })
    .from(schema.noteFolders)
    .all();
  const parentMap = new Map(all.map((f) => [f.id, f.parentId]));

  let cursor: string | null | undefined = targetParentId;
  const visited = new Set<string>();
  while (cursor) {
    if (cursor === folderId) return true;
    if (visited.has(cursor)) return true;
    visited.add(cursor);
    cursor = parentMap.get(cursor);
  }
  return false;
}

export function updateNoteFolder(
  id: string,
  input: UpdateFolderInput
): NoteFolderItem {
  const db = getDb();
  const existing = db
    .select()
    .from(schema.noteFolders)
    .where(eq(schema.noteFolders.id, id))
    .get();
  if (!existing) {
    throw new ApiError(404, "Folder not found");
  }

  if (input.parentId !== undefined) {
    if (input.parentId !== null) {
      const parent = db
        .select({ id: schema.noteFolders.id })
        .from(schema.noteFolders)
        .where(eq(schema.noteFolders.id, input.parentId))
        .get();
      if (!parent) {
        throw new ApiError(404, "Parent folder not found");
      }
      if (wouldCreateFolderCycle(id, input.parentId)) {
        throw new ApiError(400, "Cannot move a folder into itself or its descendant");
      }
    }
  }

  const nextName = input.name !== undefined ? input.name.trim() : existing.name;
  const nextParentId =
    input.parentId !== undefined ? input.parentId : existing.parentId ?? null;
  assertUniqueSiblingFolderName(nextName, nextParentId, id);

  const updates: Partial<typeof schema.noteFolders.$inferInsert> = {
    updatedAt: Date.now(),
  };
  if (input.name !== undefined) updates.name = nextName;
  if (input.parentId !== undefined) updates.parentId = input.parentId;
  if (input.icon !== undefined) updates.icon = input.icon;
  if (input.sortOrder !== undefined) updates.sortOrder = input.sortOrder;

  db.update(schema.noteFolders)
    .set(updates)
    .where(eq(schema.noteFolders.id, id))
    .run();

  const updated = db
    .select()
    .from(schema.noteFolders)
    .where(eq(schema.noteFolders.id, id))
    .get();

  return serializeFolder(updated!);
}

export function deleteNoteFolder(
  id: string,
  options?: { mode?: "keep_children" | "cascade"; permanent?: boolean }
): { batchId?: string } {
  const db = getDb();
  const existing = db
    .select({ id: schema.noteFolders.id, parentId: schema.noteFolders.parentId })
    .from(schema.noteFolders)
    .where(and(eq(schema.noteFolders.id, id), isNull(schema.noteFolders.deletedAt)))
    .get();
  if (!existing) {
    throw new ApiError(404, "Folder not found");
  }

  const mode = options?.mode ?? "keep_children";
  const permanent = options?.permanent === true;
  const sqlite = getSqlite();
  const now = Date.now();

  if (mode === "cascade") {
    return deleteFolderCascade(id, permanent);
  }

  const targetParentId = existing.parentId ?? null;
  const tx = sqlite.transaction(() => {
    const targetSiblings = db
      .select({
        id: schema.noteFolders.id,
        name: schema.noteFolders.name,
        parentId: schema.noteFolders.parentId,
      })
      .from(schema.noteFolders)
      .where(isNull(schema.noteFolders.deletedAt))
      .all()
      .filter((f) => (f.parentId ?? null) === targetParentId && f.id !== id);
    const takenNames = new Set(
      targetSiblings.map((f) => f.name.trim().toLowerCase())
    );

    const children = db
      .select({
        id: schema.noteFolders.id,
        name: schema.noteFolders.name,
      })
      .from(schema.noteFolders)
      .where(and(eq(schema.noteFolders.parentId, id), isNull(schema.noteFolders.deletedAt)))
      .all();

    for (const child of children) {
      let nextName = child.name.trim();
      if (takenNames.has(nextName.toLowerCase())) {
        let suffix = 2;
        while (takenNames.has(`${nextName} (${suffix})`.toLowerCase())) {
          suffix++;
        }
        nextName = `${nextName} (${suffix})`;
      }
      takenNames.add(nextName.toLowerCase());
      db.update(schema.noteFolders)
        .set({ parentId: targetParentId, name: nextName, updatedAt: now })
        .where(eq(schema.noteFolders.id, child.id))
        .run();
    }

    db.update(schema.notes)
      .set({ folderId: targetParentId })
      .where(and(eq(schema.notes.folderId, id), isNull(schema.notes.deletedAt)))
      .run();
    db.update(schema.noteCanvases)
      .set({ folderId: targetParentId })
      .where(and(eq(schema.noteCanvases.folderId, id), isNull(schema.noteCanvases.deletedAt)))
      .run();

    if (permanent) {
      db.delete(schema.noteFolders).where(eq(schema.noteFolders.id, id)).run();
    } else {
      db.update(schema.noteFolders)
        .set({
          deletedAt: now,
          deletedOriginalParentId: existing.parentId,
          deletedBatchId: null,
          updatedAt: now,
        })
        .where(eq(schema.noteFolders.id, id))
        .run();
    }
  });
  tx();
  return {};
}

function ensureDailyFolder(): NoteFolderItem {
  const db = getDb();
  const allRoot = db
    .select()
    .from(schema.noteFolders)
    .where(isNull(schema.noteFolders.deletedAt))
    .all()
    .filter((f) => !f.parentId);

  const existing = allRoot.find(
    (f) => f.name.trim().toLowerCase() === "daily"
  );
  if (existing) return serializeFolder(existing);

  return createNoteFolder({
    name: "Daily",
    parentId: null,
    icon: "calendar",
    sortOrder: -10,
  });
}

export function getLocalDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Read an existing daily journal for a date key without creating one. */
export function getDailyNoteByDate(dateKey?: string): NoteItem | null {
  const db = getDb();
  const key = dateKey || getLocalDateKey();
  const row = db
    .select()
    .from(schema.notes)
    .where(and(eq(schema.notes.dailyDate, key), isNull(schema.notes.deletedAt)))
    .get();
  if (!row) return null;
  const docTitle = row.documentId
    ? db
        .select({ title: schema.documents.title })
        .from(schema.documents)
        .where(eq(schema.documents.id, row.documentId))
        .get()?.title || ""
    : "";
  const counts = getLinkCountsByNote();
  return serializeNoteRow(row, docTitle, {
    backlinkCount: counts.backlinks.get(row.id) || 0,
    outgoingLinkCount: counts.outgoing.get(row.id) || 0,
  });
}

export function getOrCreateDailyNote(input: DailyNoteInput): {
  note: NoteItem;
  folder: NoteFolderItem | null;
  created: boolean;
} {
  const db = getDb();
  const sqlite = getSqlite();
  const dateKey = input.date || getLocalDateKey();

  const tx = sqlite.transaction(() => {
    const existing = db
      .select()
      .from(schema.notes)
      .where(and(eq(schema.notes.dailyDate, dateKey), isNull(schema.notes.deletedAt)))
      .get();

    if (existing) {
      const existingFolder = existing.folderId
        ? db
            .select()
            .from(schema.noteFolders)
            .where(eq(schema.noteFolders.id, existing.folderId))
            .get()
        : null;
      const docTitle = existing.documentId
        ? db
            .select({ title: schema.documents.title })
            .from(schema.documents)
            .where(eq(schema.documents.id, existing.documentId))
            .get()?.title || ""
        : "";
      const counts = getLinkCountsByNote();
      return {
        note: serializeNoteRow(existing, docTitle, {
          backlinkCount: counts.backlinks.get(existing.id) || 0,
          outgoingLinkCount: counts.outgoing.get(existing.id) || 0,
        }),
        folder: existingFolder ? serializeFolder(existingFolder) : null,
        created: false,
      };
    }

    const folder = ensureDailyFolder();
    const { vaultDailyNoteFormat } = parseKnowledgeWorkspaceSettings(resolveSetting("knowledgeWorkspaceSettings").value);
    const [year, month, day] = dateKey.split("-");
    const dailyTitle = vaultDailyNoteFormat.replaceAll("YYYY", year).replaceAll("MM", month).replaceAll("DD", day);

    const now = Date.now();
    const templateContent =
      input.locale === "vi"
        ? `> [!info] Nhật ký học tập — ${dateKey}\n\n## Mục tiêu hôm nay\n- [ ] \n\n## Ghi chép & Ý tưởng nhanh\n- \n\n## Liên kết & Tổng kết cuối ngày\n- `
        : `> [!info] Study Journal — ${dateKey}\n\n## Today's Goals\n- [ ] \n\n## Quick Notes & Ideas\n- \n\n## Links & End-of-Day Reflection\n- `;

    const record = {
      id: createId("note"),
      documentId: null,
      folderId: folder.id,
      title: dailyTitle,
      content: templateContent,
      category: "general",
      tagsJson: JSON.stringify(["daily"]),
      aliasesJson: JSON.stringify([]),
      propertiesJson: JSON.stringify({ date: dateKey, type: "daily" }),
      dailyDate: dateKey,
      unitIndex: null,
      unitLabel: "",
      isPinned: 0,
      sourceType: "daily",
      createdAt: now,
      updatedAt: now,
    };

    db.insert(schema.notes).values(record).run();
    syncNoteLinksForNote(record.id);

    return {
      note: serializeNoteRow(record),
      folder,
      created: true,
    };
  });

  return tx();
}
