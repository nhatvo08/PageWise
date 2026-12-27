import fs from "fs";
import { rebuildAllNoteLinks } from "./link-index-service";
import { syncUnmatchedNotes } from "./vault-sync-unmatched";
import {
  assertSafeSyncDirectory,
  getVaultSyncConfig,
  saveVaultSyncConfig,
  type VaultFolderSyncResult,
} from "./vault-sync-helpers";
import { prepareSyncFolders } from "./prepareSyncFolders";
import { prepareSyncWrites } from "./prepareSyncWrites";
import { executeSyncWrites } from "./executeSyncWrites";
import { createSyncCounters, processDiskNoteItem } from "./vault-sync-serviceHelpers";

export { assertSafeSyncDirectory, getVaultSyncConfig, type VaultFolderSyncResult };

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
  const writes = prepareSyncWrites({
    dir,
    dryRun,
    stamp: state.stamp,
    diskByRelLower: state.diskByRelLower,
    noteByRelPath: state.noteByRelPath,
  });
  const counters = createSyncCounters();

  const syncTx = state.sqlite.transaction(() => {
    const loopCtx = { state, writes, dryRun, counters };
    for (const diskItem of writes.orderedDiskItems) {
      processDiskNoteItem(loopCtx, diskItem);
    }

    const unmatched = syncUnmatchedNotes(
      state,
      writes,
      dryRun,
      counters.handledNoteIds,
      counters.nextEntries
    );
    counters.deletedInDb = unmatched.deletedInDb;
    counters.pushedCreated = unmatched.pushedCreated;

    if (counters.dbMutated || (!dryRun && counters.deletedInDb > 0)) {
      rebuildAllNoteLinks();
    }
  });

  syncTx();

  executeSyncWrites({
    dryRun,
    dir,
    pendingFsOps: writes.pendingFsOps,
    now: state.now,
    nextEntries: counters.nextEntries,
  });

  return {
    directory: dir,
    dryRun,
    pushedCreated: counters.pushedCreated,
    pushedUpdated: counters.pushedUpdated,
    pulledCreated: counters.pulledCreated,
    pulledUpdated: counters.pulledUpdated,
    trashedOnDisk: counters.trashedOnDisk,
    deletedInDb: counters.deletedInDb,
    unchanged: counters.unchanged,
    truncated: state.diskScanTruncated,
    trashedFiles: counters.trashedFiles,
    conflicts: counters.conflicts,
    lastSyncedAt: state.now,
  };
}
