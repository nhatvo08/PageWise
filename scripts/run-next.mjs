import { resolveDataDir, syncPdfWorker } from "./local-runtime.mjs";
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
    "[pagewise] Next.js binary not found. Run `npm ci` first."
  );
  process.exit(1);
}

syncPdfWorker();

const hostname = process.env.PAGEWISE_HOST || "127.0.0.1";
const port = process.env.PORT || "3000";

const env = {
  ...process.env,
};
if (mode !== "build") {
  env.PAGEWISE_DATA_DIR = resolveDataDir(rootDir, env.PAGEWISE_DATA_DIR);
}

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
