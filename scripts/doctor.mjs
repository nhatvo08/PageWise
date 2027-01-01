import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import {
  checkBetterSqlite3,
  checkNodeVersion,
  checkSqliteVec,
  computeBuildResources,
  ensureDependencies,
  resolveDataDir,
  resolveNpmInvocation,
  syncPdfWorker,
} from "./local-runtime.mjs";

function detectSystemBrowser(env = process.env, platform = process.platform) {
  if (env.PAGEWISE_URL_RENDER === "0") {
    return { status: "pass", detail: "Browser rendering disabled via PAGEWISE_URL_RENDER=0" };
  }
  const configured = env.PAGEWISE_CHROMIUM_PATH?.trim();
  if (configured) {
    if (fs.existsSync(configured)) {
      return { status: "pass", detail: `Using PAGEWISE_CHROMIUM_PATH (${configured})` };
    }
    return {
      status: "warn",
      detail: `PAGEWISE_CHROMIUM_PATH does not exist: ${configured}`,
      hint: "Update PAGEWISE_CHROMIUM_PATH or run `npm run browser:install`.",
    };
  }

  const candidates = [];
  if (platform === "win32") {
    const pf = env["ProgramFiles"] || "C:\\Program Files";
    const pfx86 = env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
    const localAppData = env["LOCALAPPDATA"] || "";
    candidates.push(
      path.join(pfx86, "Microsoft", "Edge", "Application", "msedge.exe"),
      path.join(pf, "Microsoft", "Edge", "Application", "msedge.exe"),
      path.join(pf, "Google", "Chrome", "Application", "chrome.exe"),
      path.join(pfx86, "Google", "Chrome", "Application", "chrome.exe")
    );
    if (localAppData) {
      candidates.push(path.join(localAppData, "Google", "Chrome", "Application", "chrome.exe"));
    }
  } else if (platform === "darwin") {
    candidates.push(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      "/Applications/Chromium.app/Contents/MacOS/Chromium"
    );
  } else {
    candidates.push(
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
      "/usr/bin/google-chrome",
      "/usr/bin/microsoft-edge"
    );
  }

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return { status: "pass", detail: `Detected local browser (${candidate})` };
    }
  }

  const pwCacheDirs = [
    env.PLAYWRIGHT_BROWSERS_PATH,
    platform === "win32"
      ? path.join(env.LOCALAPPDATA || os.homedir(), "ms-playwright")
      : platform === "darwin"
        ? path.join(os.homedir(), "Library", "Caches", "ms-playwright")
        : path.join(os.homedir(), ".cache", "ms-playwright"),
  ].filter(Boolean);

  for (const dir of pwCacheDirs) {
    if (fs.existsSync(dir)) {
      const entries = fs.readdirSync(dir);
      if (entries.some((name) => name.startsWith("chromium"))) {
        return { status: "pass", detail: `Detected Playwright Chromium in ${dir}` };
      }
    }
  }

  return {
    status: "warn",
    detail: "Optional headless browser not installed yet (only needed for JS web/YouTube import).",
    hint: "Optional / Tùy chọn: Run `npm run browser:install` when you want JS web page rendering.",
  };
}

function checkDirectoryWritable(dirPath) {
  try {
    fs.mkdirSync(dirPath, { recursive: true });
    const probe = path.join(dirPath, `.pagewise-write-probe-${process.pid}-${Date.now()}`);
    fs.writeFileSync(probe, "ok", "utf8");
    fs.unlinkSync(probe);
    return { ok: true, error: null };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * @param {{ rootDir?: string; env?: Record<string, string | undefined>; platform?: NodeJS.Platform; fix?: boolean }} [options]
 */
export function runDoctorChecks({
  rootDir = process.cwd(),
  env = process.env,
  platform = process.platform,
  fix = false,
} = {}) {
  const checks = [];

  // 1. Node.js version
  const nodeCheck = checkNodeVersion();
  checks.push({
    id: "node",
    label: "Node.js version",
    status: !nodeCheck.ok ? "fail" : nodeCheck.isOdd ? "warn" : "pass",
    detail: `v${nodeCheck.version} (${platform}/${process.arch}, ABI ${process.versions.modules})`,
    hint: nodeCheck.ok && !nodeCheck.isOdd ? undefined : nodeCheck.message,
  });

  // 2. npm CLI
  const npm = resolveNpmInvocation(env, process.execPath, platform);
  const npmEnv = { ...process.env, ...env };
  delete npmEnv.NODE_OPTIONS;
  const npmRes = spawnSync(npm.command, [...npm.argsPrefix, "--version"], {
    cwd: rootDir,
    env: npmEnv,
    encoding: "utf8",
    shell: npm.shell,
    windowsHide: true,
    timeout: 15_000,
  });
  if (!npmRes.error && npmRes.status === 0) {
    checks.push({
      id: "npm",
      label: "npm CLI",
      status: "pass",
      detail: `v${String(npmRes.stdout || "").trim()}`,
    });
  } else {
    checks.push({
      id: "npm",
      label: "npm CLI",
      status: "fail",
      detail: npmRes.error ? npmRes.error.message : `Exited with code ${npmRes.status}`,
      hint: "Ensure npm is installed alongside Node.js 24 LTS, or run start.bat / ./start.sh.",
    });
  }

  // 3. Path hygiene (especially Windows MAX_PATH / shell metacharacters)
  const hasShellChars = /[&!%^]/.test(rootDir);
  const isLongWinPath = platform === "win32" && rootDir.length > 120;
  if (hasShellChars || isLongWinPath) {
    checks.push({
      id: "path",
      label: "Project path",
      status: "warn",
      detail: rootDir,
      hint:
        "Move the project to a shorter path without special characters like &, !, %, ^ (e.g. C:\\pagewise) to avoid Windows path/shell issues.\n" +
        "Nên đặt thư mục dự án ở đường dẫn ngắn, không có ký tự đặc biệt (&, !, %, ^) như C:\\pagewise.",
    });
  } else {
    checks.push({
      id: "path",
      label: "Project path",
      status: "pass",
      detail: rootDir,
    });
  }

  // 4. Dependencies
  const nextBin = path.join(rootDir, "node_modules", "next", "dist", "bin", "next");
  const tscBin = path.join(rootDir, "node_modules", "typescript", "bin", "tsc");
  let depsOk = fs.existsSync(nextBin) && fs.existsSync(tscBin);
  if (!depsOk && fix && nodeCheck.ok) {
    try {
      ensureDependencies({ rootDir });
      depsOk = fs.existsSync(nextBin) && fs.existsSync(tscBin);
    } catch {
      // Handled below as fail
    }
  }
  checks.push({
    id: "dependencies",
    label: "Locked dependencies",
    status: depsOk ? "pass" : "fail",
    detail: depsOk ? "node_modules installed (next + typescript present)" : "Missing node_modules",
    hint: depsOk
      ? undefined
      : "Run `npm ci --include=dev` or `npm start` (hoặc chạy `npm run doctor -- --fix`).",
  });

  // 5. better-sqlite3 native module
  const sqliteCheck = checkBetterSqlite3(rootDir);
  checks.push({
    id: "better-sqlite3",
    label: "SQLite native addon (better-sqlite3)",
    status: sqliteCheck.ok ? "pass" : "fail",
    detail: sqliteCheck.ok ? "Loaded and verified in-memory SQLite" : sqliteCheck.error,
    hint: sqliteCheck.ok
      ? undefined
      : "Reinstall with Node 24 LTS (`npm ci --include=dev`) or run `start.bat` / `./start.sh` to use portable Node 24 LTS.\n" +
        "Cài lại với Node 24 LTS (`npm ci --include=dev`) hoặc chạy `start.bat` / `./start.sh`.",
  });

  // 6. sqlite-vec (optional acceleration)
  const vecCheck = checkSqliteVec(rootDir);
  checks.push({
    id: "sqlite-vec",
    label: "Vector extension (sqlite-vec)",
    status: vecCheck.ok ? "pass" : "warn",
    detail: vecCheck.ok
      ? `Loaded (${vecCheck.version})`
      : `Unavailable (${vecCheck.error}) — PageWise will automatically use JS vector fallback`,
  });

  // 7. PDF worker asset
  const workerSource = path.join(rootDir, "node_modules", "pdfjs-dist", "build", "pdf.worker.min.mjs");
  const workerTarget = path.join(rootDir, "public", "pdf.worker.min.mjs");
  let workerSynced =
    fs.existsSync(workerSource) &&
    fs.existsSync(workerTarget) &&
    fs.readFileSync(workerSource).equals(fs.readFileSync(workerTarget));
  if (!workerSynced && fix && fs.existsSync(workerSource)) {
    syncPdfWorker(rootDir);
    workerSynced = true;
  }
  checks.push({
    id: "pdf-worker",
    label: "PDF worker asset",
    status: workerSynced ? "pass" : fs.existsSync(workerSource) ? "warn" : "fail",
    detail: workerSynced ? "public/pdf.worker.min.mjs is in sync" : "public/pdf.worker.min.mjs missing or outdated",
    hint: workerSynced ? undefined : "Run `npm run doctor -- --fix` or `npm start` to sync automatically.",
  });

  // 8. Data directory writable
  const dataDir = resolveDataDir(rootDir, env.PAGEWISE_DATA_DIR);
  const writable = checkDirectoryWritable(dataDir);
  checks.push({
    id: "data-dir",
    label: "Data directory",
    status: writable.ok ? "pass" : "fail",
    detail: writable.ok ? `${dataDir} (writable)` : `${dataDir} (${writable.error})`,
    hint: writable.ok
      ? undefined
      : "Check folder permissions or set PAGEWISE_DATA_DIR to a writable directory.\n" +
        "Kiểm tra quyền ghi thư mục hoặc đặt biến môi trường PAGEWISE_DATA_DIR sang thư mục có quyền ghi.",
  });

  // 9. System resources
  const resources = computeBuildResources({ env });
  checks.push({
    id: "resources",
    label: "System RAM & build profile",
    status: resources.ramGb < 4 ? "warn" : "pass",
    detail: `${resources.ramGb} GB RAM -> auto build uses ${resources.cpus} worker(s), ${resources.maxOldSpaceMb} MB heap`,
    hint:
      resources.ramGb < 4
        ? "Low RAM detected. Close heavy apps before running the first production build.\nMáy có RAM thấp (< 4GB), nên đóng bớt ứng dụng nặng trước lần build đầu tiên."
        : undefined,
  });

  // 10. Optional headless browser
  const browser = detectSystemBrowser(env, platform);
  checks.push({
    id: "browser",
    label: "Headless browser (optional)",
    status: browser.status,
    detail: browser.detail,
    hint: browser.hint,
  });

  const failed = checks.filter((c) => c.status === "fail").length;
  const warned = checks.filter((c) => c.status === "warn").length;

  return {
    ok: failed === 0,
    failed,
    warned,
    checks,
  };
}

function main() {
  const args = new Set(process.argv.slice(2));
  const fix = args.has("--fix");
  const asJson = args.has("--json");

  const report = runDoctorChecks({ fix });

  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
    process.exit(report.ok ? 0 : 1);
  }

  console.log("\n=== PageWise Environment Doctor / Kiểm tra môi trường ===\n");
  for (const check of report.checks) {
    const badge =
      check.status === "pass"
        ? "[PASS]"
        : check.status === "warn"
          ? "[WARN]"
          : "[FAIL]";
    console.log(`${badge} ${check.label}: ${check.detail}`);
    if (check.hint) {
      for (const line of check.hint.split("\n")) {
        console.log(`       -> ${line}`);
      }
    }
  }

  console.log("");
  if (report.ok) {
    console.log(
      `Summary / Kết quả: Ready to run! (${report.warned} optional warning(s)). Run \`npm start\` to launch PageWise.`
    );
    process.exit(0);
  } else {
    console.error(
      `Summary / Kết quả: Found ${report.failed} blocking issue(s) and ${report.warned} warning(s). Fix the [FAIL] items above or run \`npm run doctor -- --fix\`.`
    );
    process.exit(1);
  }
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  main();
}
