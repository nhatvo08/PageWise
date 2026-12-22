import fs from "fs";
import path from "path";
import { eq } from "drizzle-orm";
import { schema } from "@/db";
import { createId } from "@/lib/utils";
import { rebuildAllNoteLinks } from "./link-index-service";
import { parseObsidianFrontmatter } from "./vault-io-service";
import {
  assertSafeSyncDirectory, buildDesiredNoteRelPath, folderOfRelPath, getVaultSyncConfig,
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

  const {
    stamp, diskByRelLower, noteByRelPath, sqlite, manifest, noteById, ensureFolderChain, now,
    db, folderPathById, diskScanTruncated, dbNotes,
  } = prepareSyncFolders({ dir, dryRun, options });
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

  const {
    orderedDiskItems, planTrashMove, chooseUniqueNoteRelPath, queueRenameFile,
    chooseConflictRelPath, queueWriteFile, pendingFsOps,
  } = prepareSyncWrites({ dir, dryRun, stamp, diskByRelLower, noteByRelPath });

  const syncTx = sqlite.transaction(() => {
    for (const diskItem of orderedDiskItems) {
      const parsedFm = parseObsidianFrontmatter(diskItem.raw);
      const pwIdProp = parsedFm.pwId?.trim() || "";
      const relMatchedId = noteByRelPath.get(diskItem.relPath.toLowerCase()) || null;

      // Path identity (from the manifest) wins over the in-file pw_id when the
      // pw_id's own file is still present somewhere else — that is a copy, not
      // a move, and must not hijack the original note. If the pw_id's old path
      // disappeared, the file was moved/renamed and pw_id is the correct match.
      let matchedNoteId: string | null = null;
      if (relMatchedId && !handledNoteIds.has(relMatchedId)) {
        const pwEntry = pwIdProp ? manifest.entries[pwIdProp] : undefined;
        const pwIsUnhandledKnown =
          Boolean(pwIdProp) &&
          !handledNoteIds.has(pwIdProp) &&
          (noteById.has(pwIdProp) || Boolean(pwEntry));
        const pwPathStillOnDisk = Boolean(
          pwEntry && diskByRelLower.has(pwEntry.relPath.toLowerCase())
        );
        if (
          pwIsUnhandledKnown &&
          pwIdProp !== relMatchedId &&
          pwEntry &&
          !pwPathStillOnDisk
        ) {
          matchedNoteId = pwIdProp;
        } else {
          matchedNoteId = relMatchedId;
        }
      } else if (
        !relMatchedId &&
        pwIdProp &&
        !handledNoteIds.has(pwIdProp) &&
        (noteById.has(pwIdProp) || manifest.entries[pwIdProp])
      ) {
        matchedNoteId = pwIdProp;
      }

      const fileBaseTitle = path.posix
        .basename(diskItem.relPath)
        .replace(/\.md$/i, "");
      const relFolder = path.posix.dirname(diskItem.relPath);
      const cleanRelFolder = relFolder === "." ? "" : relFolder;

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
        const importedTitle =
          (parsedFm.title || fileBaseTitle || "Untitled").trim().slice(0, 300) ||
          "Untitled";
        const body = parsedFm.body;
        const mergedTags = normalizeSyncTags(parsedFm.tags, body);
        const cleanAliases = normalizeSyncAliases(parsedFm.aliases);
        const category = parsedFm.category || "general";
        const isPinned = parsedFm.isPinned ? 1 : 0;
        const dailyDate = parsedFm.dailyDate || null;
        const propertiesJson = JSON.stringify(parsedFm.properties);

        const newRecord = {
          id: newNoteId,
          documentId: null,
          folderId,
          title: importedTitle,
          content: body,
          category,
          tagsJson: JSON.stringify(mergedTags),
          aliasesJson: JSON.stringify(cleanAliases),
          propertiesJson,
          dailyDate,
          unitIndex: null,
          unitLabel: "",
          isPinned,
          sourceType: "import",
          createdAt: now,
          updatedAt: now,
        };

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
          title: importedTitle,
          updatedAt: now,
        };
        continue;
      }

      const note = noteById.get(matchedNoteId)!;
      handledNoteIds.add(note.id);
      const dbSerialized = serializeNoteToObsidianMd(note);
      const dbHash = sha256(dbSerialized);
      const prevEntry = manifest.entries[note.id];
      const prevDiskHash = prevEntry?.diskHash || "";
      const prevDbHash = prevEntry?.dbHash || "";
      const diskMoved =
        Boolean(prevEntry) &&
        diskItem.relPath.toLowerCase() !== prevEntry.relPath.toLowerCase();
      const diskRenamed =
        Boolean(prevEntry) &&
        path.posix.basename(prevEntry.relPath).toLowerCase() !==
          path.posix.basename(diskItem.relPath).toLowerCase();
      const prevFolderPath = prevEntry
        ? folderOfRelPath(prevEntry.relPath)
        : cleanRelFolder;
      const dbFolderPath = note.folderId
        ? folderPathById.get(note.folderId) || ""
        : "";
      const dbTitleChanged =
        Boolean(prevEntry) &&
        prevEntry.title !== undefined &&
        note.title !== prevEntry.title;
      const dbFolderChanged =
        Boolean(prevEntry) &&
        dbFolderPath.toLowerCase() !== prevFolderPath.toLowerCase();
      const diskTitle =
        (parsedFm.title || "").trim() ||
        (diskRenamed ? fileBaseTitle : note.title) ||
        fileBaseTitle;
      const diskChanged =
        prevDiskHash !== "" ? diskItem.hash !== prevDiskHash : true;
      const dbContentChanged =
        prevDbHash !== "" ? dbHash !== prevDbHash : false;
      const dbChanged =
        dbContentChanged || dbTitleChanged || dbFolderChanged;
      const contentEqual = diskItem.hash === dbHash;
      const carryConflict = Boolean(prevEntry?.conflict);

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

    // 2. Inspect DB notes not present on disk (Delete in DB if removed from disk, or Push new DB note)
    if (diskScanTruncated) {
      // The disk scan hit its safety cap, so an unseen file does NOT mean it was
      // deleted. Never delete or push unmatched DB notes in this state; keep
      // their manifest entries so a later full scan can reconcile them.
      for (const note of dbNotes) {
        if (handledNoteIds.has(note.id)) continue;
        const prevEntry = manifest.entries[note.id];
        if (prevEntry && !nextEntries[note.id]) {
          nextEntries[note.id] = prevEntry;
        }
      }
    } else {
      for (const note of dbNotes) {
        if (handledNoteIds.has(note.id)) continue;

        const md = serializeNoteToObsidianMd(note);
        const currentDbHash = sha256(md);
        const prevEntry = manifest.entries[note.id];
        const folderRel = note.folderId
          ? folderPathById.get(note.folderId) || ""
          : "";

        // Previously synced note whose disk file was removed
        if (
          prevEntry &&
          prevEntry.dbHash &&
          currentDbHash === prevEntry.dbHash &&
          prevEntry.title === note.title &&
          folderRel.toLowerCase() ===
            folderOfRelPath(prevEntry.relPath).toLowerCase()
        ) {
          if (!dryRun) {
            db.delete(schema.notes).where(eq(schema.notes.id, note.id)).run();
            dbMutated = true;
          }
          deletedInDb += 1;
          continue;
        }

        const desiredRel = buildDesiredNoteRelPath(
          folderRel,
          note.title || "Untitled"
        );
        const relPath = chooseUniqueNoteRelPath(desiredRel);
        queueWriteFile(relPath, md);
        pushedCreated += 1;
        nextEntries[note.id] = {
          relPath,
          diskHash: currentDbHash,
          dbHash: currentDbHash,
          title: note.title || "Untitled",
          updatedAt: note.updatedAt,
        };
      }
    }

    if (dbMutated) {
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
