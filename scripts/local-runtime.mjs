import { createHash } from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

export const MIN_NODE_MAJOR = 24;
export const RECOMMENDED_NODE_LTS_MAJOR = 24;

const INSTALL_STAMP_REL = path.join("node_modules", ".pagewise-install");

export function checkNodeVersion(versionString = process.versions.node) {
  const cleaned = String(versionString || "").replace(/^v/i, "");
  const [majorRaw = "0", minorRaw = "0", patchRaw = "0"] = cleaned.split(".");
  const major = Number.parseInt(majorRaw, 10) || 0;
  const minor = Number.parseInt(minorRaw, 10) || 0;
  const patch = Number.parseInt(patchRaw, 10) || 0;
  const isOdd = major > 0 && major % 2 === 1;

  if (major < MIN_NODE_MAJOR) {
    return {
      ok: false,
      major,
      minor,
      patch,
      isOdd,
      version: cleaned,
      message:
        `PageWise requires Node.js ${MIN_NODE_MAJOR} LTS or newer (found v${cleaned}).\n` +
        `PageWise cần Node.js ${MIN_NODE_MAJOR} LTS trở lên (máy đang dùng v${cleaned}).\n` +
        `Tip / Gợi ý: Run start.bat (Windows) or ./start.sh (macOS/Linux) to auto-download portable Node 24 LTS, or install Node 24 LTS from https://nodejs.org/`,
    };
  }

  if (isOdd) {
    return {
      ok: true,
      major,
      minor,
      patch,
      isOdd: true,
      version: cleaned,
      message:
        `Node.js v${cleaned} is a non-LTS odd release. Native addons (better-sqlite3) may lack prebuilt binaries and fail without C++ build tools.\n` +
        `Node.js v${cleaned} là bản lẻ (không phải LTS), dễ thiếu binary dựng sẵn cho better-sqlite3. Khuyên dùng Node 24 LTS hoặc chạy start.bat / ./start.sh.`,
    };
  }

  return {
    ok: true,
    major,
    minor,
    patch,
    isOdd: false,
    version: cleaned,
    message: `Node.js v${cleaned} (LTS-compatible)`,
  };
}

/**
 * @param {Record<string, string | undefined>} [env]
 * @param {string} [execPath]
 * @param {NodeJS.Platform} [platform]
 */
export function resolveNpmInvocation(
  env = process.env,
  execPath = process.execPath,
  platform = process.platform
) {
  const npmExecPath = env?.npm_execpath;
  if (
    npmExecPath &&
    path.basename(npmExecPath).toLowerCase() === "npm-cli.js" &&
    fs.existsSync(npmExecPath)
  ) {
    return {
      command: execPath,
      argsPrefix: [npmExecPath],
      shell: false,
    };
  }

  const execDir = path.dirname(execPath);
  const bundledCandidates =
    platform === "win32"
      ? [path.join(execDir, "node_modules", "npm", "bin", "npm-cli.js")]
      : [
          path.resolve(execDir, "..", "lib", "node_modules", "npm", "bin", "npm-cli.js"),
          path.join(execDir, "node_modules", "npm", "bin", "npm-cli.js"),
        ];

  for (const candidate of bundledCandidates) {
    if (fs.existsSync(candidate)) {
      return {
        command: execPath,
        argsPrefix: [candidate],
        shell: false,
      };
    }
  }

  return {
    command: platform === "win32" ? "npm.cmd" : "npm",
    argsPrefix: [],
    shell: platform === "win32",
  };
}

/**
 * @param {{ totalMemBytes?: number; cpuCount?: number; env?: Record<string, string | undefined> }} [options]
 */
export function computeBuildResources({
  totalMemBytes = os.totalmem(),
  cpuCount = os.cpus()?.length || 2,
  env = process.env,
} = {}) {
  const ramGb = totalMemBytes / (1024 ** 3);
  const safeCores = Math.max(1, cpuCount);

  let defaultCpus;
  let defaultMaxOldSpaceMb;
  if (ramGb <= 6) {
    defaultCpus = 1;
    defaultMaxOldSpaceMb = 2048;
  } else if (ramGb <= 10) {
    defaultCpus = Math.min(2, Math.max(1, safeCores - 1));
    defaultMaxOldSpaceMb = 3072;
  } else if (ramGb <= 18) {
    defaultCpus = Math.min(3, Math.max(1, safeCores - 1));
    defaultMaxOldSpaceMb = 4096;
  } else {
    defaultCpus = Math.min(4, Math.max(1, safeCores - 1));
    defaultMaxOldSpaceMb = 6144;
  }

  const parsedEnvCpus = Number.parseInt(env?.PAGEWISE_BUILD_CPUS ?? "", 10);
  const cpus =
    Number.isInteger(parsedEnvCpus) && parsedEnvCpus >= 1
      ? Math.min(parsedEnvCpus, 8)
      : defaultCpus;

  const existingNodeOptions = String(env?.NODE_OPTIONS || "").trim();
  const hasHeapFlag = /--max-old-space-size(?:=|\s+)\d+/i.test(existingNodeOptions);
  const nodeOptions = hasHeapFlag
    ? existingNodeOptions
    : [existingNodeOptions, `--max-old-space-size=${defaultMaxOldSpaceMb}`]
        .filter(Boolean)
        .join(" ");

  return {
    cpus,
    maxOldSpaceMb: defaultMaxOldSpaceMb,
    nodeOptions,
    ramGb: Number(ramGb.toFixed(1)),
  };
}

export function dependencyFingerprint(rootDir = process.cwd()) {
  const lockfilePath = path.join(rootDir, "package-lock.json");
  const pkgPath = path.join(rootDir, "package.json");
  const sourceFile = fs.existsSync(lockfilePath) ? lockfilePath : pkgPath;

  return createHash("sha256")
    .update(`${process.platform}:${process.arch}:${process.versions.modules}\n`)
    .update(fs.existsSync(sourceFile) ? fs.readFileSync(sourceFile) : "")
    .digest("hex");
}

export function markInstalled(rootDir = process.cwd()) {
  const stampPath = path.join(rootDir, INSTALL_STAMP_REL);
  if (!fs.existsSync(path.dirname(stampPath))) return;
  fs.writeFileSync(stampPath, dependencyFingerprint(rootDir), "utf8");
}

export function checkBetterSqlite3(rootDir = process.cwd()) {
  try {
    const req = createRequire(path.join(rootDir, "package.json"));
    const Database = req("better-sqlite3");
    const db = new Database(":memory:");
    try {
      const row = db.prepare("SELECT 1 AS ok").get();
      if (!row || row.ok !== 1) {
        return { ok: false, error: "Unexpected SQLite self-test result." };
      }
    } finally {
      db.close();
    }
    return { ok: true, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: message };
  }
}

export function checkSqliteVec(rootDir = process.cwd()) {
  try {
    const req = createRequire(path.join(rootDir, "package.json"));
    const Database = req("better-sqlite3");
    const sqliteVec = req("sqlite-vec");
    const db = new Database(":memory:");
    try {
      sqliteVec.load(db);
      const row = db.prepare("SELECT vec_version() AS version").get();
      return { ok: true, version: row?.version || "unknown", error: null };
    } finally {
      db.close();
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, version: null, error: message };
  }
}

function sleepSync(ms) {
  const arr = new Int32Array(new SharedArrayBuffer(4));
  Atomics.wait(arr, 0, 0, ms);
}

function runNpmInstall(rootDir, useCi) {
  const npm = resolveNpmInvocation();
  const subcommand = useCi ? "ci" : "install";
  const args = [
    ...npm.argsPrefix,
    subcommand,
    "--include=dev",
    "--no-audit",
    "--no-fund",
  ];
  return spawnSync(npm.command, args, {
    cwd: rootDir,
    stdio: "inherit",
    shell: npm.shell,
    env: {
      ...process.env,
      npm_config_fetch_retries: process.env.npm_config_fetch_retries || "3",
      npm_config_fetch_retry_mintimeout:
        process.env.npm_config_fetch_retry_mintimeout || "5000",
    },
  });
}

export function ensureDependencies(options = {}) {
  const rootDir = options.rootDir || process.cwd();
  const nodeCheck = checkNodeVersion();
  if (!nodeCheck.ok) {
    throw new Error(nodeCheck.message);
  }
  if (nodeCheck.isOdd) {
    console.warn(`[pagewise] Warning: ${nodeCheck.message}`);
  }

  const stampPath = path.join(rootDir, INSTALL_STAMP_REL);
  const nextBin = path.join(rootDir, "node_modules", "next", "dist", "bin", "next");
  const tscBin = path.join(rootDir, "node_modules", "typescript", "bin", "tsc");

  const hasMatchingStamp =
    fs.existsSync(stampPath) &&
    fs.readFileSync(stampPath, "utf8").trim() === dependencyFingerprint(rootDir);

  if (hasMatchingStamp && fs.existsSync(nextBin) && fs.existsSync(tscBin)) {
    const sqliteCheck = checkBetterSqlite3(rootDir);
    if (sqliteCheck.ok) {
      return;
    }
    console.warn(
      `[pagewise] Native SQLite check failed (${sqliteCheck.error}). Reinstalling dependencies for Node ${process.version}...`
    );
  }

  const hasLockfile = fs.existsSync(path.join(rootDir, "package-lock.json"));
  const maxAttempts = options.maxAttempts ?? 2;
  let lastError = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const useCi = hasLockfile;
    console.log(
      `[pagewise] Installing dependencies with npm ${useCi ? "ci" : "install"}` +
        (attempt > 1 ? ` (retry ${attempt}/${maxAttempts})...` : "...")
    );
    const result = runNpmInstall(rootDir, useCi);
    if (!result.error && result.status === 0) {
      lastError = null;
      break;
    }
    lastError =
      result.error ||
      new Error(`npm ${useCi ? "ci" : "install"} exited with code ${result.status}`);
    if (attempt < maxAttempts) {
      console.warn(
        "[pagewise] Install failed (possible network flake or antivirus file lock). Retrying in 3s...\n" +
          "[pagewise] Cài đặt gặp lỗi tạm thời (mạng hoặc file đang bị khóa). Thử lại sau 3 giây..."
      );
      sleepSync(3000);
    }
  }

  if (lastError) {
    throw new Error(
      `Dependency installation failed: ${lastError.message}\n` +
        `Cài đặt thư viện thất bại. Hãy chạy \`npm run doctor\` để kiểm tra chi tiết, hoặc chạy lại \`start.bat\` (Windows) / \`./start.sh\` (macOS/Linux).`
    );
  }

  const postSqlite = checkBetterSqlite3(rootDir);
  if (!postSqlite.ok) {
    throw new Error(
      `Installed packages, but native module better-sqlite3 failed to load: ${postSqlite.error}\n` +
        `Đã cài gói nhưng module better-sqlite3 không thể tải (thường do Node bản lẻ hoặc thiếu C++ build tools).\n` +
        `Fix / Khắc phục: Run \`npm run doctor\` or use \`start.bat\` / \`./start.sh\` (uses Node 24 LTS with prebuilt binaries).`
    );
  }

  markInstalled(rootDir);
}

export function syncPdfWorker(rootDir = process.cwd()) {
  const source = path.join(rootDir, "node_modules", "pdfjs-dist", "build", "pdf.worker.min.mjs");
  const target = path.join(rootDir, "public", "pdf.worker.min.mjs");
  if (!fs.existsSync(source)) return false;
  if (!fs.existsSync(target) || !fs.readFileSync(source).equals(fs.readFileSync(target))) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
  }
  return true;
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
