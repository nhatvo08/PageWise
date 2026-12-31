import fs from "node:fs";
import path from "node:path";
import { ApiError } from "@/shared/api/route-handler";

// Resolve existing symlinks before checking the boundary, even for a future directory.
export function resolveThroughExistingAncestor(
  targetPath: string,
  purpose: "bundle" | "sync",
  depth = 0
): string {
  if (depth > 32) {
    throw new ApiError(400, `Symlink loop detected in ${purpose} directory path`);
  }
  const resolved = path.resolve(targetPath);
  const missing: string[] = [];
  let cursor = resolved;

  while (true) {
    let stat: fs.Stats | null = null;
    try {
      stat = fs.lstatSync(cursor);
    } catch {
      stat = null;
    }

    if (stat) {
      if (stat.isSymbolicLink()) {
        const rawTarget = fs.readlinkSync(cursor);
        const nextBase = path.isAbsolute(rawTarget)
          ? rawTarget
          : path.resolve(path.dirname(cursor), rawTarget);
        const realTarget = resolveThroughExistingAncestor(nextBase, purpose, depth + 1);
        return missing.length > 0
          ? path.join(realTarget, ...missing)
          : realTarget;
      }
      const realBase = fs.realpathSync(cursor);
      return missing.length > 0 ? path.join(realBase, ...missing) : realBase;
    }

    const parent = path.dirname(cursor);
    if (parent === cursor) {
      return missing.length > 0 ? path.join(cursor, ...missing) : cursor;
    }
    missing.unshift(path.basename(cursor));
    cursor = parent;
  }
}

export function isInsideDirectory(candidate: string, rootDir: string): boolean {
  const rel = path.relative(rootDir, candidate);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}
