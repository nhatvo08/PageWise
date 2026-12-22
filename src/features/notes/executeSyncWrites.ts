import fs from "fs";
import path from "path";
import { ApiError } from "@/shared/api/route-handler";
import {
  assertPathWithinVault, isPathInsideDir, SYNC_MANIFEST_FILE, type SyncManifest,
  type SyncManifestEntry,
} from "./vault-sync-helpers";
import { prepareSyncWrites } from "./prepareSyncWrites";

interface ExecuteSyncWritesArgs {
  dryRun: boolean;
  dir: string;
  pendingFsOps: ReturnType<typeof prepareSyncWrites>["pendingFsOps"];
  now: number;
  nextEntries: Record<string, SyncManifestEntry>;
}

export function executeSyncWrites({ dryRun, dir, pendingFsOps, now, nextEntries }: ExecuteSyncWritesArgs) {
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
}
