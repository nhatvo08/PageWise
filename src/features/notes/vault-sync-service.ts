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
import {
  syncVaultAttachmentsWithFolder,
  syncVaultCanvasesWithFolder,
} from "./vault-sync-extras";

export { assertSafeSyncDirectory, getVaultSyncConfig, type VaultFolderSyncResult };

export function syncVaultWithLocalFolder(
  rawDir: string,
  options?: {
    dryRun?: boolean;
    maxFiles?: number;
    mode?: "two_way" | "push_only" | "pull_only";
    includeAttachments?: boolean;
    includeCanvases?: boolean;
  }
): VaultFolderSyncResult {
  const dir = assertSafeSyncDirectory(rawDir);
  const dryRun = Boolean(options?.dryRun);
  const mode = options?.mode ?? "two_way";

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
    const loopCtx = { state, writes, dryRun, mode, counters };
    for (const diskItem of writes.orderedDiskItems) {
      processDiskNoteItem(loopCtx, diskItem);
    }

    const unmatched = syncUnmatchedNotes(
      state,
      writes,
      dryRun,
      counters.handledNoteIds,
      counters.nextEntries,
      mode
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

  const attStats = options?.includeAttachments
    ? syncVaultAttachmentsWithFolder(dir, dryRun, mode)
    : { attachmentsPushed: 0, attachmentsPulled: 0 };

  const canvasStats = options?.includeCanvases
    ? syncVaultCanvasesWithFolder(
        dir,
        dryRun,
        mode,
        state.folderPathById,
        state.ensureFolderChain
      )
    : { canvasesPushed: 0, canvasesPulled: 0 };

  return {
    directory: dir,
    dryRun,
    mode,
    pushedCreated: counters.pushedCreated,
    pushedUpdated: counters.pushedUpdated,
    pulledCreated: counters.pulledCreated,
    pulledUpdated: counters.pulledUpdated,
    trashedOnDisk: counters.trashedOnDisk,
    deletedInDb: counters.deletedInDb,
    unchanged: counters.unchanged,
    attachmentsPushed: attStats.attachmentsPushed,
    attachmentsPulled: attStats.attachmentsPulled,
    canvasesPushed: canvasStats.canvasesPushed,
    canvasesPulled: canvasStats.canvasesPulled,
    truncated: state.diskScanTruncated,
    trashedFiles: counters.trashedFiles,
    conflicts: counters.conflicts,
    lastSyncedAt: state.now,
  };
}
