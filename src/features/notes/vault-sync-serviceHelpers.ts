import { eq } from "drizzle-orm";
import { schema } from "@/db";
import { createId } from "@/lib/utils";
import { diffVaultNote, matchDiskNote, newDiskNote } from "./vault-sync-diff";
import {
  buildDesiredNoteRelPath,
  normalizeSyncAliases,
  normalizeSyncTags,
  serializeNoteToObsidianMd,
  sha256,
  type SyncManifestEntry,
  type VaultFolderSyncResult,
} from "./vault-sync-helpers";
import type { prepareSyncFolders } from "./prepareSyncFolders";
import type { prepareSyncWrites } from "./prepareSyncWrites";
import type { parseObsidianFrontmatter } from "./vault-frontmatter";

type SyncState = ReturnType<typeof prepareSyncFolders>;
type SyncWrites = ReturnType<typeof prepareSyncWrites>;
type DiskItem = SyncWrites["orderedDiskItems"][number];
type DbNote = SyncState["dbNotes"][number];
type VaultNoteDiff = ReturnType<typeof diffVaultNote>;
type ParsedFm = ReturnType<typeof parseObsidianFrontmatter>;

interface SyncCounters {
  pushedCreated: number;
  pushedUpdated: number;
  pulledCreated: number;
  pulledUpdated: number;
  trashedOnDisk: number;
  deletedInDb: number;
  unchanged: number;
  dbMutated: boolean;
  conflicts: VaultFolderSyncResult["conflicts"];
  trashedFiles: VaultFolderSyncResult["trashedFiles"];
  nextEntries: Record<string, SyncManifestEntry>;
  handledNoteIds: Set<string>;
}

interface SyncLoopContext {
  state: SyncState;
  writes: SyncWrites;
  dryRun: boolean;
  mode: "two_way" | "push_only" | "pull_only";
  counters: SyncCounters;
}

export function createSyncCounters(): SyncCounters {
  return {
    pushedCreated: 0,
    pushedUpdated: 0,
    pulledCreated: 0,
    pulledUpdated: 0,
    trashedOnDisk: 0,
    deletedInDb: 0,
    unchanged: 0,
    dbMutated: false,
    conflicts: [],
    trashedFiles: [],
    nextEntries: {},
    handledNoteIds: new Set<string>(),
  };
}

function pullNewDiskNote(
  ctx: SyncLoopContext,
  diskItem: DiskItem,
  cleanRelFolder: string,
  fileBaseTitle: string,
  parsedFm: ParsedFm
): void {
  const { state, dryRun, counters } = ctx;
  const newNoteId = createId("note");
  const folderId = state.ensureFolderChain(cleanRelFolder);
  const newRecord = newDiskNote(newNoteId, folderId, fileBaseTitle, state.now, parsedFm);
  if (!dryRun) {
    state.db.insert(schema.notes).values(newRecord).run();
    counters.dbMutated = true;
  }
  counters.pulledCreated += 1;
  counters.handledNoteIds.add(newNoteId);
  counters.nextEntries[newNoteId] = {
    relPath: diskItem.relPath,
    diskHash: diskItem.hash,
    dbHash: sha256(serializeNoteToObsidianMd(newRecord)),
    title: newRecord.title,
    updatedAt: state.now,
  };
}

function reconcileEqualContentNote(
  ctx: SyncLoopContext,
  diskItem: DiskItem,
  note: DbNote,
  diff: VaultNoteDiff,
  fileBaseTitle: string,
  cleanRelFolder: string
): void {
  const { state, writes, dryRun, counters } = ctx;
  let nextTitle = note.title;
  let nextFolderId = note.folderId ?? null;
  let nextRelPath = diskItem.relPath;
  let metadataPulled = false;
  let pathPushed = false;

  if (diff.diskMoved) {
    const adoptedTitle = diff.diskTitle.slice(0, 300) || "Untitled";
    const adoptedFolderId = state.ensureFolderChain(cleanRelFolder);
    if (adoptedTitle !== note.title) {
      nextTitle = adoptedTitle;
      metadataPulled = true;
    }
    if (adoptedFolderId !== (note.folderId ?? null)) {
      nextFolderId = adoptedFolderId;
      metadataPulled = true;
    }
  } else if (diff.dbTitleChanged || diff.dbFolderChanged) {
    const desiredRel = buildDesiredNoteRelPath(
      diff.dbFolderPath,
      note.title || fileBaseTitle
    );
    if (desiredRel.toLowerCase() !== diskItem.relPath.toLowerCase()) {
      const targetRel = writes.chooseUniqueNoteRelPath(desiredRel, diskItem.relPath);
      if (targetRel.toLowerCase() !== diskItem.relPath.toLowerCase()) {
        writes.queueRenameFile(diskItem.relPath, targetRel);
        nextRelPath = targetRel;
        pathPushed = true;
      }
    }
  }

  if (metadataPulled) {
    if (!dryRun) {
      state.db
        .update(schema.notes)
        .set({ title: nextTitle, folderId: nextFolderId, updatedAt: state.now })
        .where(eq(schema.notes.id, note.id))
        .run();
      counters.dbMutated = true;
    }
    counters.pulledUpdated += 1;
  } else if (pathPushed) {
    counters.pushedUpdated += 1;
  } else {
    counters.unchanged += 1;
  }

  counters.nextEntries[note.id] = {
    relPath: nextRelPath,
    diskHash: diskItem.hash,
    dbHash: diff.dbHash,
    title: nextTitle,
    updatedAt: metadataPulled ? state.now : note.updatedAt,
  };
}

function pullUpdatedDiskNote(
  ctx: SyncLoopContext,
  diskItem: DiskItem,
  note: DbNote,
  diff: VaultNoteDiff,
  parsedFm: ParsedFm,
  cleanRelFolder: string
): void {
  const { state, dryRun, counters } = ctx;
  const mergedTags = normalizeSyncTags(parsedFm.tags, parsedFm.body);
  const cleanAliases = normalizeSyncAliases(parsedFm.aliases);
  const nextFolderId = diff.diskMoved
    ? state.ensureFolderChain(cleanRelFolder)
    : note.folderId ?? null;
  const nextTitle = diff.diskTitle.slice(0, 300) || "Untitled";
  const nextCategory = parsedFm.category ?? note.category;
  const nextDailyDate =
    parsedFm.dailyDate !== undefined ? parsedFm.dailyDate : note.dailyDate;
  const nextIsPinned =
    parsedFm.isPinned !== undefined ? (parsedFm.isPinned ? 1 : 0) : note.isPinned;
  const nextPropertiesJson = JSON.stringify(parsedFm.properties);

  const updatedSnapshot = {
    ...note,
    title: nextTitle,
    content: parsedFm.body,
    folderId: nextFolderId,
    category: nextCategory,
    tagsJson: JSON.stringify(mergedTags),
    aliasesJson: JSON.stringify(cleanAliases),
    propertiesJson: nextPropertiesJson,
    dailyDate: nextDailyDate,
    isPinned: nextIsPinned,
  };

  if (!dryRun) {
    state.db
      .update(schema.notes)
      .set({
        title: updatedSnapshot.title,
        content: updatedSnapshot.content,
        folderId: updatedSnapshot.folderId,
        category: updatedSnapshot.category,
        tagsJson: updatedSnapshot.tagsJson,
        aliasesJson: updatedSnapshot.aliasesJson,
        propertiesJson: updatedSnapshot.propertiesJson,
        dailyDate: updatedSnapshot.dailyDate,
        isPinned: updatedSnapshot.isPinned,
        updatedAt: state.now,
      })
      .where(eq(schema.notes.id, note.id))
      .run();
    counters.dbMutated = true;
  }
  counters.pulledUpdated += 1;
  counters.nextEntries[note.id] = {
    relPath: diskItem.relPath,
    diskHash: diskItem.hash,
    dbHash: sha256(serializeNoteToObsidianMd(updatedSnapshot)),
    title: nextTitle,
    updatedAt: state.now,
  };
}

function pushUpdatedDbNote(
  ctx: SyncLoopContext,
  diskItem: DiskItem,
  note: DbNote,
  diff: VaultNoteDiff,
  fileBaseTitle: string,
  cleanRelFolder: string
): void {
  const { writes, counters } = ctx;
  if (diff.carryConflict) {
    const backupRel = writes.chooseConflictRelPath(cleanRelFolder, fileBaseTitle);
    writes.queueWriteFile(backupRel, diskItem.raw);
    counters.conflicts.push({
      noteId: note.id,
      title: note.title || fileBaseTitle,
      relPath: diskItem.relPath,
      conflictFile: backupRel,
    });
  }
  let targetRel = diskItem.relPath;
  if (diff.dbTitleChanged || diff.dbFolderChanged) {
    const desiredRel = buildDesiredNoteRelPath(
      diff.dbFolderPath,
      note.title || fileBaseTitle
    );
    const chosenRel = writes.chooseUniqueNoteRelPath(desiredRel, diskItem.relPath);
    if (chosenRel.toLowerCase() !== diskItem.relPath.toLowerCase()) {
      writes.queueRenameFile(diskItem.relPath, chosenRel);
      targetRel = chosenRel;
    }
  }
  writes.queueWriteFile(targetRel, diff.dbSerialized);
  counters.pushedUpdated += 1;
  counters.nextEntries[note.id] = {
    relPath: targetRel,
    diskHash: diff.dbHash,
    dbHash: diff.dbHash,
    title: note.title || fileBaseTitle,
    updatedAt: note.updatedAt,
  };
}

export function processDiskNoteItem(ctx: SyncLoopContext, diskItem: DiskItem): void {
  const { state, writes, counters, mode } = ctx;
  const match = matchDiskNote(state, diskItem, counters.handledNoteIds);
  const { parsedFm, cleanRelFolder, fileBaseTitle } = match;
  let { matchedNoteId } = match;

  if (matchedNoteId && !state.noteById.has(matchedNoteId)) {
    const prevEntry = state.manifest.entries[matchedNoteId];
    const diskUnchangedSinceSync =
      Boolean(prevEntry?.diskHash) && diskItem.hash === prevEntry.diskHash;
    if (diskUnchangedSinceSync && mode !== "pull_only") {
      const trashRelPath = writes.planTrashMove(diskItem.relPath);
      counters.trashedOnDisk += 1;
      counters.trashedFiles.push({
        noteId: matchedNoteId,
        title: prevEntry.title || fileBaseTitle,
        originalRelPath: diskItem.relPath,
        trashRelPath,
      });
      counters.handledNoteIds.add(matchedNoteId);
      return;
    }
    matchedNoteId = null;
  }

  if (!matchedNoteId || !state.noteById.has(matchedNoteId)) {
    if (mode === "push_only") {
      counters.unchanged += 1;
      return;
    }
    pullNewDiskNote(ctx, diskItem, cleanRelFolder, fileBaseTitle, parsedFm);
    return;
  }

  const note = state.noteById.get(matchedNoteId)!;
  counters.handledNoteIds.add(note.id);
  const diff = diffVaultNote(state, diskItem, note, parsedFm, fileBaseTitle, cleanRelFolder);

  if (diff.contentEqual) {
    if (mode === "push_only" && diff.diskMoved) {
      counters.unchanged += 1;
      counters.nextEntries[note.id] = {
        relPath: diskItem.relPath,
        diskHash: diskItem.hash,
        dbHash: diff.dbHash,
        title: note.title || fileBaseTitle,
        updatedAt: note.updatedAt,
      };
      return;
    }
    if (mode === "pull_only" && !diff.diskMoved && (diff.dbTitleChanged || diff.dbFolderChanged)) {
      counters.unchanged += 1;
      counters.nextEntries[note.id] = {
        relPath: diskItem.relPath,
        diskHash: diskItem.hash,
        dbHash: diff.dbHash,
        title: note.title || fileBaseTitle,
        updatedAt: note.updatedAt,
      };
      return;
    }
    reconcileEqualContentNote(ctx, diskItem, note, diff, fileBaseTitle, cleanRelFolder);
    return;
  }

  if (!diff.diskChanged && !diff.dbChanged) {
    counters.unchanged += 1;
    counters.nextEntries[note.id] = {
      relPath: diskItem.relPath,
      diskHash: diskItem.hash,
      dbHash: diff.dbHash,
      title: note.title || fileBaseTitle,
      ...(diff.carryConflict ? { conflict: true } : {}),
      updatedAt: diff.prevEntry?.updatedAt || note.updatedAt,
    };
    return;
  }

  if (mode === "push_only") {
    pushUpdatedDbNote(ctx, diskItem, note, diff, fileBaseTitle, cleanRelFolder);
    return;
  }
  if (mode === "pull_only") {
    pullUpdatedDiskNote(ctx, diskItem, note, diff, parsedFm, cleanRelFolder);
    return;
  }

  if (diff.diskChanged && diff.dbChanged) {
    const conflictRel = writes.chooseConflictRelPath(cleanRelFolder, fileBaseTitle);
    writes.queueWriteFile(conflictRel, diff.dbSerialized);
    counters.conflicts.push({
      noteId: note.id,
      title: note.title || fileBaseTitle,
      relPath: diskItem.relPath,
      conflictFile: conflictRel,
    });
    counters.nextEntries[note.id] = {
      relPath: diskItem.relPath,
      diskHash: diskItem.hash,
      dbHash: diff.dbHash,
      title: note.title || fileBaseTitle,
      conflict: true,
      updatedAt: state.now,
    };
    return;
  }

  if (diff.diskChanged && !diff.dbChanged) {
    pullUpdatedDiskNote(ctx, diskItem, note, diff, parsedFm, cleanRelFolder);
    return;
  }

  pushUpdatedDbNote(ctx, diskItem, note, diff, fileBaseTitle, cleanRelFolder);
}
