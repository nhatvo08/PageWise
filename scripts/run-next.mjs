import { verifyTraces } from "./verify-traces.mjs";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const mode = process.argv[2] || "dev";
const extraArgs = process.argv.slice(3);
const rootDir = process.cwd();

const nextBin = path.join(rootDir, "node_modules", "next", "dist", "bin", "next");
if (!fs.existsSync(nextBin)) {
  console.error(
    "[pagewise] Next.js binary not found. Run `pnpm install` or `npm install` first."
  );
  process.exit(1);
}

// Keep PDF.js worker synced in public/ if missing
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

const hostname = process.env.PAGEWISE_HOST || "127.0.0.1";
const port = process.env.PORT || "3000";

const env = {
  ...process.env,
};

let nextArgs;
switch (mode) {
  case "dev":
  case "dev-turbo":
    env.RAYON_NUM_THREADS = process.env.RAYON_NUM_THREADS || "4";
    nextArgs = ["dev", "--turbopack", "-H", hostname, "-p", port, ...extraArgs];
    break;
  case "dev-webpack":
    nextArgs = ["dev", "-H", hostname, "-p", port, ...extraArgs];
    break;
  case "build":
    if (env.VERCEL_ENV === "production" && env.PAGEWISE_MIGRATE_ON_BUILD === "1") {
      await import("./migrate-cloud.mjs");
    }
    nextArgs = ["build", ...extraArgs];
    break;
  default:
    console.error(`[pagewise] Unknown mode: ${mode}`);
    process.exit(1);
}

const child = spawn(process.execPath, [nextBin, ...nextArgs], {
  cwd: rootDir,
  env,
  stdio: "inherit",
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    if (!child.killed) {
      child.kill(signal);
    }
  });
}

child.on("exit", (code) => {
  if (mode === "build" && code === 0) verifyTraces();
  process.exit(code ?? 1);
});
