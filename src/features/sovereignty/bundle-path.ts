import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getDataDir } from "@/db";
import { ApiError } from "@/shared/api/route-handler";

const PROTECTED_POSIX_ROOTS = [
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
  "/system",
  "/library",
  "/applications",
];

const PROTECTED_WINDOWS_SEGMENTS = [
  "/windows",
  "/program files",
  "/program files (x86)",
  "/programdata",
];

function resolveThroughExistingAncestor(targetPath: string, depth = 0): string {
  if (depth > 32) {
    throw new ApiError(400, "Symlink loop detected in bundle directory path");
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
        const realTarget = resolveThroughExistingAncestor(nextBase, depth + 1);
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

/**
 * Validates that a local Open Knowledge Bundle directory is an explicit,
 * non-UNC, non-root, non-OS-system path and does not collide with live
 * `PAGEWISE_DATA_DIR` storage.
 */
export function assertSafeBundleDirectory(rawDir: string): string {
  const trimmed = rawDir.trim();
  if (!trimmed) {
    throw new ApiError(400, "Bundle directory path is required");
  }
  if (/[\x00-\x1f]/.test(trimmed)) {
    throw new ApiError(400, "Bundle directory path contains invalid characters");
  }
  const normalizedSlash = trimmed.replace(/\\/g, "/");
  if (normalizedSlash.startsWith("//")) {
    throw new ApiError(400, "Network/UNC bundle paths are not allowed");
  }
  if (!path.isAbsolute(trimmed)) {
    throw new ApiError(400, "Bundle directory must be an absolute path");
  }

  const resolved = path.resolve(trimmed);
  if (resolved === path.parse(resolved).root) {
    throw new ApiError(400, "Cannot use filesystem root as bundle directory");
  }

  const real = resolveThroughExistingAncestor(resolved);
  if (real === path.parse(real).root) {
    throw new ApiError(400, "Cannot use filesystem root as bundle directory");
  }

  const lower = real.toLowerCase().replace(/\\/g, "/");
  for (const root of PROTECTED_POSIX_ROOTS) {
    if (lower === root || lower.startsWith(`${root}/`)) {
      throw new ApiError(400, "Cannot use protected OS directory for bundles");
    }
  }
  const winSuffix = lower.replace(/^[a-z]:/, "");
  for (const seg of PROTECTED_WINDOWS_SEGMENTS) {
    if (winSuffix === seg || winSuffix.startsWith(`${seg}/`)) {
      throw new ApiError(400, "Cannot use protected OS directory for bundles");
    }
  }

  const realDataDir = resolveThroughExistingAncestor(getDataDir());
  if (isInsideDirectory(real, realDataDir) || isInsideDirectory(realDataDir, real)) {
    throw new ApiError(
      400,
      "Bundle directory must be outside PAGEWISE_DATA_DIR"
    );
  }

  return real;
}

export function resolveSafeBundleRelPath(
  bundleRoot: string,
  posixRelPath: string
): string {
  const clean = posixRelPath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!clean || clean.includes("..") || /[\x00-\x1f]/.test(clean)) {
    throw new ApiError(400, `Unsafe bundle relative path: ${posixRelPath}`);
  }
  const segments = clean.split("/");
  if (
    segments.some(
      (s) =>
        !s ||
        s === "." ||
        s === ".." ||
        /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s)
    )
  ) {
    throw new ApiError(400, `Invalid bundle path segment: ${posixRelPath}`);
  }
  const abs = path.resolve(bundleRoot, ...segments);
  if (!isInsideDirectory(abs, bundleRoot)) {
    throw new ApiError(400, "Bundle file escapes bundle root directory");
  }
  return abs;
}

export function sanitizeBundleSegment(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+|\.+$/g, "");
  const limited = (cleaned || fallback).slice(0, 90);
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(limited)) {
    return `${fallback}_${limited}`;
  }
  return limited;
}

export function sha256Buffer(data: Buffer): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

export function sha256Text(text: string): string {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}
