import fs from "fs";
import path from "path";
import { sanitizeSegment, SYNC_TRASH_DIR } from "./vault-sync-helpers";

interface PrepareSyncWritesArgs {
  dir: string;
  dryRun: boolean;
  stamp: string;
  diskByRelLower: Map<string, { relPath: string; raw: string; hash: string; }>;
  noteByRelPath: Map<string, string>;
}

export function prepareSyncWrites({ dir, dryRun, stamp, diskByRelLower, noteByRelPath }: PrepareSyncWritesArgs) {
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

  return {
    orderedDiskItems, planTrashMove, chooseUniqueNoteRelPath, queueRenameFile,
    chooseConflictRelPath, queueWriteFile, pendingFsOps,
  };
}
