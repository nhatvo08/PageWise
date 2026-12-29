import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getDb, schema } from "@/db";
import {
  assertSafeBundleDirectory,
  resolveSafeBundleRelPath,
  sha256Buffer,
} from "./bundle-path";
import { computeBundleAggregateChecksum } from "./bundle-exporter";
import { pwkbManifestSchema, type BundleVerifyResult } from "./schemas";

function listAllBundleFiles(rootDir: string, relPrefix = ""): string[] {
  const out: string[] = [];
  const current = relPrefix ? path.join(rootDir, relPrefix) : rootDir;
  for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
    const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      out.push(...listAllBundleFiles(rootDir, rel));
    } else if (entry.isFile()) {
      out.push(rel);
    }
  }
  return out;
}

/**
 * Verifies a `pwkb-v1` Open Knowledge Bundle directory read-only by checking
 * manifest schema, per-file SHA-256 checksums, missing/unexpected files, and
 * the aggregate `bundleChecksumSha256`.
 */
export function verifyOpenKnowledgeBundle(rawDir: string): BundleVerifyResult {
  const bundleDir = assertSafeBundleDirectory(rawDir);
  const db = getDb();
  const now = Date.now();

  const recordVerify = (
    status: "ok" | "failed",
    checksum: string,
    counts: Record<string, number>,
    errorMessage = ""
  ) => {
    db.insert(schema.sovereigntyExports)
      .values({
        id: `sov_ver_${crypto.randomUUID().slice(0, 12)}`,
        formatVersion: "pwkb-v1",
        targetDir: bundleDir,
        mode: "verify",
        itemCountsJson: JSON.stringify(counts),
        checksumSha256: checksum,
        status,
        errorMessage,
        createdAt: now,
      })
      .run();
  };

  if (!fs.existsSync(bundleDir) || !fs.statSync(bundleDir).isDirectory()) {
    const err = "Bundle directory does not exist";
    recordVerify("failed", "", {}, err);
    return {
      action: "verify",
      bundleDir,
      valid: false,
      manifest: null,
      checkedFiles: 0,
      missingFiles: ["manifest.json"],
      corruptedFiles: [],
      unexpectedFiles: [],
      checksumMismatch: false,
      error: err,
    };
  }

  const manifestPath = resolveSafeBundleRelPath(bundleDir, "manifest.json");
  if (!fs.existsSync(manifestPath)) {
    const err = "manifest.json not found in bundle directory";
    recordVerify("failed", "", {}, err);
    return {
      action: "verify",
      bundleDir,
      valid: false,
      manifest: null,
      checkedFiles: 0,
      missingFiles: ["manifest.json"],
      corruptedFiles: [],
      unexpectedFiles: [],
      checksumMismatch: false,
      error: err,
    };
  }

  let parsedManifest;
  try {
    const raw = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as unknown;
    parsedManifest = pwkbManifestSchema.parse(raw);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Invalid manifest.json";
    recordVerify("failed", "", {}, message);
    return {
      action: "verify",
      bundleDir,
      valid: false,
      manifest: null,
      checkedFiles: 0,
      missingFiles: [],
      corruptedFiles: ["manifest.json"],
      unexpectedFiles: [],
      checksumMismatch: true,
      error: message,
    };
  }

  const missingFiles: string[] = [];
  const corruptedFiles: string[] = [];
  let checkedFiles = 0;

  for (const [relPath, expectedHash] of Object.entries(
    parsedManifest.fileChecksums
  )) {
    let abs: string;
    try {
      abs = resolveSafeBundleRelPath(bundleDir, relPath);
    } catch {
      corruptedFiles.push(relPath);
      continue;
    }
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
      missingFiles.push(relPath);
      continue;
    }
    checkedFiles += 1;
    const actualHash = sha256Buffer(fs.readFileSync(abs));
    if (actualHash !== expectedHash) {
      corruptedFiles.push(relPath);
    }
  }

  const expectedAggregate = computeBundleAggregateChecksum(
    parsedManifest.fileChecksums
  );
  const checksumMismatch =
    expectedAggregate !== parsedManifest.bundleChecksumSha256;

  const expectedSet = new Set([
    "manifest.json",
    ...Object.keys(parsedManifest.fileChecksums),
  ]);
  const actualFiles = listAllBundleFiles(bundleDir);
  const unexpectedFiles = actualFiles.filter((rel) => !expectedSet.has(rel));

  const valid =
    missingFiles.length === 0 &&
    corruptedFiles.length === 0 &&
    !checksumMismatch;

  recordVerify(
    valid ? "ok" : "failed",
    parsedManifest.bundleChecksumSha256,
    parsedManifest.itemCounts,
    valid
      ? ""
      : `missing=${missingFiles.length}, corrupted=${corruptedFiles.length}, mismatch=${checksumMismatch}`
  );

  return {
    action: "verify",
    bundleDir,
    valid,
    manifest: parsedManifest,
    checkedFiles,
    missingFiles,
    corruptedFiles,
    unexpectedFiles,
    checksumMismatch,
  };
}
