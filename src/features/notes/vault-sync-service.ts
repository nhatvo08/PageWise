import fs from "fs";
import { eq } from "drizzle-orm";
import { schema } from "@/db";
import { createId } from "@/lib/utils";
import { rebuildAllNoteLinks } from "./link-index-service";
import { diffVaultNote, matchDiskNote, newDiskNote } from "./vault-sync-diff";
import { syncUnmatchedNotes } from "./vault-sync-unmatched";
import {
  assertSafeSyncDirectory, buildDesiredNoteRelPath, getVaultSyncConfig,
  normalizeSyncAliases, normalizeSyncTags, saveVaultSyncConfig, serializeNoteToObsidianMd,
  sha256, type SyncManifestEntry, type VaultFolderSyncResult,
} from "./vault-sync-helpers";
import { prepareSyncFolders } from "./prepareSyncFolders";
import { prepareSyncWrites } from "./prepareSyncWrites";
import { executeSyncWrites } from "./executeSyncWrites";

export { assertSafeSyncDirectory, getVaultSyncConfig, saveVaultSyncConfig, type VaultFolderSyncResult };

export function syncVaultWithLocalFolder(
  rawDir: string,
  options?: { dryRun?: boolean; maxFiles?: number }
): VaultFolderSyncResult {
  const dir = assertSafeSyncDirectory(rawDir);
  const dryRun = Boolean(options?.dryRun);

  if (!dryRun) {
    fs.mkdirSync(dir, { recursive: true });
    saveVaultSyncConfig(dir);
  }

  const state = prepareSyncFolders({ dir, dryRun, options });
  const { stamp, diskByRelLower, noteByRelPath, sqlite, manifest, noteById, ensureFolderChain, now,
    db, diskScanTruncated } = state;
  let pushedCreated = 0;
  let pushedUpdated = 0;
  let pulledCreated = 0;
  let pulledUpdated = 0;
  let trashedOnDisk = 0;
  let deletedInDb = 0;
  let unchanged = 0;
  const conflicts: VaultFolderSyncResult["conflicts"] = [];
  const trashedFiles: VaultFolderSyncResult["trashedFiles"] = [];
  const nextEntries: Record<string, SyncManifestEntry> = {};
  const handledNoteIds = new Set<string>();
  let dbMutated = false;

  const writes = prepareSyncWrites({ dir, dryRun, stamp, diskByRelLower, noteByRelPath });
  const {
    orderedDiskItems, planTrashMove, chooseUniqueNoteRelPath, queueRenameFile,
    chooseConflictRelPath, queueWriteFile, pendingFsOps,
  } = writes;

  const syncTx = sqlite.transaction(() => {
    for (const diskItem of orderedDiskItems) {
      const match = matchDiskNote(state, diskItem, handledNoteIds);
      const { parsedFm, cleanRelFolder, fileBaseTitle } = match;
      let { matchedNoteId } = match;

      // Previously synced note that was deleted from PageWise DB
      if (matchedNoteId && !noteById.has(matchedNoteId)) {
        const prevEntry = manifest.entries[matchedNoteId];
        const diskUnchangedSinceSync =
          Boolean(prevEntry?.diskHash) && diskItem.hash === prevEntry.diskHash;
        if (diskUnchangedSinceSync) {
          const trashRelPath = planTrashMove(diskItem.relPath);
          trashedOnDisk += 1;
          trashedFiles.push({
            noteId: matchedNoteId,
            title: prevEntry.title || fileBaseTitle,
            originalRelPath: diskItem.relPath,
            trashRelPath,
          });
          handledNoteIds.add(matchedNoteId);
          continue;
        }
        // Disk file was modified after DB deletion -> preserve edits by re-importing as a new note
        matchedNoteId = null;
      }

      if (!matchedNoteId || !noteById.has(matchedNoteId)) {
        // Brand-new file on disk -> Pull into PageWise DB
        const newNoteId = createId("note");
        const folderId = ensureFolderChain(cleanRelFolder);
        const newRecord = newDiskNote(newNoteId, folderId, fileBaseTitle, now, parsedFm);
        if (!dryRun) {
          db.insert(schema.notes).values(newRecord).run();
          dbMutated = true;
        }
        pulledCreated += 1;
        handledNoteIds.add(newNoteId);
        nextEntries[newNoteId] = {
          relPath: diskItem.relPath,
          diskHash: diskItem.hash,
          dbHash: sha256(serializeNoteToObsidianMd(newRecord)),
          title: newRecord.title,
          updatedAt: now,
        };
        continue;
      }

      const note = noteById.get(matchedNoteId)!;
      handledNoteIds.add(note.id);
      const {
        dbSerialized, dbHash, prevEntry, diskMoved, dbFolderPath, dbTitleChanged, dbFolderChanged,
        diskTitle, diskChanged, dbChanged, contentEqual, carryConflict,
      } = diffVaultNote(state, diskItem, note, parsedFm, fileBaseTitle, cleanRelFolder);

      if (contentEqual) {
        // Content is identical; reconcile pure metadata/path changes.
        let nextTitle = note.title;
        let nextFolderId = note.folderId ?? null;
        let nextRelPath = diskItem.relPath;
        let metadataPulled = false;
        let pathPushed = false;

        if (diskMoved) {
          // User moved/renamed the file in Obsidian: adopt its title/folder.
          const adoptedTitle = diskTitle.slice(0, 300) || "Untitled";
          const adoptedFolderId = ensureFolderChain(cleanRelFolder);
          if (adoptedTitle !== note.title) {
            nextTitle = adoptedTitle;
            metadataPulled = true;
          }
          if (adoptedFolderId !== (note.folderId ?? null)) {
            nextFolderId = adoptedFolderId;
            metadataPulled = true;
          }
        } else if (dbTitleChanged || dbFolderChanged) {
          // PageWise rename/move: push the file rename/move to disk.
          const desiredRel = buildDesiredNoteRelPath(
            dbFolderPath,
            note.title || fileBaseTitle
          );
          if (desiredRel.toLowerCase() !== diskItem.relPath.toLowerCase()) {
            const targetRel = chooseUniqueNoteRelPath(
              desiredRel,
              diskItem.relPath
            );
            if (targetRel.toLowerCase() !== diskItem.relPath.toLowerCase()) {
              queueRenameFile(diskItem.relPath, targetRel);
              nextRelPath = targetRel;
              pathPushed = true;
            }
          }
        }

        if (metadataPulled) {
          if (!dryRun) {
            db.update(schema.notes)
              .set({
                title: nextTitle,
                folderId: nextFolderId,
                updatedAt: now,
              })
              .where(eq(schema.notes.id, note.id))
              .run();
            dbMutated = true;
          }
          pulledUpdated += 1;
        } else if (pathPushed) {
          pushedUpdated += 1;
        } else {
          unchanged += 1;
        }

        nextEntries[note.id] = {
          relPath: nextRelPath,
          diskHash: diskItem.hash,
          dbHash,
          title: nextTitle,
          updatedAt: metadataPulled ? now : note.updatedAt,
        };
        continue;
      }

      if (!diskChanged && !dbChanged) {
        // Neither disk nor DB changed since the last pull/conflict snapshot
        unchanged += 1;
        nextEntries[note.id] = {
          relPath: diskItem.relPath,
          diskHash: diskItem.hash,
          dbHash,
          title: note.title || fileBaseTitle,
          ...(carryConflict ? { conflict: true } : {}),
          updatedAt: prevEntry?.updatedAt || note.updatedAt,
        };
        continue;
      }

      if (diskChanged && dbChanged) {
        // True 3-way conflict: keep disk file intact, write timestamped conflict copy of DB note
        const conflictRel = chooseConflictRelPath(
          cleanRelFolder,
          fileBaseTitle
        );
        queueWriteFile(conflictRel, dbSerialized);
        conflicts.push({
          noteId: note.id,
          title: note.title || fileBaseTitle,
          relPath: diskItem.relPath,
          conflictFile: conflictRel,
        });
        // Record BOTH current diskHash and dbHash so the next sync does not overwrite disk!
        nextEntries[note.id] = {
          relPath: diskItem.relPath,
          diskHash: diskItem.hash,
          dbHash,
          title: note.title || fileBaseTitle,
          conflict: true,
          updatedAt: now,
        };
      } else if (diskChanged && !dbChanged) {
        // Disk is newer -> Pull full update into DB
        const mergedTags = normalizeSyncTags(parsedFm.tags, parsedFm.body);
        const cleanAliases = normalizeSyncAliases(parsedFm.aliases);
        const nextFolderId = diskMoved
          ? ensureFolderChain(cleanRelFolder)
          : note.folderId ?? null;
        const nextTitle = diskTitle.slice(0, 300) || "Untitled";
        const nextCategory = parsedFm.category ?? note.category;
        const nextDailyDate =
          parsedFm.dailyDate !== undefined ? parsedFm.dailyDate : note.dailyDate;
        const nextIsPinned =
          parsedFm.isPinned !== undefined
            ? parsedFm.isPinned
              ? 1
              : 0
            : note.isPinned;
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
          db.update(schema.notes)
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
              updatedAt: now,
            })
            .where(eq(schema.notes.id, note.id))
            .run();
          dbMutated = true;
        }
        pulledUpdated += 1;
        nextEntries[note.id] = {
          relPath: diskItem.relPath,
          diskHash: diskItem.hash,
          dbHash: sha256(serializeNoteToObsidianMd(updatedSnapshot)),
          title: nextTitle,
          updatedAt: now,
        };
      } else {
        // DB is newer -> push update to disk. If a conflict was still open,
        // preserve the current disk version in a conflict copy first.
        if (carryConflict) {
          const backupRel = chooseConflictRelPath(
            cleanRelFolder,
            fileBaseTitle
          );
          queueWriteFile(backupRel, diskItem.raw);
          conflicts.push({
            noteId: note.id,
            title: note.title || fileBaseTitle,
            relPath: diskItem.relPath,
            conflictFile: backupRel,
          });
        }
        let targetRel = diskItem.relPath;
        if (dbTitleChanged || dbFolderChanged) {
          const desiredRel = buildDesiredNoteRelPath(
            dbFolderPath,
            note.title || fileBaseTitle
          );
          const chosenRel = chooseUniqueNoteRelPath(
            desiredRel,
            diskItem.relPath
          );
          if (chosenRel.toLowerCase() !== diskItem.relPath.toLowerCase()) {
            queueRenameFile(diskItem.relPath, chosenRel);
            targetRel = chosenRel;
          }
        }
        queueWriteFile(targetRel, dbSerialized);
        pushedUpdated += 1;
        nextEntries[note.id] = {
          relPath: targetRel,
          diskHash: dbHash,
          dbHash,
          title: note.title || fileBaseTitle,
          updatedAt: note.updatedAt,
        };
      }
    }

    ({ deletedInDb, pushedCreated } = syncUnmatchedNotes(state, writes, dryRun, handledNoteIds, nextEntries));
    if (dbMutated || (!dryRun && deletedInDb > 0)) {
      rebuildAllNoteLinks();
    }
  });

  syncTx();

  executeSyncWrites({ dryRun, dir, pendingFsOps, now, nextEntries });
  return {
    directory: dir,
    dryRun,
    pushedCreated,
    pushedUpdated,
    pulledCreated,
    pulledUpdated,
    trashedOnDisk,
    deletedInDb,
    unchanged,
    truncated: diskScanTruncated,
    trashedFiles,
    conflicts,
    lastSyncedAt: now,
  };
}
