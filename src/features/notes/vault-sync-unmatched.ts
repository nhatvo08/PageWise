import { eq } from "drizzle-orm";
import { schema } from "@/db";
import { buildDesiredNoteRelPath, folderOfRelPath, serializeNoteToObsidianMd, sha256,
  type SyncManifestEntry } from "./vault-sync-helpers";
import type { prepareSyncFolders } from "./prepareSyncFolders";
import type { prepareSyncWrites } from "./prepareSyncWrites";

export function syncUnmatchedNotes(
  state: ReturnType<typeof prepareSyncFolders>, writes: ReturnType<typeof prepareSyncWrites>,
  dryRun: boolean, handledNoteIds: Set<string>, nextEntries: Record<string, SyncManifestEntry>,
  mode: "two_way" | "push_only" | "pull_only" = "two_way"
) {
  const { diskScanTruncated, dbNotes, manifest, db, folderPathById, now } = state;
  const { chooseUniqueNoteRelPath, queueWriteFile } = writes;
  let pushedCreated = 0;
  let deletedInDb = 0;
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

      // Previously synced note whose disk file was removed -> move safely to PageWise Trash
      if (
        mode !== "push_only" &&
        prevEntry &&
        prevEntry.dbHash &&
        currentDbHash === prevEntry.dbHash &&
        prevEntry.title === note.title &&
        folderRel.toLowerCase() ===
          folderOfRelPath(prevEntry.relPath).toLowerCase()
      ) {
        if (!dryRun) {
          db.update(schema.notes)
            .set({
              deletedAt: now,
              deletedOriginalFolderId: note.folderId,
              deletedBatchId: null,
              updatedAt: now,
            })
            .where(eq(schema.notes.id, note.id))
            .run();
        }
        deletedInDb += 1;
        continue;
      }

      if (mode === "pull_only") {
        if (prevEntry && !nextEntries[note.id]) {
          nextEntries[note.id] = prevEntry;
        }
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
  return { pushedCreated, deletedInDb };
}
