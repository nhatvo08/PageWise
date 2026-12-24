// Run against a fresh SQLite directory after npm run build.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

export async function withSmokeServer(run, credentials) {
  const host = "127.0.0.1";
  const socket = createServer().listen(0, host);
  await once(socket, "listening");
  const { port } = socket.address();
  await new Promise(resolve => socket.close(resolve));
  const origin = "http://" + host + ":" + port;
  const dir = mkdtempSync(join(tmpdir(), "pagewise-smoke-"));
  const env = {
    ...process.env, PAGEWISE_DATA_DIR: dir,
    // Simulate LAN policy on loopback without exposing the test server.
    PAGEWISE_HOST: credentials ? "0.0.0.0" : host,
    PAGEWISE_BASIC_AUTH_USER: credentials?.username ?? "",
    PAGEWISE_BASIC_AUTH_PASS: credentials?.password ?? "",
    PAGEWISE_CLIPPER_ORIGINS: "",
    PAGEWISE_SECRET: "", PAGEWISE_CLIPPER_TOKEN: "local-smoke",
  };
  const app = spawn(process.execPath, [
    "node_modules/next/dist/bin/next", "start", "-H", host, "-p", String(port),
  ], { env, stdio: "inherit", windowsHide: true });
  const headers = credentials
    ? { authorization: "Basic " + Buffer.from(credentials.username + ":" + credentials.password).toString("base64") }
    : {};
  try {
    for (let attempt = 0; attempt < 60; attempt++) {
      assert.equal(app.exitCode, null);
      if (await fetch(origin + "/api/health", { headers }).then(r => r.ok).catch(() => false)) break;
      await sleep(500);
    }
    assert.equal((await fetch(origin + "/api/health", { headers })).status, 200);
    assert.ok(existsSync(join(dir, "pagewise.db")));
    assert.ok(!existsSync(join(dir, "accounts.db")));
    await run(origin);
  } finally {
    if (app.exitCode === null && !app.signalCode) {
      const exit = once(app, "exit");
      app.kill();
      await exit;
    }
    rmSync(dir, { recursive: true, force: true });
  }
}
