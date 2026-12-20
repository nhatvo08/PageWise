import fs from "fs";
import path from "path";
import { eq } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import { rebuildAllNoteLinks } from "./link-index-service";
import { parseObsidianFrontmatter } from "./vault-io-service";
import {
  assertPathWithinVault,
  assertSafeSyncDirectory,
  buildDesiredNoteRelPath,
  buildFolderPathMap,
  CONFLICT_FILE_RE,
  folderOfRelPath,
  formatSyncTimestamp,
  getVaultSyncConfig,
  isPathInsideDir,
  MAX_SYNC_FILES,
  normalizeSyncAliases,
  normalizeSyncTags,
  readManifest,
  RESERVED_FRONTMATTER_KEYS,
  sanitizeSegment,
  saveVaultSyncConfig,
  serializeNoteToObsidianMd,
  sha256,
  SYNC_MANIFEST_FILE,
  SYNC_TRASH_DIR,
  walkMarkdownFiles,
  type SyncManifest,
  type SyncManifestEntry,
  type VaultFolderSyncResult,
} from "./vault-sync-helpers";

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

  const db = getDb();
  const sqlite = getSqlite();
  const now = Date.now();
  const stamp = formatSyncTimestamp(now);
  const manifest = readManifest(dir);

  const folders = db.select().from(schema.noteFolders).all();
  const folderPathById = buildFolderPathMap(folders);
  const folderIdByRelPath = new Map<string, string>();
  for (const [fid, fpath] of folderPathById.entries()) {
    folderIdByRelPath.set(fpath.toLowerCase(), fid);
  }

  const ensureFolderChain = (relFolderPath: string): string | null => {
    if (!relFolderPath) return null;
    const segments = relFolderPath.split("/").filter(Boolean);
    let parentId: string | null = null;
    let accum = "";
    for (const seg of segments) {
      accum = accum ? `${accum}/${seg}` : seg;
      const key = accum.toLowerCase();
      const existingId = folderIdByRelPath.get(key);
      if (existingId) {
        parentId = existingId;
        continue;
      }
      const newId = createId("nf");
      if (!dryRun) {
        db.insert(schema.noteFolders)
          .values({
            id: newId,
            name: seg,
            parentId,
            icon: "",
            sortOrder: 0,
            createdAt: now,
            updatedAt: now,
          })
          .run();
      }
      folderIdByRelPath.set(key, newId);
      parentId = newId;
    }
    return parentId;
  };

  const dbNotes = db.select().from(schema.notes).all();
  const noteById = new Map(dbNotes.map((n) => [n.id, n]));
  const noteByRelPath = new Map<string, string>();
  for (const [nid, entry] of Object.entries(manifest.entries)) {
    noteByRelPath.set(entry.relPath.toLowerCase(), nid);
  }

  const maxSyncFiles =
    options?.maxFiles && options.maxFiles > 0
      ? Math.min(MAX_SYNC_FILES, Math.floor(options.maxFiles))
      : MAX_SYNC_FILES;
  const { files: diskRelFiles, truncated: diskScanTruncated } =
    walkMarkdownFiles(dir, maxSyncFiles);
  const diskByRelLower = new Map<
    string,
    { relPath: string; raw: string; hash: string }
  >();
  for (const rel of diskRelFiles) {
    if (CONFLICT_FILE_RE.test(rel)) continue;
    const raw = fs.readFileSync(path.join(dir, rel), "utf8");
    diskByRelLower.set(rel.toLowerCase(), {
      relPath: rel,
      raw,
      hash: sha256(raw),
    });
  }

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

  // Filesystem mutations are planned during the DB transaction and executed
  // only after it commits. Otherwise a failed DB write would still leave files
  // renamed/trashed/deleted on disk with no matching DB state.
  type PendingFsOp =
    | { type: "write"; relPath: string; content: string }
    | { type: "rename"; fromRel: string; toRel: string };
  const pendingFsOps: PendingFsOp[] = [];
  const plannedDestPaths = new Set<string>();
  const plannedRemovedPaths = new Set<string>();

  const relExistsOrPlanned = (relPath: string): boolean => {
    const key = relPath.toLowerCase();
    if (plannedDestPaths.has(key)) return true;
    if (plannedRemovedPaths.has(key)) return false;
    return fs.existsSync(path.join(dir, relPath));
  };

  const queueWriteFile = (relPath: string, content: string): void => {
    const key = relPath.toLowerCase();
    plannedDestPaths.add(key);
    plannedRemovedPaths.delete(key);
    if (!dryRun) {
      pendingFsOps.push({ type: "write", relPath, content });
    }
  };

  const queueRenameFile = (fromRel: string, toRel: string): void => {
    const fromKey = fromRel.toLowerCase();
    const toKey = toRel.toLowerCase();
    plannedRemovedPaths.add(fromKey);
    plannedDestPaths.add(toKey);
    if (!dryRun) {
      pendingFsOps.push({ type: "rename", fromRel, toRel });
    }
  };

  const chooseUniqueNoteRelPath = (
    desiredRelPath: string,
    currentRelPath?: string
  ): string => {
    const currentLower = currentRelPath?.toLowerCase();
    const parsed = path.posix.parse(desiredRelPath);
    let candidate = desiredRelPath;
    let suffix = 2;
    while (
      candidate.toLowerCase() !== currentLower &&
      relExistsOrPlanned(candidate)
    ) {
      candidate = parsed.dir
        ? `${parsed.dir}/${parsed.name} (${suffix++}).md`
        : `${parsed.name} (${suffix++}).md`;
    }
    return candidate;
  };

  const chooseConflictRelPath = (
    cleanRelFolder: string,
    baseTitle: string
  ): string => {
    const makePath = (suffix?: number) => {
      const stem = `${baseTitle} (PageWise Conflict ${stamp}${suffix !== undefined ? ` ${suffix}` : ""})`;
      return cleanRelFolder ? `${cleanRelFolder}/${stem}.md` : `${stem}.md`;
    };
    let candidate = makePath();
    let suffix = 2;
    while (relExistsOrPlanned(candidate)) {
      candidate = makePath(suffix++);
    }
    return candidate;
  };

  const planTrashMove = (relPath: string): string => {
    const parsed = path.posix.parse(relPath);
    const safeBase = sanitizeSegment(parsed.name || "Untitled", "Untitled");
    const subDir = parsed.dir
      ? `${SYNC_TRASH_DIR}/${parsed.dir}`
      : SYNC_TRASH_DIR;
    let trashRel = `${subDir}/${safeBase}_${stamp}.md`;
    let suffix = 2;
    while (relExistsOrPlanned(trashRel)) {
      trashRel = `${subDir}/${safeBase}_${stamp}_${suffix++}.md`;
    }
    queueRenameFile(relPath, trashRel);
    return trashRel;
  };

  // 1. Inspect every Markdown file on disk (Pull / Conflict / Push-over-disk / Safe Trash)
  // Process files whose relPath matches an existing manifest entry first so a duplicated
  // copy (e.g. "Note Copy.md" sorting before "Note.md") can never hijack the original pw_id.
  const orderedDiskItems = Array.from(diskByRelLower.values()).sort((a, b) => {
    const aKnown = noteByRelPath.has(a.relPath.toLowerCase()) ? 0 : 1;
    const bKnown = noteByRelPath.has(b.relPath.toLowerCase()) ? 0 : 1;
    if (aKnown !== bKnown) return aKnown - bKnown;
    return a.relPath.localeCompare(b.relPath);
  });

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

  if (!dryRun) {
    const realVaultDir = fs.realpathSync(dir);
    // Apply filesystem mutations only after the DB transaction has committed.
    for (const op of pendingFsOps) {
      if (op.type === "write") {
        const absPath = path.join(dir, op.relPath);
        assertPathWithinVault(absPath, realVaultDir);
        const parentDir = path.dirname(absPath);
        fs.mkdirSync(parentDir, { recursive: true });
        if (!isPathInsideDir(fs.realpathSync(parentDir), realVaultDir)) {
          throw new ApiError(
            400,
            "Refusing to write outside the sync directory via symlink"
          );
        }
        fs.writeFileSync(absPath, op.content, "utf8");
      } else {
        const absFrom = path.join(dir, op.fromRel);
        const absTo = path.join(dir, op.toRel);
        assertPathWithinVault(absFrom, realVaultDir);
        assertPathWithinVault(absTo, realVaultDir);
        const parentTo = path.dirname(absTo);
        fs.mkdirSync(parentTo, { recursive: true });
        if (!isPathInsideDir(fs.realpathSync(parentTo), realVaultDir)) {
          throw new ApiError(
            400,
            "Refusing to move file outside the sync directory via symlink"
          );
        }
        fs.renameSync(absFrom, absTo);
      }
    }
    const nextManifest: SyncManifest = {
      version: 3,
      lastSyncedAt: now,
      entries: nextEntries,
    };
    const manifestPath = path.join(dir, SYNC_MANIFEST_FILE);
    const tmpManifestPath = `${manifestPath}.tmp-${process.pid}-${Date.now()}`;
    fs.writeFileSync(
      tmpManifestPath,
      JSON.stringify(nextManifest, null, 2),
      "utf8"
    );
    fs.renameSync(tmpManifestPath, manifestPath);
  }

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
