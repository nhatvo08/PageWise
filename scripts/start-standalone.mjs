import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";

const rootDir = process.cwd();
const nextBin = path.join(rootDir, "node_modules", "next", "dist", "bin", "next");
const nextDir = path.join(rootDir, ".next");
const buildIdPath = path.join(nextDir, "BUILD_ID");
const stampPath = path.join(nextDir, ".pagewise-build-stamp.json");

const args = new Set(process.argv.slice(2));
const forceRebuild = args.has("--rebuild") || args.has("-r");
const skipBuild = args.has("--no-build");
const shouldOpen =
  args.has("--open") || args.has("-o") || process.env.PAGEWISE_OPEN === "1";

const hostname = process.env.PAGEWISE_HOST || "127.0.0.1";
const port = Number(process.env.PORT || "3000");
const probeHost = hostname === "0.0.0.0" ? "127.0.0.1" : hostname;
const displayHost =
  hostname === "0.0.0.0" || hostname === "127.0.0.1" ? "localhost" : hostname;
const appUrl = `http://${displayHost}:${port}`;

const WATCHED_DIRS = ["src", "public", "drizzle"];
const WATCHED_FILES = [
  "scripts/run-next.mjs",
  "scripts/verify-traces.mjs",
  "package.json",
  "next.config.ts",
  "tsconfig.json",
  "postcss.config.mjs",
];
const IGNORED_FILES = new Set(["public/pdf.worker.min.mjs"]);

function ensurePdfWorker() {
  const workerSrc = path.join(
    rootDir,
    "node_modules",
    "pdfjs-dist",
    "build",
    "pdf.worker.min.mjs"
  );
  const workerDest = path.join(rootDir, "public", "pdf.worker.min.mjs");
  if (fs.existsSync(workerSrc) && !fs.existsSync(workerDest)) {
    fs.mkdirSync(path.dirname(workerDest), { recursive: true });
    fs.copyFileSync(workerSrc, workerDest);
  }
}

function collectFiles(relDir, out) {
  const absDir = path.join(rootDir, relDir);
  if (!fs.existsSync(absDir)) return;

  const entries = fs.readdirSync(absDir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const relPath = `${relDir}/${entry.name}`;
    if (IGNORED_FILES.has(relPath)) continue;

    if (entry.isDirectory()) {
      collectFiles(relPath, out);
    } else if (entry.isFile()) {
      out.push(relPath);
    }
  }
}

function computeSourceFingerprint() {
  const files = [];
  for (const dir of WATCHED_DIRS) {
    collectFiles(dir, files);
  }
  for (const file of WATCHED_FILES) {
    if (fs.existsSync(path.join(rootDir, file))) {
      files.push(file);
    }
  }
  files.sort();

  const hash = crypto.createHash("sha256");
  hash.update(`node:${process.version}\n`);

  let maxMtimeMs = 0;
  for (const relPath of files) {
    const stat = fs.statSync(path.join(rootDir, relPath));
    const mtimeMs = Math.trunc(stat.mtimeMs);
    if (mtimeMs > maxMtimeMs) maxMtimeMs = mtimeMs;
    hash.update(`${relPath}:${stat.size}:${mtimeMs}\n`);
  }

  return {
    fingerprint: hash.digest("hex"),
    maxMtimeMs,
  };
}

function readStamp() {
  if (!fs.existsSync(stampPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(stampPath, "utf8"));
  } catch {
    return null;
  }
}

function writeStamp(fingerprint) {
  fs.mkdirSync(nextDir, { recursive: true });
  fs.writeFileSync(
    stampPath,
    JSON.stringify(
      {
        fingerprint,
        builtAt: new Date().toISOString(),
        nodeVersion: process.version,
      },
      null,
      2
    ),
    "utf8"
  );
}

function runBuild() {
  const res = spawnSync(
    process.execPath,
    [path.join(rootDir, "scripts", "run-next.mjs"), "build"],
    {
      cwd: rootDir,
      stdio: "inherit",
    }
  );
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

function isPortListening(host, targetPort) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port: targetPort });
    socket.setTimeout(500);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("timeout", () => {
      socket.destroy();
      resolve(false);
    });
    socket.once("error", () => {
      socket.destroy();
      resolve(false);
    });
  });
}

function isPageWiseResponding(host, targetPort) {
  return new Promise((resolve) => {
    const req = http.get(
      {
        host,
        port: targetPort,
        path: "/api/health",
        timeout: 1500,
      },
      (res) => {
        res.resume();
        const wwwAuth = String(res.headers["www-authenticate"] || "");
        resolve(
          (res.statusCode === 200 && res.headers["content-type"]?.includes("application/json")) ||
            (res.statusCode === 401 && wwwAuth.includes('realm="PageWise"'))
        );
      }
    );
    req.once("timeout", () => {
      req.destroy();
      resolve(false);
    });
    req.once("error", () => {
      resolve(false);
    });
  });
}

function openBrowser(url) {
  if (process.platform === "win32") {
    spawn("cmd", ["/c", "start", "", url], {
      detached: true,
      stdio: "ignore",
    }).unref();
  } else if (process.platform === "darwin") {
    spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
  } else {
    spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
  }
}

async function waitForReadyAndOpen() {
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 250));
    if (await isPortListening(probeHost, port)) {
      openBrowser(appUrl);
      return;
    }
  }
}

async function main() {
  if (!fs.existsSync(nextBin)) {
    console.error(
      "[pagewise] Next.js binary not found. Run `pnpm install` or `npm install` first."
    );
    process.exit(1);
  }

  // 1. Check if port is already occupied before doing any work
  if (await isPortListening(probeHost, port)) {
    const isSelf = await isPageWiseResponding(probeHost, port);
    if (isSelf) {
      console.log(`[pagewise] Already running at ${appUrl}`);
      if (shouldOpen) openBrowser(appUrl);
      process.exit(0);
    }
    console.error(
      `[pagewise] Port ${port} is already in use by another process. Stop it or run with a different port (e.g. PORT=${port + 1}).`
    );
    process.exit(1);
  }

  ensurePdfWorker();

  // 2. Smart build check: rebuild ONLY when missing, forced, or source files changed
  const { fingerprint, maxMtimeMs } = computeSourceFingerprint();
  const hasBuild = fs.existsSync(buildIdPath);
  const stamp = readStamp();

  let needsBuild = false;
  let buildReason = "";

  if (forceRebuild) {
    needsBuild = true;
    buildReason = "Rebuild requested";
  } else if (!hasBuild) {
    if (skipBuild) {
      console.error(
        "[pagewise] Production build not found. Remove `--no-build` or run `npm run build` first."
      );
      process.exit(1);
    }
    needsBuild = true;
    buildReason = "First run (no production build yet)";
  } else if (!skipBuild) {
    if (stamp && stamp.fingerprint === fingerprint) {
      needsBuild = false;
    } else if (!stamp) {
      // Honor a fresh manual `build` run without forcing a duplicate build
      const buildMtimeMs = fs.statSync(buildIdPath).mtimeMs;
      if (buildMtimeMs >= maxMtimeMs) {
        needsBuild = false;
        writeStamp(fingerprint);
      } else {
        needsBuild = true;
        buildReason = "Source changes detected";
      }
    } else {
      needsBuild = true;
      buildReason = "Source changes detected";
    }
  }

  if (needsBuild) {
    console.log(`[pagewise] ${buildReason} — building production bundle...`);
    runBuild();
    writeStamp(fingerprint);
  }

  const dataDir = path.resolve(
    rootDir,
    process.env.PAGEWISE_DATA_DIR || "data"
  );

  const env = {
    ...process.env,
    NODE_ENV: "production",
    PAGEWISE_DATA_DIR: dataDir,
    PAGEWISE_HOST: hostname,
    HOSTNAME: hostname,
    PORT: String(port),
  };

  console.log(`[pagewise] Starting at ${appUrl}`);
  console.log(`[pagewise] Data directory: ${dataDir}`);

  const child = spawn(
    process.execPath,
    [nextBin, "start", "-H", hostname, "-p", String(port)],
    {
      cwd: rootDir,
      env,
      stdio: "inherit",
    }
  );

  if (shouldOpen) {
    void waitForReadyAndOpen();
  }

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
      if (!child.killed) {
        child.kill(signal);
      }
    });
  }

  child.on("exit", (code) => {
    process.exit(code ?? 0);
  });
}

main().catch((err) => {
  console.error("[pagewise] Failed to start:", err);
  process.exit(1);
});
