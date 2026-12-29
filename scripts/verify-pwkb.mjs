#!/usr/bin/env node
/**
 * Standalone Zero-Dependency 20-Year Integrity Verifier for PageWise Open Knowledge Bundles (pwkb-v1).
 *
 * Designed to run with plain Node.js ONLY (no npm packages, no PageWise runtime,
 * no SQLite required) so users can verify their exported knowledge archive decades later.
 *
 * Usage: node scripts/verify-pwkb.mjs <path-to-pwkb-directory>
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

function sha256Buffer(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function sha256Text(text) {
  return crypto.createHash("sha256").update(text, "utf8").digest("hex");
}

function main() {
  const targetArg = process.argv[2];
  if (!targetArg) {
    console.error("Usage: node scripts/verify-pwkb.mjs <bundle-directory>");
    process.exit(2);
  }

  const bundleDir = path.resolve(targetArg);
  const manifestPath = path.join(bundleDir, "manifest.json");
  if (!fs.existsSync(manifestPath)) {
    console.error(`FAIL: manifest.json not found in ${bundleDir}`);
    process.exit(1);
  }

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  } catch (err) {
    console.error(`FAIL: Invalid JSON in manifest.json: ${err.message}`);
    process.exit(1);
  }

  if (manifest.formatVersion !== "pwkb-v1" || !manifest.fileChecksums) {
    console.error(`FAIL: Unsupported formatVersion (${manifest.formatVersion})`);
    process.exit(1);
  }

  const missing = [];
  const corrupted = [];
  let checked = 0;

  for (const [relPath, expectedHash] of Object.entries(manifest.fileChecksums)) {
    const abs = path.resolve(bundleDir, ...relPath.split("/"));
    const relCheck = path.relative(bundleDir, abs);
    if (relCheck.startsWith("..") || path.isAbsolute(relCheck)) {
      corrupted.push(relPath);
      continue;
    }
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
      missing.push(relPath);
      continue;
    }
    checked += 1;
    const actualHash = sha256Buffer(fs.readFileSync(abs));
    if (actualHash !== expectedHash) {
      corrupted.push(relPath);
    }
  }

  const aggregateLines = Object.keys(manifest.fileChecksums)
    .sort()
    .map((rel) => `${rel}:${manifest.fileChecksums[rel]}`);
  const expectedAggregate = sha256Text(aggregateLines.join("\n"));
  const aggregateOk = expectedAggregate === manifest.bundleChecksumSha256;

  if (missing.length > 0 || corrupted.length > 0 || !aggregateOk) {
    console.error("FAIL: pwkb-v1 integrity verification failed.");
    if (missing.length > 0) console.error("  Missing files:", missing.join(", "));
    if (corrupted.length > 0) console.error("  Corrupted files:", corrupted.join(", "));
    if (!aggregateOk) console.error("  Aggregate bundleChecksumSha256 mismatch!");
    process.exit(1);
  }

  console.log(
    `OK: pwkb-v1 bundle verified (${checked} files checked, exportedAt=${manifest.exportedAt}, checksum=${manifest.bundleChecksumSha256.slice(0, 16)}...)`
  );
}

main();
