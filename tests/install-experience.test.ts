import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  checkBetterSqlite3,
  checkNodeVersion,
  computeBuildResources,
  resolveNpmInvocation,
} from "../scripts/local-runtime.mjs";
import { runDoctorChecks } from "../scripts/doctor.mjs";

describe("install experience & runtime helpers", () => {
  it("validates Node.js LTS compatibility accurately", () => {
    const old20 = checkNodeVersion("20.18.1");
    expect(old20.ok).toBe(false);
    expect(old20.major).toBe(20);
    expect(old20.message).toContain("24");

    const old22 = checkNodeVersion("22.14.0");
    expect(old22.ok).toBe(false);

    const odd25 = checkNodeVersion("25.2.0");
    expect(odd25.ok).toBe(true);
    expect(odd25.isOdd).toBe(true);
    expect(odd25.message).toContain("better-sqlite3");

    const lts24 = checkNodeVersion("24.11.1");
    expect(lts24.ok).toBe(true);
    expect(lts24.isOdd).toBe(false);

    const lts26 = checkNodeVersion("26.11.1");
    expect(lts26.ok).toBe(true);
    expect(lts26.isOdd).toBe(false);
  });

  it("resolves npm invocation even when not launched via npm-cli.js", () => {
    const fakeDir = mkdtempSync(path.join(tmpdir(), "pagewise-npm-"));
    try {
      const fakeNpmCli = path.join(fakeDir, "npm-cli.js");
      writeFileSync(fakeNpmCli, "// stub", "utf8");

      const direct = resolveNpmInvocation(
        { npm_execpath: fakeNpmCli },
        "/usr/local/bin/node",
        "linux"
      );
      expect(direct).toEqual({
        command: "/usr/local/bin/node",
        argsPrefix: [fakeNpmCli],
        shell: false,
      });

      const fallbackWin = resolveNpmInvocation(
        { npm_execpath: "/some/pnpm.cjs" },
        path.join(fakeDir, "node.exe"),
        "win32"
      );
      expect(fallbackWin.command).toBe("npm.cmd");
      expect(fallbackWin.shell).toBe(true);

      const fallbackLinux = resolveNpmInvocation(
        {},
        path.join(fakeDir, "node"),
        "linux"
      );
      expect(fallbackLinux.command).toBe("npm");
      expect(fallbackLinux.shell).toBe(false);
    } finally {
      rmSync(fakeDir, { recursive: true, force: true });
    }
  });

  it("adapts build workers and heap size to machine RAM and respects overrides", () => {
    const GiB = 1024 ** 3;

    const lowRam = computeBuildResources({ totalMemBytes: 4 * GiB, cpuCount: 4, env: {} });
    expect(lowRam.cpus).toBe(1);
    expect(lowRam.maxOldSpaceMb).toBe(2048);
    expect(lowRam.nodeOptions).toContain("--max-old-space-size=2048");

    const midRam = computeBuildResources({ totalMemBytes: 8 * GiB, cpuCount: 8, env: {} });
    expect(midRam.cpus).toBe(2);
    expect(midRam.maxOldSpaceMb).toBe(3072);

    const highRam = computeBuildResources({ totalMemBytes: 16 * GiB, cpuCount: 8, env: {} });
    expect(highRam.cpus).toBe(3);
    expect(highRam.maxOldSpaceMb).toBe(4096);

    const workstation = computeBuildResources({ totalMemBytes: 32 * GiB, cpuCount: 16, env: {} });
    expect(workstation.cpus).toBe(4);
    expect(workstation.maxOldSpaceMb).toBe(6144);

    const overridden = computeBuildResources({
      totalMemBytes: 4 * GiB,
      cpuCount: 8,
      env: {
        PAGEWISE_BUILD_CPUS: "2",
        NODE_OPTIONS: "--max-old-space-size=5120 --trace-warnings",
      },
    });
    expect(overridden.cpus).toBe(2);
    expect(overridden.nodeOptions).toBe("--max-old-space-size=5120 --trace-warnings");
  });

  it("verifies better-sqlite3 and doctor checks in the workspace", () => {
    const sqlite = checkBetterSqlite3(process.cwd());
    expect(sqlite.ok).toBe(true);

    const tempData = mkdtempSync(path.join(tmpdir(), "pagewise-doc-data-"));
    try {
      const report = runDoctorChecks({
        rootDir: process.cwd(),
        env: { ...process.env, PAGEWISE_DATA_DIR: tempData },
      });
      expect(report.ok).toBe(true);
      expect(report.failed).toBe(0);
      const ids = report.checks.map((c) => c.id);
      expect(ids).toEqual(
        expect.arrayContaining([
          "node",
          "npm",
          "path",
          "dependencies",
          "better-sqlite3",
          "sqlite-vec",
          "pdf-worker",
          "data-dir",
          "resources",
          "browser",
        ])
      );
    } finally {
      rmSync(tempData, { recursive: true, force: true });
    }
  }, 20_000);

  it("reports missing dependencies cleanly in an uninitialized directory", () => {
    const emptyRoot = mkdtempSync(path.join(tmpdir(), "pagewise-empty-"));
    try {
      writeFileSync(path.join(emptyRoot, "package.json"), '{"name":"empty"}', "utf8");
      const report = runDoctorChecks({
        rootDir: emptyRoot,
        env: { ...process.env, PAGEWISE_DATA_DIR: path.join(emptyRoot, "data") },
      });
      expect(report.ok).toBe(false);
      const deps = report.checks.find((c) => c.id === "dependencies");
      const sqlite = report.checks.find((c) => c.id === "better-sqlite3");
      expect(deps?.status).toBe("fail");
      expect(sqlite?.status).toBe("fail");
    } finally {
      rmSync(emptyRoot, { recursive: true, force: true });
    }
  }, 20_000);
});
