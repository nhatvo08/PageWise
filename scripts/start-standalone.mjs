import {
  computeBuildResources,
  ensureDependencies,
  resolveDataDir,
  syncPdfWorker,
} from "./local-runtime.mjs";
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

const rawArgs = process.argv.slice(2);
const args = new Set(rawArgs);
const forceRebuild = args.has("--rebuild") || args.has("-r");
const skipBuild = args.has("--no-build");
const shouldOpen =
  args.has("--open") || args.has("-o") || process.env.PAGEWISE_OPEN === "1";

function parseExplicitPort(argv) {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--port" || arg === "-p") {
      return argv[i + 1] ?? "";
    }
    if (arg.startsWith("--port=")) {
      return arg.slice("--port=".length);
    }
  }
  return "";
}

const explicitPortArg = parseExplicitPort(rawArgs);
const hasExplicitPort = Boolean(explicitPortArg || process.env.PORT?.trim());
const requestedPort = Number(explicitPortArg || process.env.PORT || "3000");
const hostname = process.env.PAGEWISE_HOST || "127.0.0.1";
const probeHost = hostname === "0.0.0.0" ? "127.0.0.1" : hostname;
const displayHost =
  hostname === "0.0.0.0" || hostname === "127.0.0.1" ? "localhost" : hostname;

const WATCHED_DIRS = ["src", "public", "drizzle"];
const WATCHED_FILES = [
  "scripts/run-next.mjs",
  "scripts/local-runtime.mjs",
  "package-lock.json",
  "scripts/verify-traces.mjs",
  "package.json",
  "next.config.ts",
  "tsconfig.json",
  "postcss.config.mjs",
];
const IGNORED_FILES = new Set(["public/pdf.worker.min.mjs"]);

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
  hash.update(`node:${process.version}:${process.platform}:${process.arch}\n`);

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
  const resources = computeBuildResources();
  console.log(
    `[pagewise] Build resources: ${resources.cpus} worker(s), heap limit ${resources.maxOldSpaceMb} MB (system RAM: ${resources.ramGb} GB)`
  );
  const res = spawnSync(
    process.execPath,
    [path.join(rootDir, "scripts", "run-next.mjs"), "build"],
    {
      cwd: rootDir,
      stdio: "inherit",
      env: {
        ...process.env,
        PAGEWISE_BUILD_CPUS: String(resources.cpus),
        NODE_OPTIONS: resources.nodeOptions,
      },
    }
  );
  if (res.status !== 0) {
    console.error(
      "[pagewise] Production build failed. Run `npm run doctor` to diagnose environment issues, or retry with `PAGEWISE_BUILD_CPUS=1 npm start -- --rebuild`.\n" +
        "[pagewise] Build thất bại. Hãy chạy `npm run doctor` để kiểm tra lỗi môi trường, hoặc thử lại với `PAGEWISE_BUILD_CPUS=1 npm start -- --rebuild`."
    );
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

async function resolvePort(initialPort, allowFallback) {
  if (!(await isPortListening(probeHost, initialPort))) {
    return { port: initialPort, alreadyRunning: false };
  }
  if (await isPageWiseResponding(probeHost, initialPort)) {
    return { port: initialPort, alreadyRunning: true };
  }
  if (!allowFallback) {
    console.error(
      `[pagewise] Port ${initialPort} is already in use by another process. Stop it or run with a different port (e.g. PORT=${initialPort + 1}).\n` +
        `[pagewise] Cổng ${initialPort} đang được ứng dụng khác sử dụng. Hãy tắt ứng dụng đó hoặc chọn cổng khác (vd: PORT=${initialPort + 1}).`
    );
    process.exit(1);
  }

  for (let candidate = initialPort + 1; candidate <= Math.min(65535, initialPort + 20); candidate++) {
    if (!(await isPortListening(probeHost, candidate))) {
      console.log(
        `[pagewise] Port ${initialPort} is in use by another app — automatically switching to port ${candidate}.\n` +
          `[pagewise] Cổng ${initialPort} đang bận — tự động chuyển sang cổng ${candidate}.`
      );
      return { port: candidate, alreadyRunning: false };
    }
  }

  console.error(
    `[pagewise] Ports ${initialPort}-${initialPort + 20} are all busy. Free a port or specify PORT=<number>.`
  );
  process.exit(1);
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

async function waitForReadyAndOpen(targetPort, appUrl) {
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 250));
    if (await isPageWiseResponding(probeHost, targetPort)) {
      openBrowser(appUrl);
      return;
    }
  }
}

async function main() {
  if (!Number.isInteger(requestedPort) || requestedPort < 1 || requestedPort > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535.");
  }

  // 1. Check if port is already occupied before doing any work
  const { port, alreadyRunning } = await resolvePort(requestedPort, !hasExplicitPort);
  const appUrl = `http://${displayHost}:${port}`;

  if (alreadyRunning) {
    console.log(`[pagewise] Already running at ${appUrl}`);
    if (shouldOpen) openBrowser(appUrl);
    process.exit(0);
  }

  ensureDependencies({ rootDir });
  syncPdfWorker(rootDir);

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

  const dataDir = resolveDataDir(rootDir, process.env.PAGEWISE_DATA_DIR);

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
    void waitForReadyAndOpen(port, appUrl);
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
  console.error("[pagewise] Failed to start:", err instanceof Error ? err.message : err);
  console.error("[pagewise] Run `npm run doctor` to inspect your environment.");
  process.exit(1);
});
