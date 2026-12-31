import fs from "fs";
import os from "os";
import path from "path";
import { ApiError } from "@/shared/api/route-handler";
import {
  assertPathWithinVault,
  assertSafeSyncDirectory,
  sanitizeSegment,
} from "./vault-sync-helpers";

// Indirection prevents Next.js webpack/@vercel/nft from statically tracing the
// developer's OS home directory during `next build` on Windows.
const readDirRuntime = (dir: string) => fs["readdirSync"](dir, { withFileTypes: true });
const existsRuntime = (p: string) => fs["existsSync"](p);
const statRuntime = (p: string) => fs["statSync"](p);
const realpathRuntime = (p: string) => fs["realpathSync"](p);
const mkdirRuntime = (p: string) => fs["mkdirSync"](p, { recursive: true });
const getHomeDirRuntime = (): string => {
  const fn = os["homedir"];
  return typeof fn === "function" ? fn.call(os) : process.env.USERPROFILE || process.env.HOME || path.sep;
};

export interface LocalDirEntry {
  name: string;
  path: string;
  hasObsidian: boolean;
  mdCount: number;
}

export interface LocalDirBrowseResult {
  currentPath: string;
  parentPath: string | null;
  homePath: string;
  roots: string[];
  directories: LocalDirEntry[];
}

const PROTECTED_LOWER_NAMES = new Set([
  "$recycle.bin",
  "system volume information",
  "windows",
  "program files",
  "program files (x86)",
  "programdata",
  "recovery",
  "perflogs",
  "node_modules",
]);

function detectDriveRoots(): string[] {
  if (process.platform !== "win32") {
    const home = getHomeDirRuntime();
    return ["/", home].filter((v, idx, arr) => arr.indexOf(v) === idx);
  }
  const drives: string[] = [];
  for (let code = 65; code <= 90; code++) {
    const drive = `${String.fromCharCode(code)}:\\`;
    try {
      if (existsRuntime(drive)) drives.push(drive);
    } catch {
      // ignore inaccessible drives
    }
  }
  return drives;
}

function isProtectedPath(absPath: string): boolean {
  const lower = absPath.toLowerCase().replace(/\\/g, "/");
  const blocked = [
    "/etc",
    "/usr",
    "/bin",
    "/sbin",
    "/boot",
    "/proc",
    "/sys",
    "/dev",
    "/var",
    "/root",
    "/lib",
    "/lib64",
    "/run",
    "c:/windows",
    "c:/program files",
    "c:/program files (x86)",
    "c:/programdata",
    "c:/system volume information",
    "c:/$recycle.bin",
  ];
  return blocked.some((root) => lower === root || lower.startsWith(`${root}/`));
}

function countQuickMdAndObsidian(dirPath: string): { hasObsidian: boolean; mdCount: number } {
  let hasObsidian = false;
  let mdCount = 0;
  try {
    const entries = readDirRuntime(dirPath);
    for (const e of entries) {
      if (e.name === ".obsidian" && e.isDirectory()) hasObsidian = true;
      else if (e.isFile() && /\.md$/i.test(e.name)) mdCount++;
      if (mdCount >= 50 && hasObsidian) break;
    }
  } catch {
    // permission denied or transient error
  }
  return { hasObsidian, mdCount };
}

export function browseLocalDirectories(rawPath?: string): LocalDirBrowseResult {
  const homePath = path.resolve(getHomeDirRuntime());
  const roots = detectDriveRoots();
  const target = rawPath && rawPath.trim() ? path.resolve(rawPath.trim()) : homePath;

  if (!path.isAbsolute(target)) {
    throw new ApiError(400, "Directory path must be absolute");
  }
  if (isProtectedPath(target)) {
    throw new ApiError(400, "Refusing to browse a protected OS directory");
  }
  if (!existsRuntime(target) || !statRuntime(target).isDirectory()) {
    throw new ApiError(404, "Directory does not exist");
  }

  const parsedRoot = path.parse(target).root;
  const parentPath = target === parsedRoot ? null : path.dirname(target);
  const directories: LocalDirEntry[] = [];

  let entries: fs.Dirent[] = [];
  try {
    entries = readDirRuntime(target);
  } catch {
    throw new ApiError(403, "Permission denied reading directory");
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (entry.name.startsWith(".")) continue;
    if (PROTECTED_LOWER_NAMES.has(entry.name.toLowerCase())) continue;
    const childPath = path.join(target, entry.name);
    if (isProtectedPath(childPath)) continue;
    const meta = countQuickMdAndObsidian(childPath);
    directories.push({
      name: entry.name,
      path: childPath,
      hasObsidian: meta.hasObsidian,
      mdCount: meta.mdCount,
    });
    if (directories.length >= 250) break;
  }

  directories.sort((a, b) => a.name.localeCompare(b.name));
  return {
    currentPath: target,
    parentPath,
    homePath,
    roots,
    directories,
  };
}

export function createLocalSyncSubfolder(
  parentRaw: string,
  folderName: string
): { path: string; name: string } {
  const safeParent = assertSafeSyncDirectory(parentRaw);
  const cleanName = sanitizeSegment(folderName, "");
  if (!cleanName || cleanName.startsWith(".")) {
    throw new ApiError(400, "Invalid folder name");
  }
  if (!existsRuntime(safeParent)) {
    throw new ApiError(404, "Parent directory does not exist");
  }
  const realParent = realpathRuntime(safeParent);
  const target = path.join(realParent, cleanName);
  assertPathWithinVault(target, realParent);
  mkdirRuntime(target);
  return { path: target, name: cleanName };
}
