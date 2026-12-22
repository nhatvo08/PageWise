import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const installStamp = "node_modules/.pagewise-install";

function dependencyFingerprint() {
  return createHash("sha256")
    .update(`${process.platform}:${process.arch}:${process.versions.modules}\n`)
    .update(fs.readFileSync("package-lock.json"))
    .digest("hex");
}

export function markInstalled() {
  fs.writeFileSync(installStamp, dependencyFingerprint());
}

export function ensureDependencies() {
  if (Number(process.versions.node.split(".")[0]) < 24) {
    throw new Error("PageWise requires Node.js 24 or newer.");
  }
  if (fs.existsSync(installStamp) &&
      fs.readFileSync(installStamp, "utf8") === dependencyFingerprint() &&
      fs.existsSync("node_modules/next/dist/bin/next") &&
      fs.existsSync("node_modules/typescript/bin/tsc")) return;

  // Use the npm CLI that invoked this script, including on Windows.
  const cli = process.env.npm_execpath;
  if (!cli || path.basename(cli) !== "npm-cli.js") {
    throw new Error("Run npm ci --include=dev, then npm start.");
  }
  console.log("[pagewise] Installing locked dependencies with npm ci...");
  const result = spawnSync(process.execPath, [
    cli, "ci", "--include=dev", "--no-audit", "--no-fund",
  ], { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error("Installation failed. Retry npm ci --include=dev.");
}

export function syncPdfWorker() {
  const source = "node_modules/pdfjs-dist/build/pdf.worker.min.mjs";
  const target = "public/pdf.worker.min.mjs";
  if (!fs.existsSync(target) || !fs.readFileSync(source).equals(fs.readFileSync(target))) {
    fs.mkdirSync("public", { recursive: true });
    fs.copyFileSync(source, target);
  }
}

// Older local releases kept a complete SQLite library per workspace.
// Reuse a single unambiguous library in place, including its .secret and uploads.
export function resolveDataDir(root, configured) {
  if (configured?.trim()) return path.resolve(root, configured.trim());
  const data = path.join(root, "data");
  const legacy = path.join(data, "workspaces");
  if (!fs.existsSync(legacy)) return data;
  const libraries = fs.readdirSync(legacy, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && /^[a-f0-9-]{36}$/i.test(entry.name))
    .map(entry => path.join(legacy, entry.name))
    .filter(dir => fs.existsSync(path.join(dir, "pagewise.db")));
  if (libraries.length === 1 && !fs.existsSync(path.join(data, "pagewise.db"))) {
    return libraries[0];
  }
  if (libraries.length) {
    console.warn("[pagewise] Multiple library locations. Using ./data. To open a previous library, set PAGEWISE_DATA_DIR to its directory:\n" + libraries.join("\n"));
  }
  return data;
}
